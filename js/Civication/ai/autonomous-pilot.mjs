// Phase 8D: isolated browser-compatible pilot adapter to the ported 7B calendar.
// Scores, need growth and completion-based learning adapted from phase 7D.
// Only synthetic venues and actors may be supplied. Never writes player state.
import {municipalCapitalLedger} from './municipal-capital-ledger.mjs';
import {municipalInvestmentPlan} from './municipal-investment.mjs';
import {infrastructureFromServiceReview} from './municipal-infrastructure.mjs';
import {replayMunicipalCapacity} from './municipal-capacity-replay.mjs';
import {municipalBlockCapacity,municipalProductionOptions,forecastMunicipalProduction,forecastMunicipalBudget,compareMunicipalBudgetPolicies} from './municipal-service-capacity.mjs';
import {freightEventPlan,recordFreightWages} from './freight-ledger.mjs';
import {allocateFreightMarket,projectFreightBatch,freightReorderReview,freightWorkCommitments} from './freight-batch.mjs';
import {replayFreight,freightCostQuote} from './business-freight.mjs';
import {replayOperatingCash} from './operating-cash.mjs';
import {enterpriseFormationReview} from './production-supply-planner.mjs';
import {advanceCalendar,reserve,retailPriceAt,validateRetailPrices,employmentWageAt} from './calendar-engine.mjs';
import {reviewMarketPrice} from './market-price-review.mjs';
import {initializeSocial,planSocial,observeSocial,observeInterest,effectiveInterests,relationship,observeHostedDinner,observeCoworkers,planColleagueDinners,weeklyColleagueTraditions,friendshipMaintenanceNetwork,independentSocialNetwork,colleagueLeisureNetwork,validateFamily,familyNetwork,planFamilyVisits,observeFamilyVisits,familyDinnerAllowed,planFamilySupport,observeFamilySupport,familyContactAllowed} from './social-psychology.mjs';
import {initializeGroups,planGroups,observeGroups} from './group-dynamics.mjs';
import {initializeEconomy,planWork,observeEconomy,canSpendDiscretionary,planFamilyCash,creditOutfitSale,reconcileEconomy,savingsBankReview,validateBankBusinessJournal,estatePurchaseHeadroom,publicHouseholdFlows} from './household-economy.mjs';
import {initializeCareer,runLaborMarket,planStudy,observeCareer,validateCareerCatalog,gradeExam,jobCapacity,instructorStaffingDemand} from './career-education.mjs';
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

function validateFoodLifestyle(p){
 const q=p.mealRhythm;
 if(!q)return;
 if(q.weeklyBudgetOre!==undefined&&!int(q.weeklyBudgetOre))throw Error('Invalid weekly food budget');
 if(q.weekendPreferredSettings!==undefined&&(!q.weekendPreferredSettings||typeof q.weekendPreferredSettings!=='object'||Array.isArray(q.weekendPreferredSettings)||Object.keys(q.weekendPreferredSettings).some(k=>!own(mealWindows,k)||!mealSettings.includes(q.weekendPreferredSettings[k]))))throw Error('Invalid weekend preferences');
}
function syncFoodBudgets(s){
 const caps=Object.fromEntries(Object.entries(s.profiles).filter(([,p])=>p.mealRhythm?.weeklyBudgetOre!==undefined).map(([id,p])=>[id,p.mealRhythm.weeklyBudgetOre]));
 if(Object.keys(caps).length)s.calendar.foodBudgetOre=caps;
 else delete s.calendar.foodBudgetOre;
}
function preferredMealSetting(p,slot,day){
 const q=p.mealRhythm;
 return (day%7>=5?q.weekendPreferredSettings?.[slot]:null)??q.preferredSettings[slot]??null;
}
function mealWeekdayAllowed(e,day){return e.dailyMeal.weekdays===undefined||e.dailyMeal.weekdays.includes(day%7);}

function mealDefinition(e){
 const m=e.dailyMeal;
 return e.kind==='meal'&&m?.synthetic===true&&(m.weekdays===undefined||Array.isArray(m.weekdays)&&m.weekdays.length>0&&new Set(m.weekdays).size===m.weekdays.length&&m.weekdays.every(d=>int(d)&&d<7))&&own(mealWindows,m.slot)&&mealSettings.includes(m.setting)&&mealTags(m.foodTags)&&int(e.priceOre)&&int(e.durationMinutes)&&e.durationMinutes>0&&Number.isFinite(e.relief)&&e.relief>0;
}
// 9D-33: one inventory, independent skills and spending. Serialize pantry
// operations within an opted-in household; do not credit pending purchases.
function sharedPantryContract(s,id){
 return (s.economy?.housingContracts??[]).find(h=>h.sharedFood?.sharedPantry&&h.members.includes(id));
}
function pantryView(s,id){
 const p=s.profiles[id],h=sharedPantryContract(s,id);
 if(!h)return p;
 const q=s.profiles[h.sharedFood.sharedPantry.custodianId];
 return {...p,pantry:q.pantry,cooking:{...p.cooking,lots:q.cooking.lots}};
}
function pantryBusy(s,id){
 const h=sharedPantryContract(s,id);
 return !!h&&s.calendar.legs.some(l=>h.members.includes(l.actorId)&&l.type==='event'&&['pending','active'].includes(l.status)&&(()=>{
  const e=s.calendar.catalog[s.calendar.bookings.find(b=>b.id===l.bookingId)?.eventId];
  return e?.kind==='grocery'||e?.dailyMeal?.setting==='home'&&e.pantryRecipe!==undefined;
 })());
}
export function sharedPantryReview(s,id){
 validate(s);
 const h=sharedPantryContract(s,id);if(!h)return null;
 const p=s.profiles[h.sharedFood.sharedPantry.custodianId];
 return {synthetic:true,householdId:h.householdId,custodianId:h.sharedFood.sharedPantry.custodianId,members:[...h.members],stock:structuredClone(p.pantry.stock),lots:structuredClone(p.cooking.lots),capacity:p.pantryPolicy.maxUnits,wastedUnits:p.cooking.wastedUnits,pendingOperation:pantryBusy(s,id)};
}
// 9D-34: a common meal is one atomic group booking with one cook.
// The authored pantry recipe describes ONE portion; only the cook consumes
// the multiplied recipe and earns cooking skill, all diners get meal credit.
function householdMealRecipe(e,count){
 if(e.householdMeal?.synthetic!==true||!mealDefinition(e)||e.dailyMeal.setting!=='home'||!['breakfast','dinner'].includes(e.dailyMeal.slot)||e.priceOre!==0||e.pantryRecipe?.synthetic!==true||!e.pantryRecipe.units)return null;
 const portions=e.pantryRecipe.units,keys=Object.keys(portions);
 if(!units(portions,keys,true))return null;
 const total=Object.fromEntries(Object.entries(portions).map(([k,n])=>[k,n*count]));
 return units(total,keys,true)?{...e,pantryRecipe:{synthetic:true,units:total}}:null;
}
function planHouseholdMeals(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440;
 for(const h of s.economy.housingContracts??[]){
  const ids=h.sharedFood?.sharedPantry?.mealEventIds;if(!ids?.length||pantryBusy(s,h.members[0]))continue;
  const w=s.calendar,members=h.members;
  for(const eventId of ids){
   const e=w.catalog[eventId];if(!e)continue;
   const recipe=householdMealRecipe(e,members.length);if(!recipe||e.placeId!==h.homeId||!mealWeekdayAllowed(e,day))continue;
   const m=e.dailyMeal,window=mealWindows[m.slot],start=Math.max(now,base+window[0],e.startMinute??0),end=start+e.durationMinutes;
   if(end>Math.min(now+limit,base+window[1])||e.endMinute!=null&&end>e.endMinute)continue;
   if(members.some(id=>{
    const p=s.profiles[id],a=w.agents[id],job=p.economyPolicy.work;
    return a.placeId!==h.homeId||p.needs.hunger<20||p.needs.fatigue>=80||m.foodTags.some(t=>p.mealRhythm.avoidTags.includes(t))||p.socialPolicy?.blockedIds?.some(other=>members.includes(other))||a.memory.some(x=>x.kind==='daily-meal'&&x.day===day&&x.slot===m.slot&&x.outcome==='completed')||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status))||job&&job.weekdays.includes(day%7)&&start<base+job.endMinute&&end>base+job.startMinute;
   }))continue;
   const cooks=members.filter(id=>{const p=pantryView(s,id);return pantryRecipe(p,recipe)&&cookingEligible(p,recipe,end);}).sort((a,b)=>w.agents[a].memory.filter(x=>x.kind==='household-meal'&&x.role==='cook').length-w.agents[b].memory.filter(x=>x.kind==='household-meal'&&x.role==='cook').length||cmp(a,b));
   if(!cooks.length)continue;
   const cook=cooks[0],bookingId=JSON.stringify(['9d34-household-meal',day,h.householdId,m.slot,cook]);
   const r=reserve(w,{bookingId,eventId:e.id,start,members,accepted:members});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
function planDailyMeal(s,id,limit){
 const w=s.calendar,a=w.agents[id],p=pantryView(s,id),q=p.mealRhythm;
 if(!q||a.placeId===null||p.needs.hunger<20||!own(s.economy.accounts,id))return false;
 const day=Math.floor(w.minute/1440),base=day*1440,candidates=[];
 const already=new Set(a.memory.filter(m=>m.kind==='daily-meal'&&m.outcome==='completed'&&m.day===day).map(m=>m.slot));
 for(const e of Object.values(w.catalog)){
  if(e.householdMeal!==undefined||!mealDefinition(e)||!mealWeekdayAllowed(e,day))continue;
  const m=e.dailyMeal,window=mealWindows[m.slot];
  const work=p.economyPolicy?.work;
  if(m.slot==='lunch'&&m.setting==='workplace'&&work?.lunchBreak&&work.weekdays.includes(day%7))continue;
  if(m.setting==='home'&&(pantryBusy(s,id)||(p.pantryPolicy?!pantryRecipe(p,e):e.pantryRecipe!==undefined))||m.setting!=='home'&&e.pantryRecipe!==undefined)continue;
  if(already.has(m.slot)||m.foodTags.some(t=>q.avoidTags.includes(t)))continue;
  if(m.setting==='home'&&e.placeId!==a.homeId||m.setting!=='home'&&e.placeId===a.homeId||m.setting==='workplace'&&e.placeId!==q.workplaceId)continue;
  const out=a.placeId===e.placeId?null:route(w,a,a.placeId,e.placeId),back=a.homeId===e.placeId?null:route(w,a,e.placeId,a.homeId);
  if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back)continue;
  const start=Math.max(w.minute+(out?.minutes??0),base+window[0],e.startMinute??0),end=start+e.durationMinutes;
  if(m.setting==='home'&&!cookingEligible(p,e,end)||m.setting!=='home'&&e.cookingRecipe!==undefined)continue;
  if(end>base+window[1]||end+(back?.minutes??0)>w.minute+limit||e.endMinute!=null&&end>e.endMinute)continue;
  const total=e.priceOre+(out?.costOre??0)+(back?.costOre??0);
  if(!int(total)||total>a.balanceOre||total>(m.setting==='home'?q.maxHomeMealOre:q.maxOutsideMealOre))continue;
  if(m.setting!=='home'&&!canSpendDiscretionary(s,id,total))continue;
  const taste=m.foodTags.filter(t=>q.preferredTags.includes(t)).length;
  const priority=taste*12+(preferredMealSetting(p,m.slot,day)===m.setting?25:0)-Math.ceil(total/1000)*2-Math.ceil(((out?.minutes??0)+(back?.minutes??0))/5);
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


// 9D-8: opt-in synthetic household food inventory. Integer recipe portions, not nutrition data.
// The calendar charges a grocery basket once; a pantry-backed meal consumes stock at completion.
const pantryKey=k=>/^[a-z][a-z0-9_-]{0,39}$/.test(k);
function units(row,keys,positive=false){
 return row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).length>0&&Object.entries(row).every(([k,n])=>pantryKey(k)&&keys.includes(k)&&int(n)&&(!positive||n>0))&&int(Object.values(row).reduce((a,b)=>a+b,0));
}
function stockTotal(row){return Object.values(row).reduce((a,b)=>a+b,0);}
function validatePantry(p,initial=false){
 const q=p.pantryPolicy;
 if(q==null){if(p.pantry!=null)throw Error('Pantry without policy');return;}
 const keys=Object.keys(q.openingStock??{});
 if(q.synthetic!==true||!p.mealRhythm||!units(q.openingStock,keys)||!int(q.maxUnits)||q.maxUnits===0||stockTotal(q.openingStock)>q.maxUnits||!int(q.reorderUnits)||q.reorderUnits>=q.maxUnits||!int(q.maxTripOre)||!int(q.dailyBudgetOre))throw Error('Invalid pantry policy');
 if(initial)p.pantry={stock:{...q.openingStock}};
 if(!units(p.pantry?.stock,keys)||Object.keys(p.pantry.stock).length!==keys.length||stockTotal(p.pantry.stock)>q.maxUnits)throw Error('Invalid pantry stock');
}
function pantryRecipe(p,e){
 const r=e.pantryRecipe;
 return p.pantryPolicy&&e.dailyMeal?.setting==='home'&&e.priceOre===0&&r?.synthetic===true&&units(r.units,Object.keys(p.pantry.stock),true)&&Object.entries(r.units).every(([k,n])=>p.pantry.stock[k]>=n);
}
function groceryDefinition(p,e){
 const g=e.groceryBasket;
 return p.pantryPolicy&&e.kind==='grocery'&&g?.synthetic===true&&int(e.priceOre)&&e.priceOre>0&&int(e.durationMinutes)&&e.durationMinutes>0&&units(g.units,Object.keys(p.pantry.stock),true);
}
// 9D-18: evaluate an authored after-work basket against the same inventory
// and daily spending rules. Only expiry during the reserved shift is forecast;
// no unobserved purchase or meal is credited to stock.
function afterWorkGroceryEligible(s,id,e,{day,finish,total}){
 const w=s.calendar,a=w.agents[id],p=s.profiles[id],q=p.pantryPolicy;
 if(!q||sharedPantryContract(s,id)||!groceryDefinition(p,e)||e.placeId===a.homeId)return false;
 const stock=p.cooking?Object.fromEntries(Object.keys(p.pantry.stock).map(k=>[k,p.cooking.lots.filter(l=>l.ingredient===k&&l.expires>finish).reduce((n,l)=>n+l.units,0)])):p.pantry.stock;
 if(stockTotal(stock)+stockTotal(e.groceryBasket.units)>q.maxUnits)return false;
 const recipes=Object.values(w.catalog).filter(m=>mealDefinition(m)&&m.placeId===a.homeId&&m.dailyMeal.setting==='home'&&m.priceOre===0&&m.pantryRecipe?.synthetic===true&&units(m.pantryRecipe.units,Object.keys(stock),true)&&!m.dailyMeal.foodTags.some(t=>p.mealRhythm.avoidTags.includes(t))&&(!p.cooking||m.cookingRecipe?.synthetic===true&&int(m.cookingRecipe.minimumSkill)&&m.cookingRecipe.minimumSkill<=p.cooking.skill));
 const shortage=recipes.some(m=>Object.entries(m.pantryRecipe.units).some(([k,n])=>stock[k]<n));
 if(stockTotal(stock)>q.reorderUnits&&!shortage)return false;
 if(!recipes.some(m=>Object.keys(m.pantryRecipe.units).some(k=>own(e.groceryBasket.units,k)&&(stock[k]<m.pantryRecipe.units[k]||stockTotal(stock)<=q.reorderUnits))))return false;
 const spent=a.memory.filter(m=>m.kind==='grocery-purchase'&&m.outcome==='completed'&&m.day===day).reduce((n,m)=>n+m.tripOre,0);
 if(!int(spent))throw Error('Invalid grocery spending');
 return int(total)&&total<=a.balanceOre&&total<=q.maxTripOre&&total<=q.dailyBudgetOre-spent;
}
function planGroceries(s,id,limit){
 const w=s.calendar,a=w.agents[id],p=pantryView(s,id),q=p.pantryPolicy;
 if(!q||pantryBusy(s,id)||a.placeId===null||!own(s.economy.accounts,id))return false;
 const day=Math.floor(w.minute/1440),dayEnd=(day+1)*1440;
 const stock=p.pantry.stock,shortage=Object.values(w.catalog).some(e=>mealDefinition(e)&&e.placeId===a.homeId&&e.dailyMeal.setting==='home'&&e.pantryRecipe?.synthetic===true&&units(e.pantryRecipe.units,Object.keys(stock),true)&&!e.dailyMeal.foodTags.some(t=>p.mealRhythm.avoidTags.includes(t))&&!pantryRecipe(p,e));
 if(stockTotal(stock)>q.reorderUnits&&!shortage)return false;
 const spent=a.memory.filter(m=>m.kind==='grocery-purchase'&&m.outcome==='completed'&&m.day===day).reduce((n,m)=>n+m.tripOre,0);
 if(!int(spent))throw Error('Invalid grocery spending');
 const candidates=[];
 for(const e of Object.values(w.catalog)){
  if(!groceryDefinition(p,e)||e.placeId===a.homeId||stockTotal(stock)+stockTotal(e.groceryBasket.units)>q.maxUnits)continue;
  const out=a.placeId===e.placeId?null:route(w,a,a.placeId,e.placeId),back=route(w,a,e.placeId,a.homeId);
  if(a.placeId!==e.placeId&&!out||!back)continue;
  const start=Math.max(w.minute+(out?.minutes??0),e.startMinute??0),end=start+e.durationMinutes;
  if(end+back.minutes>Math.min(w.minute+limit,dayEnd)||e.endMinute!=null&&end>e.endMinute)continue;
  const total=e.priceOre+(out?.costOre??0)+back.costOre;
  if(!int(total)||total>a.balanceOre||total>q.maxTripOre||total>q.dailyBudgetOre-spent)continue;
  // A basket must replenish at least one low or missing ingredient used by an allowed recipe.
  const useful=Object.values(w.catalog).some(m=>mealDefinition(m)&&m.placeId===a.homeId&&m.dailyMeal.setting==='home'&&m.priceOre===0&&m.pantryRecipe?.synthetic===true&&units(m.pantryRecipe.units,Object.keys(stock),true)&&!m.dailyMeal.foodTags.some(t=>p.mealRhythm.avoidTags.includes(t))&&Object.keys(m.pantryRecipe.units).some(k=>own(e.groceryBasket.units,k)&&(stock[k]<m.pantryRecipe.units[k]||stockTotal(stock)<=q.reorderUnits)));
  if(!useful)continue;
  candidates.push({e,start,out,back,total});
 }
 candidates.sort((a,b)=>a.total-b.total||cmp(a.e.id,b.e.id));
 for(const {e,start,out,back} of candidates){
  const travel={...(out?{outRoute:out.id}:{}),returnRoute:back.id};
  const r=reserve(w,{bookingId:JSON.stringify(['9d8-grocery',w.minute,id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:travel}});
  if(r.ok){s.calendar=r.world;return true;}
 }
 return false;
}
function settlePersonalPantry(s,id,p,e,l){
 if(!p.pantryPolicy)return;
 const stock=p.pantry.stock,a=s.calendar.agents[id];
 if(e.kind==='grocery'){
  if(!groceryDefinition(p,e)||stockTotal(stock)+stockTotal(e.groceryBasket.units)>p.pantryPolicy.maxUnits)throw Error('Invalid completed basket');
  for(const [k,n] of Object.entries(e.groceryBasket.units)){
   stock[k]+=n;
   if(p.cooking)p.cooking.lots.push({ingredient:k,units:n,expires:l.end+p.cookingPolicy.shelfLifeMinutes[k]});
  }
  const tripOre=s.calendar.legs.filter(q=>q.bookingId===l.bookingId&&q.actorId===id).reduce((n,q)=>n+q.priceOre,0);
  a.memory.push({eventId:JSON.stringify([l.id,'grocery']),kind:'grocery-purchase',day:Math.floor(l.start/1440),minute:l.end,placeId:e.placeId,units:{...e.groceryBasket.units},priceOre:l.priceOre,tripOre,outcome:'completed'});
 }
 if(mealDefinition(e)&&e.dailyMeal.setting==='home'){
  if(!pantryRecipe(p,e))throw Error('Missing purchased recipe portions');
  consumeCookingLots(p,e,l,a);
  for(const [k,n] of Object.entries(e.pantryRecipe.units))stock[k]-=n;
  a.memory.push({eventId:JSON.stringify([l.id,'pantry']),kind:'pantry-consumption',minute:l.end,units:{...e.pantryRecipe.units},priceOre:0,outcome:'completed'});
 }
}


// Settle through the existing purchase/recipe engine, keeping the common
// stock and dated lots on the custodian and each cook's learning on their profile.
function settlePantry(s,id,p,e,l){
 const h=sharedPantryContract(s,id);
 if(e.householdMeal!==undefined){
  const b=s.calendar.bookings.find(b=>b.id===l.bookingId);
  const recipe=householdMealRecipe(e,b?.members.length??0);
  if(!h||!recipe||!b.id.startsWith('["9d34-household-meal",')||b.members.length!==h.members.length||!h.members.every(i=>b.members.includes(i)&&s.calendar.legs.some(x=>x.bookingId===b.id&&x.actorId===i&&x.type==='event'&&x.status==='completed'&&x.end===l.end)))throw Error('Invalid completed household meal');
  const cook=JSON.parse(b.id)[4];if(!h.members.includes(cook))throw Error('Invalid household cook');
  s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'household-meal']),kind:'household-meal',role:id===cook?'cook':'diner',cookId:cook,participants:b.members.filter(i=>i!==id),minute:l.end,slot:e.dailyMeal.slot,outcome:'completed'});
  if(id!==cook)return;
  e=recipe;
 }
 if(!h)return settlePersonalPantry(s,id,p,e,l);
 if(e.kind!=='grocery'&&!(mealDefinition(e)&&e.dailyMeal.setting==='home'))return;
 const ownerId=h.sharedFood.sharedPantry.custodianId,owner=s.profiles[ownerId];
 expireFood(owner,s.calendar.agents[ownerId],l.end);
 const v=pantryView(s,id);
 settlePersonalPantry(s,id,v,e,l);
 owner.cooking.lots=v.cooking.lots;
 p.cooking.skill=v.cooking.skill;
 p.cooking.recipes=v.cooking.recipes;
}

// 9D-9: optional synthetic cooking skill and dated inventory lots.
// Shelf life is authored simulation data, not real food safety advice.
function validateCooking(p,now,initial=false){
 const q=p.cookingPolicy;
 if(q==null){if(p.cooking!=null)throw Error('Cooking without policy');return;}
 if(!p.pantryPolicy||q.synthetic!==true||!int(q.initialSkill)||q.initialSkill>100||!int(q.skillGain)||q.skillGain===0||q.skillGain>10||!q.shelfLifeMinutes||Object.keys(q.shelfLifeMinutes).length!==Object.keys(p.pantry.stock).length||!Object.keys(p.pantry.stock).every(k=>own(q.shelfLifeMinutes,k)&&int(q.shelfLifeMinutes[k])&&q.shelfLifeMinutes[k]>0&&q.shelfLifeMinutes[k]<=43200))throw Error('Invalid cooking policy');
 if(initial)p.cooking={skill:q.initialSkill,lots:Object.entries(p.pantry.stock).filter(([,n])=>n>0).map(([ingredient,units])=>({ingredient,units,expires:now+q.shelfLifeMinutes[ingredient]})),recipes:{},wastedUnits:0};
 const c=p.cooking;
 if(!c||!int(c.skill)||c.skill>100||!int(c.wastedUnits)||!c.recipes||!Array.isArray(c.lots)||!c.lots.every(l=>own(p.pantry.stock,l.ingredient)&&int(l.units)&&l.units>0&&int(l.expires)&&l.expires>now)||!Object.keys(p.pantry.stock).every(k=>c.lots.filter(l=>l.ingredient===k).reduce((n,l)=>n+l.units,0)===p.pantry.stock[k]))throw Error('Invalid cooking inventory');
}
function expireFood(p,a,minute){
 if(!p.cooking)return;
 const expired=p.cooking.lots.filter(l=>l.expires<=minute);
 if(!expired.length)return;
 const byTime=new Map();
 for(const l of expired){
  p.pantry.stock[l.ingredient]-=l.units;p.cooking.wastedUnits+=l.units;
  if(!byTime.has(l.expires))byTime.set(l.expires,{});
  const row=byTime.get(l.expires);row[l.ingredient]=(row[l.ingredient]??0)+l.units;
 }
 p.cooking.lots=p.cooking.lots.filter(l=>l.expires>minute);
 for(const [time,units] of [...byTime].sort((a,b)=>a[0]-b[0]))a.memory.push({eventId:JSON.stringify(['food-expiry',time]),kind:'food-waste',minute:time,units,outcome:'expired'});
}
function cookingEligible(p,e,end){
 if(!p.cooking)return e.cookingRecipe===undefined;
 const r=e.cookingRecipe;
 return r?.synthetic===true&&pantryKey(r.id)&&int(r.minimumSkill)&&r.minimumSkill<=p.cooking.skill&&Object.entries(e.pantryRecipe.units).every(([k,n])=>p.cooking.lots.filter(l=>l.ingredient===k&&l.expires>end).reduce((s,l)=>s+l.units,0)>=n);
}
function consumeCookingLots(p,e,l,a){
 if(!p.cooking)return;
 if(!cookingEligible(p,e,l.end))throw Error('Invalid completed cooking recipe');
 for(const [ingredient,count] of Object.entries(e.pantryRecipe.units)){
  let remaining=count;
  for(const lot of p.cooking.lots.filter(x=>x.ingredient===ingredient).sort((a,b)=>a.expires-b.expires)){
   const used=Math.min(remaining,lot.units);lot.units-=used;remaining-=used;
  }
  if(remaining)throw Error('Missing cooking lots');
 }
 p.cooking.lots=p.cooking.lots.filter(l=>l.units>0);
 const id=e.cookingRecipe.id,previous=p.cooking.skill;
 p.cooking.skill=Math.min(100,previous+p.cookingPolicy.skillGain);
 p.cooking.recipes[id]=(own(p.cooking.recipes,id)?p.cooking.recipes[id]:0)+1;
 a.memory.push({eventId:JSON.stringify([l.id,'cooking']),kind:'cooking',recipeId:id,minute:l.end,skillBefore:previous,skillAfter:p.cooking.skill,outcome:'completed'});
}


// 9D-10: authored synthetic home dinner invitations, with explicit reciprocal consent.
// A single host pays from previously purchased inventory; guests pay only their routes.
function validateHosting(p){
 const q=p.hostingPolicy;
 if(q==null)return;
 if(q.synthetic!==true||!p.mealRhythm||!mealTags(q.invitedGuestIds)||!mealTags(q.acceptedHostIds)||!int(q.maxTravelOre)||!p.economyPolicy)throw Error('Invalid hosting policy');
}
function dinnerAlready(a,day){
 return a.memory.some(m=>m.kind==='daily-meal'&&m.day===day&&m.slot==='dinner'&&m.outcome==='completed');
}
function dinnerRecipe(e){
 const h=e.hostedDinner;
 if(e.kind!=='hosted-dinner'||h?.synthetic!==true||!mealText(h.hostId)||!mealTags(h.guestIds)||h.guestIds.length<1||h.guestIds.length>3||h.guestIds.includes(h.hostId)||!mealTags(h.foodTags)||e.priceOre!==0||!int(e.durationMinutes)||e.durationMinutes===0||!Number.isFinite(e.relief)||e.relief<=0||h.recipe?.synthetic!==true||!pantryKey(h.recipe.id)||!int(h.recipe.minimumSkill)||!h.portionUnits||typeof h.portionUnits!=='object')return null;
 const keys=Object.keys(h.portionUnits);
 if(!units(h.portionUnits,keys,true))return null;
 const total=Object.fromEntries(Object.entries(h.portionUnits).map(([k,n])=>[k,n*(h.guestIds.length+1)]));
 if(!units(total,keys,true))return null;
 return {...e,dailyMeal:{setting:'home'},pantryRecipe:{synthetic:true,units:total},cookingRecipe:h.recipe};
}

// 9D-11: spontaneous invitations use authored host templates and explicit bilateral
// autonomous hosting permission. Existing acquaintance evidence is required in both directions.
function autoHosting(p){
 const q=p?.hostingPolicy?.autonomous;
 return q?.synthetic===true&&Number.isFinite(q.minTrust)&&q.minTrust>0&&q.minTrust<=1&&Number.isFinite(q.initiative)&&q.initiative>=0&&q.initiative<=1&&Number.isFinite(q.willingness)&&q.willingness>=0&&q.willingness<=1&&p.socialPolicy?.enabled===true;
}
function autonomousCompatible(s,host,guest){
 const p=s.profiles[host],q=s.profiles[guest];
 if(!autoHosting(p)||!autoHosting(q)||p.hostingPolicy.autonomous.initiative<.5||q.hostingPolicy.autonomous.willingness<.5||p.socialPolicy.blockedIds.includes(guest)||q.socialPolicy.blockedIds.includes(host))return false;
 const a=relationship(s,host,guest),b=relationship(s,guest,host);
 return a.trust>=p.hostingPolicy.autonomous.minTrust&&b.trust>=q.hostingPolicy.autonomous.minTrust&&effectiveInterests(p).some(t=>effectiveInterests(q).includes(t));
}

// 9D-12: derive weekly dinner customs from matching completed memories in both
// participants. No permanent appointment, new clock, or automatic acceptance.
export function weeklyDinnerTraditions(s,actorId,{familyOnly=false}={}){
 if(s.synthetic!==true||!int(s.calendar?.minute)||!own(s.calendar.agents,actorId))throw Error('Invalid tradition review');
 const now=s.calendar.minute,day=Math.floor(now/1440),week=Math.floor(day/7),a=s.calendar.agents[actorId],groups=new Map();
 const valid=m=>m?.kind==='hosted-dinner'&&(!familyOnly||m.familyDinner===true)&&m.outcome==='completed'&&int(m.minute)&&m.minute<=now&&m.minute>=now-28*1440&&Array.isArray(m.participants)&&m.participants.length===1&&mealText(m.hostId)&&mealText(m.recipeId)&&mealText(m.placeId);
 for(const m of a.memory.filter(valid)){
  const other=m.participants[0],b=s.calendar.agents[other];
  if(!b||other===actorId||![actorId,other].includes(m.hostId)||m.role!==(m.hostId===actorId?'host':'guest')||s.calendar.agents[m.hostId].homeId!==m.placeId)continue;
  if(!b.memory.some(n=>valid(n)&&n.participants[0]===actorId&&n.hostId===m.hostId&&n.minute===m.minute&&n.recipeId===m.recipeId&&n.placeId===m.placeId&&n.role===(m.hostId===other?'host':'guest')))continue;
  const d=Math.floor(m.minute/1440),weekday=d%7,k=JSON.stringify([other,weekday]);
  if(!groups.has(k))groups.set(k,{partnerId:other,weekday,weeks:new Map()});
  const g=groups.get(k),w=Math.floor(d/7),old=g.weeks.get(w);
  if(!old||m.minute>old.minute)g.weeks.set(w,{minute:m.minute,hostId:m.hostId});
 }
 const out=[];
 for(const g of groups.values()){
  const weeks=[...g.weeks.keys()].sort((a,b)=>a-b),last=weeks.at(-1);
  if(weeks.length<2||!weeks.includes(last-1))continue;
  const recent=g.weeks.get(last);
  out.push({partnerId:g.partnerId,weekday:g.weekday,completedWeeks:weeks.length,lastMinute:recent.minute,lastHostId:recent.hostId,due:day%7===g.weekday&&week>last});
 }
 return out.sort((a,b)=>a.weekday-b.weekday||cmp(a.partnerId,b.partnerId));
}

function autoDinnerCandidates(s,template){
 const h=template.hostedDinner,host=h?.hostId,p=s.profiles[host],w=s.calendar;
 if(template.kind!=='hosted-dinner-template'||h?.synthetic!==true||h.guestIds!==undefined||!autoHosting(p)||!w.agents[host]||w.agents[host].homeId!==template.placeId)return [];
 const recent=(a,b)=>w.agents[a].memory.some(m=>m.kind==='hosted-dinner'&&m.outcome==='completed'&&m.participants.includes(b)&&m.minute>w.minute-2880);
 const customs=p.hostingPolicy.autonomous.weeklyTraditions===true?weeklyDinnerTraditions(s,host).filter(t=>t.due):[];
 const guests=Object.keys(w.agents).filter(id=>id!==host&&autonomousCompatible(s,host,id)&&!recent(host,id)&&!recent(id,host)).map(id=>{
  const past=w.agents[host].memory.filter(m=>m.kind==='hosted-dinner'&&m.role==='guest'&&m.hostId===id&&m.outcome==='completed').length;
  const offered=w.agents[host].memory.filter(m=>m.kind==='hosted-dinner'&&m.role==='host'&&m.participants.includes(id)&&m.outcome==='completed').length;
  const tradition=s.profiles[id].hostingPolicy.autonomous.weeklyTraditions===true?customs.find(t=>t.partnerId===id):null;
  return {id,tradition,reciprocity:past-offered,trust:Math.min(relationship(s,host,id).trust,relationship(s,id,host).trust)};
 }).sort((a,b)=>Number(Boolean(b.tradition))-Number(Boolean(a.tradition))||b.reciprocity-a.reciprocity||b.trust-a.trust||cmp(a.id,b.id));
 return guests.map(({id,tradition})=>({...template,id:JSON.stringify(['9d11-dinner',template.id,Math.floor(w.minute/1440),id]),kind:'hosted-dinner',hostedDinner:{...h,guestIds:[id],autonomousGenerated:true,...(tradition?{traditionWeekday:tradition.weekday}:{})}}));
}

function planHostedDinners(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440;
 const catalog=Object.values(s.calendar.catalog).sort((a,b)=>cmp(a.id,b.id));
 const proposals=[...catalog.filter(e=>!e.hostedDinner?.autonomousGenerated),...catalog.flatMap(e=>autoDinnerCandidates(s,e))];
 for(const e of proposals){
  const recipe=dinnerRecipe(e),h=e.hostedDinner;
  if(!recipe||h.familyDinner!==undefined&&!familyDinnerAllowed(s,e,day))continue;
  const w=s.calendar,host=w.agents[h.hostId],p=s.profiles[h.hostId],members=[h.hostId,...h.guestIds];
  if(!host||sharedPantryContract(s,h.hostId)||!p?.hostingPolicy||!p.cooking||host.homeId!==e.placeId||!pantryRecipe(p,recipe)||!h.guestIds.every(id=>h.autonomousGenerated===true?autonomousCompatible(s,h.hostId,id):p.hostingPolicy.invitedGuestIds.includes(id)))continue;
  const trips={};let ready=true;
  for(const id of members){
   const a=w.agents[id],q=s.profiles[id],policy=q?.hostingPolicy;
   if(a?.kind!=='npc'||!policy||a.placeId===null||!own(s.economy.accounts,id)||dinnerAlready(a,day)||q.needs.hunger<20||q.needs.fatigue>=80||w.legs.some(l=>l.actorId===id&&['active','pending'].includes(l.status))||h.foodTags.some(t=>q.mealRhythm.avoidTags.includes(t))||id!==h.hostId&&(!(h.autonomousGenerated===true?autonomousCompatible(s,h.hostId,id):policy.acceptedHostIds.includes(h.hostId))||a.homeId===host.homeId)||q.socialPolicy?.blockedIds?.some(other=>other!==id&&members.includes(other))){ready=false;break;}
   const out=a.placeId===e.placeId?null:route(w,a,a.placeId,e.placeId),back=a.homeId===e.placeId?null:route(w,a,e.placeId,a.homeId);
   const total=(out?.costOre??0)+(back?.costOre??0);
   if(a.placeId!==e.placeId&&!out||a.homeId!==e.placeId&&!back||!int(total)||total>policy.maxTravelOre||h.familyDinner?.synthetic===true&&total>q.familyPolicy.maxTripOre||!canSpendDiscretionary(s,id,total)){ready=false;break;}
   trips[id]={out,back};
  }
  if(!ready)continue;
  const earliest=now+Math.max(...members.map(id=>trips[id].out?.minutes??0));
  const start=Math.max(earliest,base+960,e.startMinute??0),end=start+e.durationMinutes;
  if(end>base+1260||end+Math.max(...members.map(id=>trips[id].back?.minutes??0))>now+limit||e.endMinute!=null&&end>e.endMinute||!cookingEligible(p,recipe,end))continue;
  const travel=Object.fromEntries(members.map(id=>[id,{...(trips[id].out?{outRoute:trips[id].out.id}:{}),...(trips[id].back?{returnRoute:trips[id].back.id}:{})}]));
  const bookingWorld=h.autonomousGenerated===true?{...w,catalog:{...w.catalog,[e.id]:e}}:w;
  if(h.autonomousGenerated===true&&own(w.catalog,e.id))continue;
  const result=reserve(bookingWorld,{bookingId:JSON.stringify(['9d10-hosted',day,e.id]),eventId:e.id,start,members,accepted:members,travel});
  if(result.ok)s.calendar=result.world;
 }
}
function settleHostedDinner(s,id,p,e,l){
 const recipe=dinnerRecipe(e),h=e.hostedDinner,a=s.calendar.agents[id],b=s.calendar.bookings.find(b=>b.id===l.bookingId);
 if(!recipe||!p.hostingPolicy||!b||b.members.length!==h.guestIds.length+1||![h.hostId,...h.guestIds].every(i=>b.members.includes(i)&&s.calendar.legs.some(x=>x.bookingId===b.id&&x.actorId===i&&x.type==='event'&&x.status==='completed'&&x.end===l.end)))throw Error('Invalid completed hosted dinner');
 if(id===h.hostId){
  if(!pantryRecipe(p,recipe))throw Error('Missing hosted dinner portions');
  consumeCookingLots(p,recipe,l,a);
  for(const [k,n] of Object.entries(recipe.pantryRecipe.units))p.pantry.stock[k]-=n;
  a.memory.push({eventId:JSON.stringify([l.id,'host-stock']),kind:'pantry-consumption',minute:l.end,units:{...recipe.pantryRecipe.units},priceOre:0,outcome:'completed'});
 }
 a.memory.push({eventId:JSON.stringify([l.id,'hosted-dinner']),kind:'hosted-dinner',role:id===h.hostId?'host':'guest',hostId:h.hostId,participants:b.members.filter(i=>i!==id),recipeId:h.recipe.id,placeId:e.placeId,minute:l.end,priceOre:0,...(h.familyDinner?.synthetic===true?{familyDinner:true}:{}),...(h.autonomousGenerated===true&&int(h.traditionWeekday)?{traditionWeekday:h.traditionWeekday}:{}),outcome:'completed'});
 a.memory.push({eventId:JSON.stringify([l.id,'daily-meal']),kind:'daily-meal',day:Math.floor(l.start/1440),slot:'dinner',setting:id===h.hostId?'home':'guest-home',placeId:e.placeId,minute:l.end,priceOre:0,outcome:'completed'});
}

export function startPilot(calendar,profiles,{synthetic=false,careerCatalog=null,freightConfig=null,publicFinance=null}={}){
 if(!synthetic||calendar?.version!==1||!int(calendar.minute)||calendar.minute%STEP||calendar.legs.length||calendar.bookings.length||Object.keys(calendar.agents).length!==Object.keys(profiles).length)throw Error('Settled synthetic pilot required');
 const copy=structuredClone(profiles);
 for(const [id,a] of Object.entries(calendar.agents)){
  const p=own(copy,id)?copy[id]:null;
  if(a.kind!=='npc'||!p||!Array.isArray(p.interests)||!['hunger','fatigue'].every(k=>Number.isFinite(p.needs?.[k])&&p.needs[k]>=0&&p.needs[k]<=100))throw Error('Invalid pilot actor');
  validateMealPolicy(p);
  validateFoodLifestyle(p);
  validatePantry(p,true);
  validateCooking(p,calendar.minute,true);
  validateHosting(p);
  validatePersonalCare(p,calendar.minute,true);
  validateWardrobe(p,calendar.minute,true);
  p.learning={};
 }
 const s={version:1,authority:'minute-calendar',synthetic:true,calendar:structuredClone(calendar),profiles:copy,nextDecision:calendar.minute,decisions:0};
 if(publicFinance!==null){fiscalPolicy(publicFinance);s.publicFinance=structuredClone(publicFinance);if(publicFinance.capital!==undefined){s.municipalCapitalTransactions=[];if(publicFinance.capital.replacementRules!==undefined)s.calendar.municipalCapitalContract=structuredClone(publicFinance.capital);publicCapitalState(s);}}
 validateFamily(s);
 syncFoodBudgets(s);
 initializeSocial(s);initializeGroups(s);initializeEconomy(s);initializeCareer(s,careerCatalog);initializeCulture(s);initializeBusinesses(s,true);if(freightConfig!==null)initializeFreightPilot(s,freightConfig);else if(Object.values(s.calendar.catalog).some(e=>e.businessEmployment?.production?.freightInputs))throw Error('Delivered material recipe requires freight pilot');return s;
}
function route(w,a,from,to){
 return w.routes.filter(r=>r.from===from&&r.to===to&&a.modes.includes(r.mode)&&int(r.costOre)&&Number.isSafeInteger(r.minutes)&&r.minutes>0).sort((a,b)=>a.costOre-b.costOre||a.minutes-b.minutes||cmp(a.id,b.id))[0];
}
function score(p,e){
 const base=e.kind==='meal'?.20+p.needs.hunger/125:e.kind==='rest'?.15+p.needs.fatigue/125:e.kind==='routine'?.25:effectiveInterests(p).includes(e.topicId)?.78:.32;
 return Math.min(1,Math.max(0,base+(own(p.learning,e.id)?p.learning[e.id].value:0)*.20));
}
// 9D-35: one actual unpaid task per agreed household event and day.
// Tasks are authored opportunities, not inferred gender or family duties.
function choreDefinition(e){
 const q=e?.householdChore;
 return e?.kind==='household-chore'&&q?.synthetic===true&&['dishes','cleaning','laundry','tidying'].includes(q.task)&&Array.isArray(q.weekdays)&&q.weekdays.length>0&&new Set(q.weekdays).size===q.weekdays.length&&q.weekdays.every(d=>int(d)&&d<7)&&int(q.minuteOfDay)&&q.minuteOfDay<1440&&int(e.durationMinutes)&&e.durationMinutes>=10&&e.durationMinutes<=120&&q.minuteOfDay+e.durationMinutes<=1440&&e.priceOre===0;
}
function choreLegs(s,h,id,from,to){
 const w=s.calendar;
 return w.legs.filter(l=>l.actorId===id&&l.type==='event'&&l.status!=='cancelled'&&l.start>=from&&l.start<to&&l.bookingId.startsWith('["9d35-chore",')&&JSON.parse(l.bookingId)[2]===h.householdId);
}
// 9D-36: derive material need from elapsed days and completed activities.
// Replaying calendar evidence avoids duplicate growth or supply consumption.
// 9D-37: authored packs of consumable task units, not food or a second wallet.
function supplyDefinition(e,h){
 const q=e?.householdSupply,policy=h.chores?.needs?.shopping;
 return !!policy&&e?.kind==='household-supply'&&q?.synthetic===true&&units(q.units,Object.keys(policy.capacity),true)&&int(e.priceOre)&&e.priceOre>0&&int(e.durationMinutes)&&e.durationMinutes>=10&&e.durationMinutes<=90&&e.placeId!==h.homeId;
}
function supplyLegs(s,h,id,week){
 const from=week*10080,to=from+10080;
 return s.calendar.legs.filter(l=>l.actorId===id&&l.status!=='cancelled'&&l.start>=from&&l.start<to&&l.bookingId.startsWith('["9d37-supply",')&&JSON.parse(l.bookingId)[2]===h.householdId);
}
function householdNeeds(s,h){
 const p=h.chores?.needs;if(!p)return null;
 const w=s.calendar,start=s.economy.householdNeedsStartedMinute;
 if(!int(start)||start>w.minute||w.archive&&w.archive.throughMinute>start)throw Error('Restore household needs history');
 const needs={...p.opening},supplies={...p.openingSupplies},tasks=Object.keys(needs),bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const retired=new Set(h.members.some(id=>s.profiles[id].wardrobePolicy?.lifecycle)?[...wardrobeStates(s,h.members).values()].flatMap(v=>v.life?.retiredChanges??[]):[]);
 let day=Math.floor(start/1440);
 function growTo(t){
  const next=Math.floor(t/1440);
  for(const k of tasks){needs[k]+=(next-day)*p.dailyIncrease[k];if(!int(needs[k]))throw Error('Unsafe household need');}
  day=next;
 }
 const events=w.legs.filter(l=>h.members.includes(l.actorId)&&l.type==='event'&&l.status==='completed'&&l.end>start&&l.end<=w.minute).sort((a,b)=>a.end-b.end||cmp(a.id,b.id));
 for(const l of events){
  growTo(l.end);
  const e=w.catalog[bookings.get(l.bookingId)?.eventId];if(!e)throw Error('Missing household needs event');
  if(e.placeId===h.homeId&&e.kind==='meal'&&e.dailyMeal?.setting==='home'){needs.dishes+=p.dishesPerHomeMeal;if(!int(needs.dishes))throw Error('Unsafe dishes need');}
  if(l.bookingId.startsWith('["9d38-care",')&&e.personalCare?.task==='clothes'&&s.profiles[l.actorId].wardrobePolicy&&!retired.has(l.id)){needs.laundry++;if(!int(needs.laundry))throw Error('Unsafe laundry need');}
  if(l.bookingId.startsWith('["9d37-supply",')&&JSON.parse(l.bookingId)[2]===h.householdId&&supplyDefinition(e,h)){
   for(const [k,n] of Object.entries(e.householdSupply.units)){
    supplies[k]+=n;if(!int(supplies[k])||supplies[k]>p.shopping.capacity[k])throw Error('Completed supply purchase exceeds capacity');
   }
  }
  if(l.bookingId.startsWith('["9d35-chore",')&&JSON.parse(l.bookingId)[2]===h.householdId&&choreDefinition(e)){
   const k=e.householdChore.task;
   if(supplies[k]<p.suppliesPerTask[k])throw Error('Completed chore exceeds supplies');
   needs[k]=Math.max(0,needs[k]-p.relief[k]);supplies[k]-=p.suppliesPerTask[k];
  }
 }
 growTo(w.minute);
 const reserved=Object.fromEntries(tasks.map(k=>[k,0]));
 for(const l of w.legs){
  if(l.type!=='event'||!['pending','active'].includes(l.status)||!l.bookingId.startsWith('["9d35-chore",')||JSON.parse(l.bookingId)[2]!==h.householdId)continue;
  const e=w.catalog[bookings.get(l.bookingId)?.eventId];if(!choreDefinition(e))throw Error('Missing reserved chore');
  reserved[e.householdChore.task]++;
 }
 return {needs,supplies,reserved};
}
export function householdNeedsReview(s,id){
 validate(s);
 const h=(s.economy?.housingContracts??[]).find(x=>x.chores?.needs&&x.members.includes(id));
 if(!h)return null;
 const state=householdNeeds(s,h),p=h.chores.needs;
 return {synthetic:true,householdId:h.householdId,asOfMinute:s.calendar.minute,tasks:Object.keys(state.needs).map(task=>({task,needUnits:state.needs[task],threshold:p.threshold[task],supplies:state.supplies[task],reservedTasks:state.reserved[task],due:state.needs[task]>=p.threshold[task],suppliesAvailable:state.supplies[task]>=p.suppliesPerTask[task]})),scope:'synthetic needs and consumables; daily accumulation and completed home meals'};
}
export function householdSupplyReview(s,id,{week=Math.floor(s.calendar.minute/10080)}={}){
 validate(s);
 const h=(s.economy?.housingContracts??[]).find(x=>x.chores?.needs?.shopping&&x.members.includes(id));
 if(!h)return null;
 if(!int(week)||!int((week+1)*10080)||s.calendar.archive&&week*10080<s.calendar.archive.throughMinute)throw Error('Invalid or archived supply week');
 const policy=h.chores.needs.shopping;
 const members=policy.preferences.map(q=>{
  const legs=supplyLegs(s,h,q.actorId,week),spentOre=legs.filter(l=>['active','completed'].includes(l.status)).reduce((n,l)=>n+l.priceOre,0),reservedOre=legs.filter(l=>l.status==='pending').reduce((n,l)=>n+l.priceOre,0);
  return {actorId:q.actorId,weeklyBudgetOre:q.personalWeeklyBudgetOre,spentOre,reservedOre,remainingOre:q.personalWeeklyBudgetOre-spentOre-reservedOre,completedPurchases:legs.filter(l=>l.type==='event'&&l.status==='completed').length};
 });
 const totals=Object.fromEntries(['weeklyBudgetOre','spentOre','reservedOre','remainingOre','completedPurchases'].map(k=>[k,members.reduce((n,m)=>n+m[k],0)]));
 return {synthetic:true,householdId:h.householdId,week,members,totals,stock:householdNeeds(s,h).supplies};
}
function planHouseholdSupplies(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440,week=Math.floor(now/10080);
 for(const h of s.economy.housingContracts??[]){
  const policy=h.chores?.needs?.shopping;if(!policy)continue;
  const w=s.calendar;
  if(w.archive&&week*10080<w.archive.throughMinute||w.legs.some(l=>['pending','active'].includes(l.status)&&l.bookingId.startsWith('["9d37-supply",')&&JSON.parse(l.bookingId)[2]===h.householdId))continue;
  const state=householdNeeds(s,h),options=[];
  for(const eventId of policy.eventIds){
   const e=w.catalog[eventId];if(!supplyDefinition(e,h))continue;
   const pack=e.householdSupply.units;
   if(!Object.entries(pack).some(([k,n])=>n>0&&state.supplies[k]<=policy.reorderUnits[k]&&h.chores.needs.suppliesPerTask[k]>0)||Object.entries(pack).some(([k,n])=>state.supplies[k]+n>policy.capacity[k]))continue;
   for(const q of policy.preferences){
    const id=q.actorId,a=w.agents[id],p=s.profiles[id],job=p.economyPolicy.work;
    if(!q.acceptedEventIds.includes(eventId)||a.placeId!==h.homeId||p.needs.hunger>=65||p.needs.fatigue>=75||w.legs.some(l=>l.actorId===id&&['active','pending'].includes(l.status)))continue;
    const out=route(w,a,h.homeId,e.placeId),back=route(w,a,e.placeId,h.homeId);if(!out||!back)continue;
    const start=Math.max(now+out.minutes,e.startMinute??0),end=start+e.durationMinutes,finish=end+back.minutes,total=e.priceOre+out.costOre+back.costOre;
    if(finish>Math.min(now+limit,base+1440)||e.endMinute!=null&&end>e.endMinute||job&&job.weekdays.includes(day%7)&&start-out.minutes<base+job.endMinute&&finish>base+job.startMinute)continue;
    const used=supplyLegs(s,h,id,week).reduce((n,l)=>n+l.priceOre,0);
    if(!int(total)||total>q.maxTripOre||total>q.personalWeeklyBudgetOre-used||!canSpendDiscretionary(s,id,total))continue;
    options.push({id,e,start,out,back,total,used});
   }
  }
  options.sort((a,b)=>a.total-b.total||a.used-b.used||cmp(a.id,b.id)||cmp(a.e.id,b.e.id));
  for(const {id,e,start,out,back} of options){
   const r=reserve(w,{bookingId:JSON.stringify(['9d37-supply',now,h.householdId,e.id,id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:{outRoute:out.id,returnRoute:back.id}}});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
function planHouseholdChores(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440,week=Math.floor(day/7)*10080;
 for(const h of s.economy.housingContracts??[]){
  if(!h.chores)continue;
  for(const eventId of h.chores.eventIds){
   const w=s.calendar,e=w.catalog[eventId];if(!choreDefinition(e)||e.placeId!==h.homeId||!e.householdChore.weekdays.includes(day%7))continue;
   const state=h.chores.needs?householdNeeds(s,h):null,k=e.householdChore.task;
   if(e.householdChore.wardrobeLaundry!==undefined&&(!state||!laundryDefinition(e)||!h.members.some(id=>s.profiles[id].wardrobePolicy?.laundryEventIds.includes(eventId)&&wardrobeState(s,id).dirty.length>0)))continue;
   if(state&&(state.needs[k]<h.chores.needs.threshold[k]||state.reserved[k]>0||state.supplies[k]<h.chores.needs.suppliesPerTask[k]))continue;
   const start=base+e.householdChore.minuteOfDay,end=start+e.durationMinutes,bookingId=JSON.stringify(['9d35-chore',day,h.householdId,eventId]);
   if(start<now||end>now+limit||w.bookings.some(b=>b.id===bookingId)||w.archive?.bookingIds.includes(bookingId)||w.archive&&week<w.archive.throughMinute)continue;
   const candidates=h.chores.preferences.flatMap(q=>{
    const id=q.actorId,p=s.profiles[id],a=w.agents[id],job=p.economyPolicy.work;
    if(!q.acceptedEventIds.includes(eventId)||a.placeId!==h.homeId||p.needs.hunger>=65||p.needs.fatigue>=75||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status))||job&&job.weekdays.includes(day%7)&&start<base+job.endMinute&&end>base+job.startMinute)return [];
    const weekly=choreLegs(s,h,id,week,week+10080).reduce((n,l)=>n+l.end-l.start,0),daily=choreLegs(s,h,id,base,base+1440).reduce((n,l)=>n+l.end-l.start,0);
    return weekly+e.durationMinutes<=q.maxWeeklyMinutes&&daily+e.durationMinutes<=q.maxDailyMinutes?[{id,weekly,daily}]:[];
   }).sort((a,b)=>a.weekly-b.weekly||a.daily-b.daily||cmp(a.id,b.id));
   for(const {id} of candidates){
    const r=reserve(w,{bookingId,eventId,start,members:[id],accepted:[id]});
    if(r.ok){s.calendar=r.world;break;}
   }
  }
 }
}
export function householdWorkReview(s,id,{week=Math.floor(s.calendar.minute/10080)}={}){
 validate(s);
 const h=(s.economy?.housingContracts??[]).find(h=>h.chores&&h.members.includes(id));
 if(!h)return null;
 if(!int(week)||!int((week+1)*10080))throw Error('Invalid household work week');
 const from=week*10080,to=from+10080;
 if(s.calendar.archive&&from<s.calendar.archive.throughMinute)throw Error('Restore archived household work history');
 const members=h.chores.preferences.map(q=>{
  const legs=choreLegs(s,h,q.actorId,from,to);
  return {actorId:q.actorId,maxWeeklyMinutes:q.maxWeeklyMinutes,completedMinutes:legs.filter(l=>l.status==='completed').reduce((n,l)=>n+l.end-l.start,0),reservedMinutes:legs.filter(l=>['pending','active'].includes(l.status)).reduce((n,l)=>n+l.end-l.start,0),completedTasks:legs.filter(l=>l.status==='completed').length,cookingDuties:s.calendar.agents[q.actorId].memory.filter(m=>m.kind==='household-meal'&&m.role==='cook'&&m.outcome==='completed'&&m.minute>from&&m.minute<=to).length};
 });
 const totals=Object.fromEntries(['completedMinutes','reservedMinutes','completedTasks','cookingDuties'].map(k=>[k,members.reduce((n,m)=>n+m[k],0)]));
 return {synthetic:true,householdId:h.householdId,week,members,totals,scope:'unpaid chore event minutes; cooking duties counted separately, no inferred preparation duration'};
}
// 9D-38: personal hygiene is a private, opt-in synthetic routine. The
// state is reconstructed from completed events, never from a public rating.
const careTasks=['shower','teeth','clothes'];
// 9D-39: durable, individually owned outfit units. The wardrobe ledger is
// derived from completed changes and explicitly accepted shared laundry.
const outfitKinds=['casual','work','formal'];
function validateWardrobe(p,now,initial=false){
 const q=p.wardrobePolicy;
 if(q===undefined){if(p.wardrobe!==undefined)throw Error('Wardrobe without policy');return;}
 if(q?.synthetic!==true||!p.personalCarePolicy||p.personalCarePolicy.unitsPerUse.clothes!==0||p.personalCarePolicy.openingSupplies.clothes!==0||!q.openingClean||Object.keys(q.openingClean).length!==outfitKinds.length||!outfitKinds.every(k=>own(q.openingClean,k)&&int(q.openingClean[k])&&q.openingClean[k]<=1000)||!outfitKinds.includes(q.openingWorn)||!Array.isArray(q.laundryEventIds)||new Set(q.laundryEventIds).size!==q.laundryEventIds.length||!q.laundryEventIds.every(x=>typeof x==='string'&&x.trim())||!Array.isArray(q.acceptedKinds)||!q.acceptedKinds.length||new Set(q.acceptedKinds).size!==q.acceptedKinds.length||!q.acceptedKinds.every(x=>outfitKinds.includes(x)))throw Error('Invalid wardrobe policy');
 const shop=q.shopping;
 if(shop!==undefined&&(!p.economyPolicy||shop?.synthetic!==true||!Array.isArray(shop.eventIds)||shop.eventIds.length>40||new Set(shop.eventIds).size!==shop.eventIds.length||!shop.eventIds.every(x=>typeof x==='string'&&x.trim())||!int(shop.weeklyBudgetOre)||!int(shop.maxTripOre)||!int(shop.maxOwned)||shop.maxOwned>1000||shop.maxOwned<1+Object.values(q.openingClean).reduce((n,x)=>n+x,0)||!shop.targetOwned||Object.keys(shop.targetOwned).length!==outfitKinds.length||!outfitKinds.every(k=>own(shop.targetOwned,k)&&int(shop.targetOwned[k])&&shop.targetOwned[k]<=shop.maxOwned&&(q.acceptedKinds.includes(k)||shop.targetOwned[k]===0))||Object.values(shop.targetOwned).reduce((n,x)=>n+x,0)>shop.maxOwned))throw Error('Invalid wardrobe shopping policy');
 const life=q.lifecycle;
 if(life!==undefined&&(life?.synthetic!==true||!int(life.maximumCondition)||life.maximumCondition<2||life.maximumCondition>100||!int(life.openingWornCondition)||life.openingWornCondition<1||life.openingWornCondition>life.maximumCondition||!int(life.minutesPerWearUnit)||life.minutesPerWearUnit<1||life.minutesPerWearUnit>10080||!int(life.repairThreshold)||life.repairThreshold<1||life.repairThreshold>=life.maximumCondition||!int(life.repairGain)||life.repairGain<1||life.repairGain>life.maximumCondition||!Array.isArray(life.repairEventIds)||life.repairEventIds.length>40||new Set(life.repairEventIds).size!==life.repairEventIds.length||!life.repairEventIds.every(x=>typeof x==='string'&&x.trim())))throw Error('Invalid wardrobe lifecycle policy');
 const used=shop?.secondhand;
 if(used!==undefined&&(!life||used?.synthetic!==true||!int(used.minimumConditionPercent)||used.minimumConditionPercent<1||used.minimumConditionPercent>99||typeof used.preferUsed!=='boolean'))throw Error('Invalid secondhand preference');
 const donation=q.donation;
 if(donation!==undefined&&(!life||!p.economyPolicy||donation?.synthetic!==true||!Array.isArray(donation.eventIds)||donation.eventIds.length>40||new Set(donation.eventIds).size!==donation.eventIds.length||!donation.eventIds.every(x=>typeof x==='string'&&x.trim())||!int(donation.maxTripOre)||!int(donation.maxWeeklyDonations)||donation.maxWeeklyDonations>20||!donation.minRetained||Object.keys(donation.minRetained).length!==outfitKinds.length||!outfitKinds.every(k=>own(donation.minRetained,k)&&int(donation.minRetained[k])&&donation.minRetained[k]>=Math.max(1,shop?.targetOwned[k]??0)&&donation.minRetained[k]<=1000)))throw Error('Invalid wardrobe donation policy');
 const sale=q.sale;
 if(sale!==undefined&&(!life||!p.economyPolicy||sale?.synthetic!==true||!Array.isArray(sale.eventIds)||sale.eventIds.length>40||new Set(sale.eventIds).size!==sale.eventIds.length||!sale.eventIds.every(x=>typeof x==='string'&&x.trim())||!int(sale.maxTripOre)||!int(sale.maxWeeklySales)||sale.maxWeeklySales>20||!sale.minRetained||Object.keys(sale.minRetained).length!==outfitKinds.length||!outfitKinds.every(k=>own(sale.minRetained,k)&&int(sale.minRetained[k])&&sale.minRetained[k]>=Math.max(1,shop?.targetOwned[k]??0)&&sale.minRetained[k]<=1000)))throw Error('Invalid wardrobe sale policy');
 if(initial)p.wardrobe={startedMinute:now,policy:structuredClone(q)};
 if(!p.wardrobe||!int(p.wardrobe.startedMinute)||p.wardrobe.startedMinute>now||JSON.stringify(q)!==JSON.stringify(p.wardrobe.policy))throw Error('Invalid wardrobe history or changed policy');
}
function laundryDefinition(e){
 const q=e?.householdChore?.wardrobeLaundry;
 return choreDefinition(e)&&e.householdChore.task==='laundry'&&q?.synthetic===true&&int(q.capacity)&&q.capacity>0&&q.capacity<=40;
}
function wardrobeHousehold(s,id){return (s.economy?.housingContracts??[]).find(h=>h.members.includes(id));}
// 9D-40: wardrobe purchases are ordinary calendar expenses, not gifts or
// a second wallet. Dirty and worn clothes count towards ownership targets.
// 9D-42: finite authored secondhand stock. Condition is retained and
// the price ceiling is a synthetic proportional reference-price rule.
function usedListing(e){
 const q=e?.outfitPurchase?.secondhand;
 return q?.synthetic===true&&int(q.stock)&&(q.stock>0||q.stock===0&&(q.acceptsDonations===true||q.acceptsSales===true))&&q.stock<=10000&&int(q.conditionPercent)&&q.conditionPercent>=1&&q.conditionPercent<100&&int(q.referencePriceOre)&&q.referencePriceOre>0&&int(q.referencePriceOre*q.conditionPercent)&&int(e.priceOre)&&e.priceOre>0&&e.priceOre<=Math.floor(q.referencePriceOre*q.conditionPercent/100);
}
function usedCommitted(w,eventId){
 const ids=new Set(w.bookings.filter(b=>b.eventId===eventId).map(b=>b.id));
 return w.legs.filter(l=>l.type==='event'&&l.status!=='cancelled'&&ids.has(l.bookingId)).reduce((n,l)=>n+w.catalog[eventId].outfitPurchase.count,0);
}
// 9D-42B: donations replenish a finite listing only upon a completed
// transfer. The donation event identifies a single exact-condition listing.
function donationDefinition(w,e,p){
 const q=e?.outfitDonation,policy=p?.wardrobePolicy?.donation,target=w.catalog[q?.listingId];
 return !!policy&&e?.kind==='outfit-donation'&&q?.synthetic===true&&policy.eventIds.includes(e.id)&&target?.kind==='outfit-purchase'&&usedListing(target)&&target.outfitPurchase.secondhand.acceptsDonations===true&&target.outfitPurchase.count===1&&target.placeId===e.placeId&&p.wardrobePolicy.acceptedKinds.includes(target.outfitPurchase.kind)&&e.priceOre===0&&int(e.durationMinutes)&&e.durationMinutes>=10&&e.durationMinutes<=90?target:null;
}
function donatedStock(w,eventId){
 const ids=new Set(w.bookings.filter(b=>w.catalog[b.eventId]?.kind==='outfit-donation'&&w.catalog[b.eventId].outfitDonation?.listingId===eventId&&b.id.startsWith('["9d42-donation",')).map(b=>b.id));
 return w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&ids.has(l.bookingId)).length;
}
function donationIndex(v,target){
 const k=target.outfitPurchase.kind,percent=target.outfitPurchase.secondhand.conditionPercent;
 return v.life.clean[k].findIndex(n=>n*100===percent*v.life.policy.maximumCondition);
}
// 9D-43: listing-specific merchant account with explicit opening cash.
function merchantListing(e){
 const q=e?.outfitPurchase?.secondhand;
 return usedListing(e)&&q.acceptsSales===true&&e.outfitPurchase.count===1&&(q.business!==undefined?validBusiness(q.business)&&q.openingCashOre===undefined:int(q.openingCashOre));
}
// 9D-44: each explicitly authored business owns one cash account.
function validBusiness(q){
 return q?.synthetic===true&&typeof q.id==='string'&&q.id.trim().length>0&&int(q.openingCashOre)&&(q.operations===undefined||validBusinessOperations(q.operations));
}
// 9D-45: fixed operating obligations accrue by completed calendar day.
function validBusinessOperations(q){
 return q?.synthetic===true&&int(q.rentOre)&&int(q.utilitiesOre)&&int(q.otherOre)&&int(q.cashReserveOre)&&int(q.rentOre+q.utilitiesOre+q.otherOre)&&int(q.cycleDays)&&q.cycleDays>=1&&q.cycleDays<=90&&q.rentOre+q.utilitiesOre+q.otherOre>0;
}
function businessContracts(w){
 const groups=new Map();
 for(const e of Object.values(w.catalog)){
  const q=e.outfitPurchase?.secondhand?.business;if(q===undefined)continue;
  if(!merchantListing(e)||e.kind!=='outfit-purchase'||!own(w.places,e.placeId))throw Error('Invalid business listing');
  const prev=groups.get(q.id);
  if(prev&&(prev.placeId!==e.placeId||prev.openingCashOre!==q.openingCashOre||JSON.stringify(prev.operations)!==JSON.stringify(q.operations)))throw Error('Inconsistent business account');
  const h=prev??{businessId:q.id,placeId:e.placeId,openingCashOre:q.openingCashOre,listingIds:[],...(q.operations?{operations:structuredClone(q.operations)}:{})};
  h.listingIds.push(e.id);groups.set(q.id,h);
 }
 for(const e of Object.values(w.catalog)){
  const q=e.businessEmployment;if(q===undefined)continue;
  const h=groups.get(q?.businessId);
  if(!h?.operations||q.synthetic!==true||e.kind!=='work'||e.placeId!==h.placeId||e.priceOre!==0||!int(e.durationMinutes)||e.durationMinutes<1||e.durationMinutes>120||!int(q.wageOrePerHour)||q.wageOrePerHour<1||!int(q.wageOrePerHour*e.durationMinutes)||Math.floor(q.wageOrePerHour*e.durationMinutes/60)<1)throw Error('Invalid business employment event');
  const production=q.production;
  if(production!==undefined&&(production?.synthetic!==true||typeof production.eventId!=='string'||!int(production.units)||production.units<1||production.units>100))throw Error('Invalid work production');
  if(production?.freightInputs!==undefined){
   const r=production.freightInputs;
   if(production.input!==undefined||!Array.isArray(r)||!r.length||r.length>20||new Set(r.map(x=>x.productId)).size!==r.length||!r.every(x=>x?.synthetic===true&&typeof x.productId==='string'&&x.productId.startsWith('freight:')&&!own(w.catalog,x.productId)&&int(x.units)&&x.units>0&&x.units<=10000))throw Error('Invalid delivered material recipe');
  }
  (h.employmentEvents??=[]).push({eventId:e.id,wageOrePerHour:q.wageOrePerHour,durationMinutes:e.durationMinutes,...(production?{production:structuredClone(production)}:{})});
 }
 for(const e of Object.values(w.catalog)){
  const q=e.businessProduct;if(q===undefined)continue;
  const h=groups.get(q?.businessId);
  if(!h?.operations||q.synthetic!==true||e.kind!=='business-purchase'||e.placeId!==h.placeId||!int(e.priceOre)||e.priceOre<1||!int(e.durationMinutes)||e.durationMinutes<10||e.durationMinutes>90||!int(q.units)||q.units<1||q.units>100||!h.employmentEvents?.some(j=>j.production?.eventId===e.id))throw Error('Invalid business product');
  (h.products??=[]).push({eventId:e.id,units:q.units,priceOre:e.priceOre,durationMinutes:e.durationMinutes});
 }
 const dependencies=new Map();
 for(const h of groups.values())for(const j of h.employmentEvents??[]){
  if(j.production&&!h.products?.some(x=>x.eventId===j.production.eventId))throw Error('Missing business production target');
  const input=j.production?.input;if(input===undefined)continue;
  const e=w.catalog[input?.eventId],supplier=groups.get(e?.businessProduct?.businessId);
  if(input?.synthetic!==true||!int(input.packs)||input.packs<1||input.packs>100||!supplier?.products?.some(p=>p.eventId===e.id)||supplier.businessId===h.businessId||!int(input.packs*e.priceOre)||!int(input.packs*e.businessProduct.units))throw Error('Invalid production input');
  const deps=dependencies.get(j.production.eventId)??new Set();deps.add(e.id);dependencies.set(j.production.eventId,deps);
  (h.materialInputs??=[]).push({workEventId:j.eventId,supplierId:supplier.businessId,productId:e.id,packs:input.packs,units:input.packs*e.businessProduct.units,costOre:input.packs*e.priceOre});
 }
 const visiting=new Set(),visited=new Set();
 function visit(id){
  if(visiting.has(id))throw Error('Cyclic production input');
  if(visited.has(id))return;
  visiting.add(id);for(const dep of dependencies.get(id)??[])visit(dep);visiting.delete(id);visited.add(id);
 }
 for(const id of dependencies.keys())visit(id);
 for(const h of groups.values())h.materialInputs?.sort((a,b)=>cmp(a.workEventId,b.workEventId));
 return [...groups.values()].sort((a,b)=>cmp(a.businessId,b.businessId)).map(h=>({...h,listingIds:h.listingIds.sort(cmp),...(h.employmentEvents?{employmentEvents:h.employmentEvents.sort((a,b)=>cmp(a.eventId,b.eventId))}:{}),...(h.products?{products:h.products.sort((a,b)=>cmp(a.eventId,b.eventId))}:{})}));
}
function fiscalPolicy(p){
 if(p?.synthetic!==true||p.accepted!==true||!int(p.openingCashOre)||!int(p.wageTaxBps)||p.wageTaxBps>10000)throw Error('Invalid public finance policy');
 const u=p.publicEmployment;
 if(u!==undefined&&(u?.synthetic!==true||u.accepted!==true||!Array.isArray(u.jobIds)||!u.jobIds.length||u.jobIds.length>40||new Set(u.jobIds).size!==u.jobIds.length||!u.jobIds.every(id=>typeof id==='string'&&id.length)||!int(u.budgetOre)||!int(u.minimumTreasuryOre)))throw Error('Invalid public employment policy');
 const r=p.retraining;
 if(r!==undefined&&(r?.synthetic!==true||r.accepted!==true||!Array.isArray(r.courseIds)||!r.courseIds.length||r.courseIds.length>40||new Set(r.courseIds).size!==r.courseIds.length||!r.courseIds.every(id=>typeof id==='string'&&id.length)||!int(r.minimumJoblessDays)||r.minimumJoblessDays>90))throw Error('Invalid public retraining policy');
 const z=p.stabilization;
 if(z!==undefined&&(z?.synthetic!==true||z.accepted!==true||!int(z.dailySupplementOre)||!z.dailySupplementOre||!int(z.totalBudgetOre)||z.totalBudgetOre<z.dailySupplementOre||!int(z.maxDays)||z.maxDays<1||z.maxDays>90||!int(z.minimumTreasuryOre)))throw Error('Invalid stabilization policy');
 const t=p.businessTax;
 if(t!==undefined&&(t?.synthetic!==true||t.accepted!==true||!int(t.rateBps)||t.rateBps>10000||!Array.isArray(t.businessIds)||!t.businessIds.length||new Set(t.businessIds).size!==t.businessIds.length||!t.businessIds.every(id=>typeof id==='string'&&id.length)))throw Error('Invalid business tax policy');
 const b=p.weeklyTaxBrackets;
 if(b!==undefined&&(!Array.isArray(b)||!b.length||b.length>20||p.wageTaxBps!==0||b[0]?.fromOre!==0||b.some((r,i)=>!int(r?.fromOre)||!int(r.rateBps)||r.rateBps>10000||i>0&&(r.fromOre<=b[i-1].fromOre||r.rateBps<b[i-1].rateBps))))throw Error('Invalid marginal wage tax brackets');
 const limits=p.spendingLimits;
 if(limits!==undefined&&(!limits||typeof limits!=='object'||Array.isArray(limits)||!int(limits.educationOre)||!int(limits.assistanceOre)||!int(limits.protectedAssistanceOre)||limits.protectedAssistanceOre>limits.assistanceOre))throw Error('Invalid public spending limits');
}
function validateBusinessTax(s,contracts,initial=false){
 const t=s.publicFinance?.businessTax,w=s.calendar;
 if(t&&(!t.businessIds.every(id=>contracts.some(h=>h.businessId===id&&h.operations))))throw Error('Unknown taxable business');
 const policy=t?{rateBps:t.rateBps,businessIds:[...t.businessIds]}:null;
 if(initial&&policy)w.businessTaxPolicy=structuredClone(policy);
 if(JSON.stringify(w.businessTaxPolicy??null)!==JSON.stringify(policy))throw Error('Changed business tax policy');
}
// 9D-82C: optional municipal asset requests, with no second payroll or wallet.
const maintenanceRequestPrefix='["9d82-maintenance",';
function validateMunicipalInfrastructure(s,initial=false){
 const p=s.publicFinance?.publicEmployment,q=p?.infrastructure,w=s.calendar;
 if(!q){if(s.municipalMaintenanceOrders!==undefined)throw Error('Maintenance orders without policy');return;}
 if(q.synthetic!==true||q.accepted!==true||!Array.isArray(p.services)||!Array.isArray(q.assets)||!q.assets.length||!Array.isArray(q.maintenanceRules)||q.maintenanceRules.length>200||new Set(q.maintenanceRules.map(r=>r?.assetId)).size!==q.maintenanceRules.length)throw Error('Invalid municipal infrastructure policy');
 const assets=new Map(q.assets.map(a=>[a.assetId,a]));
 // 9D-83C9: explicit opt-in for one physical asset per ordinary service.
 // Repair services remain independent, so replay has no circular dependencies.
 if(q.capacityPolicies!==undefined){
  const policies=q.capacityPolicies;
  if(!Array.isArray(policies)||!policies.length||policies.length>200||new Set(policies.map(x=>x?.assetId)).size!==policies.length)throw Error('Invalid municipal capacity policies');
  for(const policy of policies){
   const a=assets.get(policy?.assetId),service=p.services.find(x=>x.serviceId===a?.serviceId);
   if(!a||!service||service.sector==='infrastructure'||q.assets.filter(x=>x.serviceId===a.serviceId).length!==1)throw Error('Unsupported municipal capacity asset');
   municipalBlockCapacity(service.unitsPerBlock,a.openingConditionBps,policy);
  }
 }
 for(const r of q.maintenanceRules){
  const a=assets.get(r?.assetId),service=p.services.find(x=>x.serviceId===r?.serviceId);
  if(r?.synthetic!==true||r.accepted!==true||!a||!service||service.sector!=='infrastructure'||service.demandStaffing!==true||service.serviceId===a.serviceId||!own(w.agents,r.requesterId)||!int(r.restorePerUnitBps)||r.restorePerUnitBps<1||r.restorePerUnitBps>10000||!int(r.targetConditionBps)||r.targetConditionBps<=a.maintenanceThresholdBps||r.targetConditionBps>10000||!int(r.maxUnits)||r.maxUnits<1||r.maxUnits>1000)throw Error('Invalid municipal maintenance rule');
 }
 if(initial){
  infrastructureFromServiceReview({synthetic:true,authority:'read-only',minute:w.minute,rows:p.services.map(x=>({...x,deliveries:[],servedUnits:0}))},q.assets);
  if(q.assets.some(a=>a.maintenanceRequests.some(m=>m.requestId.startsWith(maintenanceRequestPrefix))))throw Error('Reserved municipal request ID');
  s.municipalMaintenanceOrders=[];
 }
 const orders=s.municipalMaintenanceOrders;
 if(!Array.isArray(orders)||orders.length>10000||new Set(orders.map(o=>o?.id)).size!==orders.length)throw Error('Invalid municipal maintenance orders');
 const rules=new Map(q.maintenanceRules.map(r=>[r.assetId,r]));
 for(const o of orders){
  const r=rules.get(o?.assetId),a=assets.get(o?.assetId);
  if(!r||o.synthetic!==true||o.accepted!==true||o.serviceId!==r.serviceId||o.actorId!==r.requesterId||o.restorePerUnitBps!==r.restorePerUnitBps||!int(o.requestedMinute)||o.requestedMinute<a.commissionedMinute||o.requestedMinute>w.minute||o.requestedMinute%STEP||o.id!==JSON.stringify(['9d82-maintenance',o.assetId,o.requestedMinute])||!int(o.units)||!o.units||o.units>r.maxUnits)throw Error('Invalid municipal maintenance order');
 }
}
function municipalAssetReview(s,serviceReview){
 const q=s.publicFinance?.publicEmployment?.infrastructure;if(!q)return null;
 const orders=s.municipalMaintenanceOrders,rows=serviceReview.rows;
 const assets=q.assets.map(a=>({...a,maintenanceRequests:[...a.maintenanceRequests,...orders.filter(o=>o.assetId===a.assetId).map(o=>({serviceId:o.serviceId,requestId:o.id,restorePerUnitBps:o.restorePerUnitBps}))]}));
 const review=infrastructureFromServiceReview(serviceReview,assets);
 const orderRows=orders.map(o=>{
  const r=rows.find(x=>x.serviceId===o.serviceId)?.requests.find(x=>x.requestId===o.id);
  if(!r||r.requestedUnits!==o.units)throw Error('Missing municipal service order');
  return {...o,servedUnits:r.servedUnits,remainingUnits:r.remainingUnits,completedMinute:r.completedMinute,status:r.remainingUnits?'pending':'completed'};
 });
 // Repeated orders are permitted only after the previous service request closed.
 const byAsset=new Map();
 for(const o of orderRows.slice().sort((a,b)=>a.requestedMinute-b.requestedMinute||cmp(a.id,b.id))){
  const prev=byAsset.get(o.assetId);
  if(prev&&(prev.completedMinute===null||prev.completedMinute>o.requestedMinute))throw Error('Overlapping municipal maintenance orders');
  byAsset.set(o.assetId,o);
 }
 return {...review,orders:orderRows};
}
export function publicInfrastructureReview(s){
 validate(s);if(!s.publicFinance?.publicEmployment?.infrastructure)return null;
 return municipalAssetReview(s,publicServiceState(s));
}
// 9D-83C10A: compare the current queue at frozen productivity with a
// separate repair-first scenario. No new budget or payroll is created.
function municipalProductionState(s,serviceReview,review,availableOre){
 const p=s.publicFinance?.publicEmployment,q=p?.infrastructure;
 if(!q?.capacityPolicies)return [];
 const wage=row=>{const job=s.career.catalog.jobs.find(j=>j.id===row.jobId);return Math.floor(job.wageOrePerHour*s.calendar.catalog[job.eventId].durationMinutes/60);};
 return q.capacityPolicies.map(policy=>{
  const asset=q.assets.find(x=>x.assetId===policy.assetId),a=review.assets.find(x=>x.assetId===policy.assetId);
  const row=serviceReview.rows.find(x=>x.serviceId===a.serviceId),service=p.services.find(x=>x.serviceId===a.serviceId);
  const rule=q.maintenanceRules.find(x=>x.assetId===a.assetId);
  const pendingMaintenance=review.orders.some(o=>o.assetId===a.assetId&&o.status==='pending')||asset.maintenanceRequests.some(m=>(serviceReview.rows.find(x=>x.serviceId===m.serviceId)?.requests.find(x=>x.requestId===m.requestId)?.remainingUnits??0)>0||p.serviceRequests.some(x=>x.serviceId===m.serviceId&&x.id===m.requestId&&x.requestedMinute>s.calendar.minute));
  let repair=null;
  if(rule&&a.status==='maintenance-needed'&&!pendingMaintenance){
   const repairService=p.services.find(x=>x.serviceId===rule.serviceId),repairRow=serviceReview.rows.find(x=>x.serviceId===rule.serviceId);
   const units=Math.min(rule.maxUnits,Math.ceil((rule.targetConditionBps-a.conditionBps)/rule.restorePerUnitBps));
   const restored=Math.min(10000,a.conditionBps+units*rule.restorePerUnitBps);
   repair={units,unitsPerBlock:repairService.unitsPerBlock,blockWageOre:wage(repairRow),restoredBlockCapacityUnits:municipalBlockCapacity(service.unitsPerBlock,restored,policy).capacityUnits};
  }
  return {assetId:a.assetId,serviceId:a.serviceId,conditionBps:a.conditionBps,assetStatus:a.status,pendingMaintenance,...municipalProductionOptions({backlogUnits:row.backlogUnits,pendingBlocks:row.pendingBlocks,currentBlockCapacityUnits:row.currentBlockCapacityUnits,workBlockWageOre:wage(row),availableOre,repair})};
 });
}
export function publicMunicipalProductionReview(s){
 validate(s);
 if(!s.publicFinance?.publicEmployment?.infrastructure?.capacityPolicies)return null;
 const service=publicServiceState(s),review=municipalAssetReview(s,service),availableOre=publicWorkHeadroom(s),capital=municipalInvestmentState(s);
 const rows=municipalProductionState(s,service,review,availableOre).map(r=>({...r,investment:{replacementEstimateOre:review.assets.find(a=>a.assetId===r.assetId).replacementEstimateOre,proposed:capital?.proposals.find(x=>x.assetId===r.assetId)??null,deferred:capital?.deferred.find(x=>x.assetId===r.assetId)??null,capacityCreditUnits:0}}));
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,availableOre,rows,scope:'Static per-asset estimates against shared payroll headroom; not additive budget commitments. Future wear, shift timing, worker availability and competing repair queues are not forecast. Capital purchases create no capacity before commissioning.'};
}
// 9D-83C11: one asset at a time, three independent scenarios, no state mutation.
export function publicMunicipalLongTermReview(s,assumptions){
 validate(s);
 const p=s.publicFinance?.publicEmployment,q=p?.infrastructure;
 if(!q?.capacityPolicies)return null;
 if(assumptions?.synthetic!==true||assumptions.accepted!==true)throw Error('Explicit synthetic forecast assumptions required');
 const {assetId,dailyDemandUnits,workBlocksPerDay,operatingBudgetOre,capitalBudgetOre=0,commissioningDays}=assumptions;
 const asset=q.assets.find(a=>a.assetId===assetId),policy=q.capacityPolicies.find(a=>a.assetId===assetId);
 if(!asset||!policy||!int(operatingBudgetOre)||operatingBudgetOre>publicWorkHeadroom(s)||!int(capitalBudgetOre))throw Error('Invalid municipal forecast allocation');
 const serviceReview=publicServiceState(s),review=municipalAssetReview(s,serviceReview),a=review.assets.find(x=>x.assetId===assetId),row=serviceReview.rows.find(x=>x.serviceId===a.serviceId);
 const service=p.services.find(x=>x.serviceId===a.serviceId);
 const wage=svc=>{const job=s.career.catalog.jobs.find(j=>j.id===svc.jobId);return Math.floor(job.wageOrePerHour*s.calendar.catalog[job.eventId].durationMinutes/60);};
 const rule=q.maintenanceRules.find(x=>x.assetId===assetId),repairService=rule&&p.services.find(x=>x.serviceId===rule.serviceId);
 // A hypothetical repair uses the full authored max-sized order, with no
 // assumption that existing scheduled repairs have already been delivered.
 const pending=municipalProductionState(s,serviceReview,review,publicWorkHeadroom(s)).find(x=>x.assetId===assetId).pendingMaintenance;
 const maintenance=rule&&!pending?{thresholdBps:a.status==='replacement-review'?asset.replacementThresholdBps:asset.maintenanceThresholdBps,restoreBps:Math.min(10000,rule.maxUnits*rule.restorePerUnitBps),costOre:Math.ceil(rule.maxUnits/repairService.unitsPerBlock)*wage(repairService)}:null;
 // Critical assets are reserved for the existing replacement process, not
 // automatically repaired by this projection.
 if(maintenance)maintenance.minimumConditionBps=asset.replacementThresholdBps+1;
 const treasury=publicTreasury(s),replacementRule=municipalReplacementRules(s).find(x=>x.assetId===assetId);
 const maxCapital=Math.max(0,Math.min(treasury.capital?.remainingCapitalBudgetOre??0,treasury.availableOre-p.minimumTreasuryOre-(treasury.budget?.protectedAssistanceOre??0)-operatingBudgetOre));
 if(capitalBudgetOre>maxCapital)throw Error('Forecast exceeds shared treasury or capital headroom');
 const replacement=replacementRule&&!pending&&!s.municipalCapitalTransactions.some(x=>x.slotId===assetId)&&commissioningDays!==undefined?{thresholdBps:asset.replacementThresholdBps,costOre:asset.replacementEstimateOre,commissioningDays}:null;
 const input={initialBacklogUnits:row.backlogUnits,openingConditionBps:a.conditionBps,baseUnits:service.unitsPerBlock,dailyWearBps:asset.dailyWearBps,wearPerServiceUnitBps:asset.wearPerServiceUnitBps,workBlocksPerDay,workBlockWageOre:wage(service),operatingBudgetOre,dailyDemandUnits,policy,maintenance,replacement,capitalBudgetOre};
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,assetId,serviceId:service.serviceId,assumptions:{dailyDemandUnits,workBlocksPerDay,operatingBudgetOre,capitalBudgetOre,commissioningDays:commissioningDays??null},horizons:[7,30,365].map(days=>forecastMunicipalProduction({...input,days})),scope:'Independent hypothetical fixed-budget horizons; no tax revenue forecast, existing pending work credit, actual scheduling, shared repair resource allocation or physical commissioning. No ledger writes.'};
}
function planMunicipalMaintenance(s){
 const p=s.publicFinance?.publicEmployment,q=p?.infrastructure;if(!q)return;
 const serviceReview=publicServiceState(s),review=municipalAssetReview(s,serviceReview);
 const rows=serviceReview.rows,now=s.calendar.minute,orders=s.municipalMaintenanceOrders;
 const blockCost=row=>{const job=s.career.catalog.jobs.find(j=>j.id===row.jobId);return Math.floor(job.wageOrePerHour*s.calendar.catalog[job.eventId].durationMinutes/60);};
 // Protect already booked payroll through the established treasury, and
 // conservatively allow for unbooked demand before proposing new repair units.
 let remaining=publicWorkHeadroom(s);
 for(const row of rows){
  const service=p.services.find(x=>x.serviceId===row.serviceId);
  const outstanding=Math.max(0,row.backlogUnits-row.pendingBlocks*service.unitsPerBlock);
  const cost=Math.ceil(outstanding/service.unitsPerBlock)*blockCost(row);
  if(!int(cost))throw Error('Unsafe maintenance funding estimate');
  remaining=Math.max(0,remaining-cost);
 }
 // Economic repair preference only breaks priority among eligible existing
 // rules; legacy conditions, maintenance budgets and safeguards still apply.
 const preferred=new Set(municipalProductionState(s,serviceReview,review,publicWorkHeadroom(s)).filter(r=>r.recommendation==='repair-first').map(r=>r.assetId));
 const candidates=q.maintenanceRules.map(r=>({r,a:review.assets.find(a=>a.assetId===r.assetId)})).sort((x,y)=>Number(preferred.has(y.a.assetId))-Number(preferred.has(x.a.assetId))||x.a.conditionBps-y.a.conditionBps||cmp(x.a.assetId,y.a.assetId));
 for(const {r,a} of candidates){
  if(a.status!=='maintenance-needed'||orders.length>=10000||review.orders.some(o=>o.assetId===a.assetId&&o.status==='pending'))continue;
  const declared=q.assets.find(x=>x.assetId===a.assetId);
  if(declared.maintenanceRequests.length+orders.filter(o=>o.assetId===a.assetId).length>=1000)continue;
  if(declared.maintenanceRequests.some(m=>p.serviceRequests.some(x=>x.serviceId===m.serviceId&&x.id===m.requestId)&&(rows.find(x=>x.serviceId===m.serviceId)?.requests.find(x=>x.requestId===m.requestId)?.remainingUnits??1)>0))continue;
  const row=rows.find(x=>x.serviceId===r.serviceId),service=p.services.find(x=>x.serviceId===r.serviceId),cost=blockCost(row);
  if(!int(cost)||!cost)throw Error('Invalid maintenance wage cost');
  const needed=Math.min(r.maxUnits,Math.ceil((r.targetConditionBps-a.conditionBps)/r.restorePerUnitBps));
  const affordableBlocks=Math.min(Math.ceil(needed/service.unitsPerBlock),Math.floor(remaining/cost));
  const units=Math.min(needed,affordableBlocks*service.unitsPerBlock);
  if(units<=0)continue;
  remaining-=Math.ceil(units/service.unitsPerBlock)*cost;
  orders.push({synthetic:true,accepted:true,id:JSON.stringify(['9d82-maintenance',a.assetId,now]),assetId:a.assetId,serviceId:r.serviceId,actorId:r.requesterId,requestedMinute:now,units,restorePerUnitBps:r.restorePerUnitBps});
 }
}

function validatePublicServices(s,jobs){
 const p=s.publicFinance?.publicEmployment;
 if(p?.services===undefined&&p?.serviceRequests===undefined&&p?.serviceNeedRules===undefined)return;
 const services=p.services,requests=p.serviceRequests,w=s.calendar;
 const str=x=>typeof x==='string'&&x.length>0;
 if(!Array.isArray(services)||!services.length||services.length>40||new Set(services.map(x=>x?.serviceId)).size!==services.length||new Set(services.map(x=>x?.jobId)).size!==services.length||services.some(x=>x?.synthetic!==true||x.accepted!==true||!str(x.serviceId)||!jobs.some(j=>j.id===x.jobId)||!['health','sanitation','infrastructure','library','culture','administration'].includes(x.sector)||!int(x.unitsPerBlock)||x.unitsPerBlock<1||x.unitsPerBlock>1000||x.demandStaffing!==undefined&&typeof x.demandStaffing!=='boolean'))throw Error('Invalid public service capacity');
 if(!Array.isArray(requests)||requests.length>10000||new Set(requests.map(x=>x?.id)).size!==requests.length||requests.some(x=>x?.synthetic!==true||x.accepted!==true||!str(x.id)||!services.some(r=>r.serviceId===x.serviceId)||!Object.hasOwn(w.agents,x.actorId)||!int(x.requestedMinute)||!int(x.units)||x.units<1||x.units>1000))throw Error('Invalid public service request');
 if(requests.some(r=>r.id.startsWith(maintenanceRequestPrefix)))throw Error('Reserved municipal request ID');
 const rules=p.serviceNeedRules;if(rules===undefined)return;
 const claimed=new Set();
 if(!Array.isArray(rules)||rules.length>200||new Set(rules.map(r=>r?.ruleId)).size!==rules.length||requests.some(r=>r.id.startsWith('["9d81-service",')))throw Error('Invalid dynamic service rules');
 for(const r of rules){
  const service=services.find(x=>x.serviceId===r?.serviceId);
  if(r?.synthetic!==true||r.accepted!==true||!str(r.ruleId)||!service||!Array.isArray(r.actorIds)||!r.actorIds.length||r.actorIds.length>40||new Set(r.actorIds).size!==r.actorIds.length||!r.actorIds.includes(r.requesterId)||!Object.hasOwn(w.agents,r.requesterId)||!['meal','grocery','study'].includes(r.triggerKind)||!int(r.minimumEvents)||r.minimumEvents<1||r.minimumEvents>100||!int(r.units)||r.units<1||r.units>1000)throw Error('Invalid dynamic service rule');
  if((service.sector==='sanitation'&&!['meal','grocery'].includes(r.triggerKind))||(service.sector==='library'&&r.triggerKind!=='study')||!['sanitation','library'].includes(service.sector))throw Error('Unsupported dynamic service trigger');
  for(const id of r.actorIds){
   const key=JSON.stringify([r.serviceId,id]);
   if(!Object.hasOwn(w.agents,id)||w.agents[id].homeId!==w.agents[r.requesterId].homeId||claimed.has(key))throw Error('Overlapping or mismatched service household');
   claimed.add(key);
  }
 }
}
function validatePublicEmployment(s,initial=false){
 const p=s.publicFinance?.publicEmployment,w=s.calendar,jobs=s.career.catalog.jobs,rows=jobs.filter(j=>p?.jobIds.includes(j.id));
 if(p&&(rows.length!==p.jobIds.length||jobs.some(j=>w.catalog[j.eventId].businessEmployment!==undefined)||new Set(rows.map(j=>j.eventId)).size!==rows.length||rows.some(j=>{const e=w.catalog[j.eventId];return e.publicEmployment?.synthetic!==true||e.publicEmployment.accepted!==true||j.endMinute-j.startMinute!==e.durationMinutes||jobs.filter(k=>k.eventId===j.eventId).length!==1;})))throw Error('Invalid funded public employment roles');
 if(Object.values(w.catalog).some(e=>e.publicEmployment!==undefined&&!rows.some(j=>j.eventId===e.id)))throw Error('Unassigned public work event');
 validatePublicServices(s,rows);
 validateMunicipalInfrastructure(s,initial);
 const contract=p?{policy:structuredClone(p),jobs:structuredClone(rows),marketChanges:structuredClone((s.career.catalog.marketChanges??[]).filter(x=>p.jobIds.includes(x.jobId)))}:null;
 if(initial&&contract)w.publicEmploymentContract=contract;
 if(JSON.stringify(w.publicEmploymentContract??null)!==JSON.stringify(contract))throw Error('Changed public employment contract');
 for(const [id,a] of Object.entries(s.profiles))if(rows.some(j=>j.eventId===a.economyPolicy?.work?.eventId)&&!rows.some(j=>j.id===s.career.actors[id]?.jobId&&j.eventId===a.economyPolicy.work.eventId))throw Error('Unassigned public worker');
 return rows;
}
function publicPayroll(s){
 const p=s.publicFinance?.publicEmployment;if(!p)return null;
 const jobs=validatePublicEmployment(s),w=s.calendar,rows=[],refs=new Set();
 const add=(a,b)=>{if(!int(a+b))throw Error('Unsafe public payroll');return a+b;};
 for(const [id,a] of Object.entries(s.economy.accounts)){
  const byPayday=new Map();
  for(const r of a.reservations){
   const j=jobs.find(j=>j.eventId===r.eventId);if(!j)continue;
   const ref=JSON.parse(r.bookingId),b=w.bookings.find(b=>b.id===r.bookingId&&b.eventId===j.eventId&&b.members.length===1&&b.members[0]===id),l=b&&w.legs.find(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event');
   const wage=Math.floor(j.wageOrePerHour*w.catalog[j.eventId].durationMinutes/60);
   if(!l||refs.has(r.bookingId)||ref[0]!=='work8g'||ref[1]!==id||!int(ref[2])||ref[2]>l.start||r.minutes!==l.end-l.start||r.minutes!==w.catalog[j.eventId].durationMinutes||r.wageOre!==wage||!wage||!s.career.hires.some(h=>h.actorId===id&&h.jobId===j.id&&h.day*1440<=ref[2]))throw Error('Invalid public wage evidence');
   refs.add(r.bookingId);
   if(l.status==='cancelled'){if(r.credited)throw Error('Cancelled public work credited');continue;}
   const earned=l.status==='completed',payday=Math.ceil(l.end/10080)*10080,paid=earned&&payday<=w.minute;
   if(earned!==r.credited||earned&&a.entries.filter(e=>e.kind==='wage-earned'&&e.ref===r.bookingId&&e.amountOre===wage&&e.minute===l.end).length!==1)throw Error('Unmatched public work credit');
   if(paid)byPayday.set(payday,add(byPayday.get(payday)??0,wage));
   rows.push({actorId:id,jobId:j.id,bookingId:r.bookingId,wageOre:wage,earned,paid,payday});
  }
  for(const [minute,amount] of byPayday)if(a.entries.filter(e=>e.kind==='payroll'&&e.minute===minute).reduce((n,e)=>add(n,e.amountOre),0)<amount)throw Error('Unmatched public payday');
 }
 const sum=filter=>rows.filter(filter).reduce((n,r)=>add(n,r.wageOre),0);
 const committedOre=sum(()=>true),paidOre=sum(r=>r.paid),earnedOre=sum(r=>r.earned);
 if(committedOre>p.budgetOre)throw Error('Exceeded public payroll budget');
 return {budgetOre:p.budgetOre,committedOre,earnedOre,paidOre,reservedOre:committedOre-paidOre,remainingOre:p.budgetOre-committedOre,completedBlocks:rows.filter(r=>r.earned).length,rows};
}
function publicWorkHeadroom(s){
 const p=s.publicFinance?.publicEmployment;if(!p)return 0;
 const t=publicTreasury(s),payroll=t.publicPayroll;
 return Math.max(0,Math.min(payroll.remainingOre,t.availableOre-p.minimumTreasuryOre-(t.budget?.protectedAssistanceOre??0)));
}
export function publicEmploymentReview(s){
 validate(s);const t=publicTreasury(s);if(!t?.publicPayroll)return null;
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,...t.publicPayroll,availableForNewWorkOre:publicWorkHeadroom(s),scope:'Authored municipal career roles, ordinary work reservations and gross weekly payroll. Treasury commitments protect earned and scheduled wages. No job guarantee or separate employer wallet.'};
}
function dynamicServiceRequests(s){
 const p=s.publicFinance?.publicEmployment,w=s.calendar,rules=p?.serviceNeedRules??[];
 if(!rules.length)return [];
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),byActor=new Map(),counts=new Map();
 for(const r of rules)for(const id of r.actorIds){if(!byActor.has(id))byActor.set(id,[]);byActor.get(id).push(r);}
 for(const l of w.legs){
  if(l.type!=='event'||l.status!=='completed'||!byActor.has(l.actorId)||!int(l.end)||l.end>w.minute)continue;
  const b=bookings.get(l.bookingId),e=w.catalog[b?.eventId];if(!e||!b.members.includes(l.actorId)||e.placeId!==w.agents[l.actorId].homeId)continue;
  const day=Math.floor(l.end/1440),requestedMinute=(day+1)*1440;
  if(!int(requestedMinute)||requestedMinute>w.minute)continue;
  for(const r of byActor.get(l.actorId)){
   if(e.kind!==r.triggerKind)continue;
   const id=JSON.stringify(['9d81-service',r.ruleId,day]);
   const c=counts.get(id)??{id,rule:r,requestedMinute,evidence:new Set()};
   c.evidence.add(l.id??JSON.stringify([l.bookingId,l.actorId,l.start,l.end]));counts.set(id,c);
  }
 }
 return [...counts.values()].filter(c=>c.evidence.size>=c.rule.minimumEvents).map(c=>({synthetic:true,accepted:true,id:c.id,actorId:c.rule.requesterId,serviceId:c.rule.serviceId,requestedMinute:c.requestedMinute,units:c.rule.units,ruleId:c.rule.ruleId,evidenceCount:c.evidence.size})).sort((a,b)=>a.requestedMinute-b.requestedMinute||cmp(a.id,b.id));
}
function publicServiceState(s){
 const p=s.publicFinance?.publicEmployment;
 if(!p?.services)return null;
 const payroll=publicPayroll(s),w=s.calendar,legs=new Map(w.legs.filter(l=>l.type==='event').map(l=>[l.bookingId,l]));
 const safe=(a,b)=>{if(!int(a+b))throw Error('Unsafe public service totals');return a+b;};
 const generated=dynamicServiceRequests(s),allRequests=[...p.serviceRequests,...generated,...(s.municipalMaintenanceOrders??[])];
 const q=p.infrastructure,policies=new Map((q?.capacityPolicies??[]).map(policy=>[q.assets.find(a=>a.assetId===policy.assetId).serviceId,policy]));
 const byService=new Map();
 const buildRow=service=>{
  const requests=allRequests.filter(r=>r.serviceId===service.serviceId&&r.requestedMinute<=w.minute).sort((a,b)=>a.requestedMinute-b.requestedMinute||cmp(a.id,b.id)).map(r=>({requestId:r.id,actorId:r.actorId,requestedMinute:r.requestedMinute,requestedUnits:r.units,servedUnits:0,remainingUnits:r.units,completedMinute:null,...(r.ruleId?{ruleId:r.ruleId,evidenceCount:r.evidenceCount}:{})}));
  const blocks=payroll.rows.filter(r=>r.jobId===service.jobId).map(r=>({...r,end:legs.get(r.bookingId).end})).sort((a,b)=>a.end-b.end||cmp(a.bookingId,b.bookingId));
  const deliveries=[];let capacityUnits=0,unusedUnits=0;
  const allocate=(b,capacity)=>{
   let remaining=capacity;capacityUnits=safe(capacityUnits,remaining);
   for(const r of requests){
    if(!remaining)break;if(r.requestedMinute>=b.end||!r.remainingUnits)continue;
    const units=Math.min(remaining,r.remainingUnits);remaining-=units;r.remainingUnits-=units;r.servedUnits=safe(r.servedUnits,units);
    if(!r.remainingUnits)r.completedMinute=b.end;
    deliveries.push({requestId:r.requestId,bookingId:b.bookingId,minute:b.end,units});
   }
   unusedUnits=safe(unusedUnits,remaining);
   return capacity-remaining;
  };
  const policy=policies.get(service.serviceId),completed=blocks.filter(r=>r.earned);
  let capacityDetails={};
  if(!policy){for(const b of completed)allocate(b,service.unitsPerBlock);}
  else{
   const asset=q.assets.find(a=>a.assetId===policy.assetId);
   // The policy affects only blocks at or after commissioning. Same-minute
   // work precedes repairs, matching the infrastructure ledger's convention.
   const events=[],byBooking=new Map();
   for(const b of completed){
    if(b.end<asset.commissionedMinute){allocate(b,service.unitsPerBlock);continue;}
    byBooking.set(b.bookingId,b);
    events.push({id:b.bookingId,minute:b.end,kind:'work',units:service.unitsPerBlock});
   }
   const maintenance=[...asset.maintenanceRequests,...(s.municipalMaintenanceOrders??[]).filter(o=>o.assetId===asset.assetId).map(o=>({serviceId:o.serviceId,requestId:o.id,restorePerUnitBps:o.restorePerUnitBps}))];
   for(const m of maintenance){
    const row=byService.get(m.serviceId);
    if(!row)throw Error('Missing independent repair service');
    for(const d of row.deliveries)if(d.requestId===m.requestId&&d.minute>=asset.commissionedMinute)events.push({id:JSON.stringify(['repair',m.serviceId,d.requestId,d.bookingId]),minute:d.minute,kind:'repair',units:d.units,restorePerUnitBps:m.restorePerUnitBps});
   }
   events.sort((a,b)=>a.minute-b.minute||cmp(a.kind==='work'?'0':'1',b.kind==='work'?'0':'1')||cmp(a.id,b.id));
   const replay=replayMunicipalCapacity(asset,policy,events,w.minute,(e,capacity)=>allocate(byBooking.get(e.id),capacity));
   const current=municipalBlockCapacity(service.unitsPerBlock,replay.conditionBps,policy);
   capacityDetails={assetId:asset.assetId,assetConditionBps:replay.conditionBps,currentBlockCapacityUnits:current.capacityUnits,capacityOutage:current.outage,capacityHistory:replay.rows};
  }
  const sum=(items,k)=>items.reduce((n,r)=>safe(n,r[k]),0);
  const requestedUnits=sum(requests,'requestedUnits'),servedUnits=sum(requests,'servedUnits'),backlogUnits=sum(requests,'remainingUnits');
  if(requestedUnits!==servedUnits+backlogUnits||capacityUnits!==servedUnits+unusedUnits)throw Error('Unbalanced public service capacity');
  return {serviceId:service.serviceId,jobId:service.jobId,sector:service.sector,capacityUnits,servedUnits,unusedUnits,requestedUnits,backlogUnits,completedRequests:requests.filter(r=>r.completedMinute!==null).length,waitingRequests:requests.filter(r=>r.remainingUnits>0).length,pendingBlocks:blocks.filter(r=>!r.earned).length,oldestWaitingMinutes:requests.filter(r=>r.remainingUnits>0).reduce((n,r)=>Math.max(n,w.minute-r.requestedMinute),0),completedBlocks:blocks.filter(r=>r.earned).length,earnedWageOre:sum(blocks.filter(r=>r.earned),'wageOre'),paidWageOre:sum(blocks.filter(r=>r.paid),'wageOre'),requests,deliveries,...capacityDetails};
 };
 for(const service of p.services)if(!policies.has(service.serviceId))byService.set(service.serviceId,buildRow(service));
 for(const service of p.services)if(policies.has(service.serviceId))byService.set(service.serviceId,buildRow(service));
 const rows=p.services.map(service=>byService.get(service.serviceId));
 return {synthetic:true,authority:'read-only',minute:w.minute,rows,...(p.serviceNeedRules?{generatedRequests:generated}:{}),scope:'Authored and rule-derived service requests and completed public work capacity, allocated FIFO at block end. Unused capacity expires. Units are service-specific and not clinical outcomes, actual appointments or comparable cross-sector output.'};
}
export function publicServiceReview(s){validate(s);return publicServiceState(s);}
function publicServiceStaffing(s,j){
 const service=s.publicFinance?.publicEmployment?.services?.find(r=>r.jobId===j.id&&r.demandStaffing===true);
 if(!service)return null;
 const r=publicServiceState(s).rows.find(r=>r.serviceId===service.serviceId),day=Math.floor(s.calendar.minute/1440),positions=jobCapacity(s.career,j,day),employed=Object.values(s.career.actors).filter(a=>a.jobId===j.id).length;
 const blockCapacity=r.currentBlockCapacityUnits??service.unitsPerBlock;
 // Pending blocks use current capacity as an estimate, not guaranteed output.
 const remainingUnits=Math.max(0,r.backlogUnits-r.pendingBlocks*blockCapacity),neededBlocks=blockCapacity?Math.ceil(remainingUnits/blockCapacity):0,desiredPositions=Math.min(positions,neededBlocks),vacancies=Math.max(0,desiredPositions-employed);
 return {serviceId:service.serviceId,jobId:j.id,backlogUnits:r.backlogUnits,pendingBlocks:r.pendingBlocks,remainingUnits,neededBlocks,positions,employed,desiredPositions,newWorkerLimit:vacancies,...(r.currentBlockCapacityUnits!==undefined?{currentBlockCapacityUnits:blockCapacity,capacityOutage:r.capacityOutage,blockedByCapacity:blockCapacity===0&&remainingUnits>0}:{})};
}
export function publicServiceStaffingReview(s){
 validate(s);const services=publicServiceState(s);if(!services)return null;
 const rows=s.career.catalog.jobs.map(j=>({job:j,demand:publicServiceStaffing(s,j)})).filter(x=>x.demand).map(({job,demand})=>({...demand,fundedNewWorkers:fundedVacancies(s,job,Math.max(0,demand.positions-demand.employed),false)}));
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,rows,scope:'Observed queue limits new hires and new work reservations; no dismissal, no forecast, no guaranteed immediate service. Shared treasury limits each booking.'};
}
// 9D-83C5: authorized one-time purchases for existing physical asset slots.
const municipalPurchaseId=slot=>JSON.stringify(['9d83-replacement-order',slot]);
function municipalReplacementRules(s){
 const p=s.publicFinance?.capital,rs=p?.replacementRules;
 const contract=s.calendar.municipalCapitalContract;
 if(JSON.stringify(contract??null)!==JSON.stringify(rs===undefined?null:p))throw Error('Changed municipal capital contract');
 if(rs===undefined)return [];
 const infrastructure=s.publicFinance?.publicEmployment?.infrastructure;
 if(!infrastructure||!Array.isArray(rs)||!rs.length||rs.length>200||new Set(rs.map(r=>r?.assetId)).size!==rs.length)throw Error('Invalid municipal replacement rules');
 for(const r of rs){
  if(r?.synthetic!==true||r.accepted!==true||!infrastructure.assets.some(a=>a.assetId===r.assetId)||!int(r.priority)||r.priority>100||!int(r.usefulLifeDays)||r.usefulLifeDays<1||r.usefulLifeDays>36500)throw Error('Invalid municipal replacement rule');
 }
 return rs;
}
function publicCapitalState(s){
 const p=s.publicFinance?.capital;
 if(!p){if(s.municipalCapitalTransactions!==undefined||s.calendar.municipalCapitalContract!==undefined)throw Error('Capital transactions without policy');return null;}
 if(p.synthetic!==true||p.accepted!==true||!int(p.budgetOre)||!Array.isArray(s.municipalCapitalTransactions))throw Error('Invalid capital policy');
 const rules=municipalReplacementRules(s);
 for(const x of s.municipalCapitalTransactions){
  const r=rules.find(r=>r.assetId===x?.slotId);
  if(!r&&x?.automaticReplacement!==true)continue;
  const a=s.publicFinance.publicEmployment?.infrastructure?.assets.find(a=>a.assetId===x.slotId);
  if(!r||!a||x.automaticReplacement!==true||x.id!==municipalPurchaseId(r.assetId)||x.assetId!==x.id||x.costOre!==a.replacementEstimateOre||x.usefulLifeDays!==r.usefulLifeDays||!int(x.minute)||x.minute<a.commissionedMinute||x.minute%STEP||(x.replacesAssetId??null)!==null)throw Error('Invalid automatic municipal acquisition');
 }
 return municipalCapitalLedger({openingCashOre:p.budgetOre,capitalBudgetOre:p.budgetOre,minute:s.calendar.minute,transactions:s.municipalCapitalTransactions});
}
function appendMunicipalAcquisition(s,transaction){
 const p=s.publicFinance?.capital;
 if(!p||transaction?.minute!==s.calendar.minute)throw Error('Capital policy and current minute required');
 const t=publicTreasury(s),floor=s.publicFinance.publicEmployment?.minimumTreasuryOre??0;
 if(!int(transaction.costOre)||transaction.costOre>t.availableOre-floor-(t.budget?.protectedAssistanceOre??0))throw Error('Insufficient municipal funds');
 s.municipalCapitalTransactions.push(structuredClone(transaction));
 publicTreasury(s);
}
export function recordMunicipalAcquisition(state,transaction){
 validate(state);
 if(transaction?.automaticReplacement===true||municipalReplacementRules(state).some(r=>r.assetId===transaction?.slotId))throw Error('Automatic municipal slot reserved');
 const s=structuredClone(state);appendMunicipalAcquisition(s,transaction);return s;
}
function municipalInvestmentState(s){
 const rules=municipalReplacementRules(s);if(!rules.length)return null;
 const p=s.publicFinance.publicEmployment,service=publicServiceState(s),review=municipalAssetReview(s,service),t=publicTreasury(s);
 const reservedSlots=new Set(s.municipalCapitalTransactions.map(x=>x.slotId));
 const deferred=[],eligible=[];
 for(const r of rules){
  const a=review.assets.find(a=>a.assetId===r.assetId),declared=p.infrastructure.assets.find(a=>a.assetId===r.assetId);
  if(reservedSlots.has(r.assetId)){deferred.push({assetId:r.assetId,reason:'purchased-awaiting-commissioning'});continue;}
  if(a.status!=='replacement-review')continue;
  if(review.orders.some(o=>o.assetId===r.assetId&&o.status==='pending')||declared.maintenanceRequests.some(m=>p.serviceRequests.some(x=>x.serviceId===m.serviceId&&x.id===m.requestId)&&(service.rows.find(x=>x.serviceId===m.serviceId)?.requests.find(x=>x.requestId===m.requestId)?.remainingUnits??1)>0)){deferred.push({assetId:r.assetId,reason:'pending-maintenance'});continue;}
  eligible.push(r);
 }
 // Protect outstanding ordinary service work, up to the remaining payroll appropriation.
 let backlogOre=0;
 for(const row of service.rows){
  const capacity=p.services.find(x=>x.serviceId===row.serviceId),job=s.career.catalog.jobs.find(j=>j.id===row.jobId);
  const work=Math.ceil(Math.max(0,row.backlogUnits-row.pendingBlocks*capacity.unitsPerBlock)/capacity.unitsPerBlock)*Math.floor(job.wageOrePerHour*s.calendar.catalog[job.eventId].durationMinutes/60);
  if(!int(work)||!int(backlogOre+work))throw Error('Unsafe municipal backlog cost');
  backlogOre+=work;
 }
 const protectedOre=p.minimumTreasuryOre+(t.budget?.protectedAssistanceOre??0)+Math.min(backlogOre,t.publicPayroll.remainingOre);
 const plan=municipalInvestmentPlan(review,eligible,{availableOre:t.availableOre,protectedOre,capitalBudgetOre:t.capital.remainingCapitalBudgetOre});
 return {...plan,protectedOre,deferred:[...deferred,...plan.deferred],scope:'Authorized synthetic capital purchase; physical commissioning and capacity changes are separate.'};
}
export function publicMunicipalInvestmentReview(s){validate(s);return municipalInvestmentState(s);}
function planMunicipalCapital(s){
 const plan=municipalInvestmentState(s);if(!plan)return;
 for(const r of plan.proposals){
  const id=municipalPurchaseId(r.assetId);
  appendMunicipalAcquisition(s,{synthetic:true,accepted:true,automaticReplacement:true,id,assetId:id,slotId:r.assetId,minute:s.calendar.minute,costOre:r.costOre,usefulLifeDays:r.usefulLifeDays,replacesAssetId:null});
 }
}
function publicTreasury(s){
 if(!s.publicFinance)return null;
 fiscalPolicy(s.publicFinance);
 if(s.calendar.archive)throw Error('Restore public finance history');
 const {taxOre,assistanceOre}=publicHouseholdFlows(s),openingCashOre=s.publicFinance.openingCashOre;
 const stabilization=s.publicFinance.stabilization?stabilizationPaid(s):null,payroll=publicPayroll(s);
 let educationPaidOre=0,educationReservedOre=0;
 const w=s.calendar,policies=w.educationFundingPolicies??[];
 for(const businessId of new Set(policies.filter(p=>p.publicGrant).map(p=>p.businessId))){
  const charges=educationSessionCharges(w,businessId);
  for(const p of policies.filter(p=>p.businessId===businessId&&p.publicGrant)){
   const g=grantBalance(p,charges.filter(r=>r.courseId===p.courseId));
   educationPaidOre+=g.paidOre;educationReservedOre+=g.reservedOre;
  }
 }
 const contracts=s.businessContracts??[];validateBusinessTax(s,contracts);
 const businessTaxRows=(s.publicFinance.businessTax?.businessIds??[]).map(businessId=>{const h=contracts.find(h=>h.businessId===businessId),cash=businessState(w,h,s.businessStartedMinute);return {businessId,paidOre:cash.businessTaxPaidOre??0,targetOre:cash.businessTaxTargetOre??0};});
 const businessTaxOre=businessTaxRows.reduce((n,r)=>n+r.paidOre,0),totalTaxOre=taxOre+businessTaxOre;
 const capital=publicCapitalState(s),capitalPaidOre=capital?.spentOre??0;
 const balanceOre=openingCashOre+totalTaxOre-assistanceOre-educationPaidOre-(payroll?.paidOre??0)-capitalPaidOre,availableOre=balanceOre-educationReservedOre-(payroll?.reservedOre??0);
 if(![openingCashOre+totalTaxOre,businessTaxOre,totalTaxOre,educationPaidOre,educationReservedOre,balanceOre,availableOre].every(int))throw Error('Unfunded public treasury');
 const limits=s.publicFinance.spendingLimits;
 let budget;
 if(limits){
  const educationRemainingOre=limits.educationOre-educationPaidOre-educationReservedOre,assistanceRemainingOre=limits.assistanceOre-assistanceOre;
  if(!int(educationRemainingOre)||!int(assistanceRemainingOre))throw Error('Exceeded public spending limits');
  const protectedAssistanceOre=Math.min(assistanceRemainingOre,Math.max(0,limits.protectedAssistanceOre-assistanceOre));
  budget={educationRemainingOre,assistanceRemainingOre,protectedAssistanceOre,educationAvailableOre:Math.min(educationRemainingOre,Math.max(0,availableOre-protectedAssistanceOre)),assistanceAvailableOre:Math.min(assistanceRemainingOre,availableOre)};
 }
 return {synthetic:true,openingCashOre,taxOre,...(s.publicFinance.businessTax?{businessTaxOre,totalTaxOre,businessTaxRows}:{}),assistanceOre,...(payroll?{publicPayroll:payroll}:{}),...(stabilization?{stabilization}:{}),educationPaidOre,educationReservedOre,balanceOre,availableOre,...(capital?{capital,capitalPaidOre}:{}),...(budget?{budget}:{}),scope:'Synthetic weekly wage tax (flat or marginal), means-tested assistance and completed education grants; optional weekly business profit-based payments; no other taxes, debt or automatic appropriations'};
}
function publicEducationAvailable(s){const r=publicTreasury(s);return r?.budget?.educationAvailableOre??r?.availableOre??Number.MAX_SAFE_INTEGER;}
function publicAssistanceAvailable(s){const r=publicTreasury(s);return r?.budget?.assistanceAvailableOre??r?.availableOre??Number.MAX_SAFE_INTEGER;}
export function publicFinanceReview(s){validate(s);return publicTreasury(s);}
// 9D-83C12: compare conditional revenue and spending with current public cash
// and remaining authorizations. No new tax rate, levy, payment or appropriation.
export function publicMunicipalBudgetForecast(s,assumptions){
 validate(s);
 const p=s.publicFinance;if(!p)return null;
 if(assumptions?.synthetic!==true||assumptions.accepted!==true)throw Error('Explicit synthetic budget assumptions required');
 const t=publicTreasury(s),limits=assumptions.limits;
 if(!limits||!['assistance','education','payroll','capital'].every(k=>int(limits[k])))throw Error('Explicit forecast spending ceilings required');
 const ceilings={assistance:t.budget?.assistanceRemainingOre??Number.MAX_SAFE_INTEGER,education:t.budget?.educationRemainingOre??Number.MAX_SAFE_INTEGER,payroll:t.publicPayroll?.remainingOre??0,capital:t.capital?.remainingCapitalBudgetOre??0};
 if(Object.keys(ceilings).some(k=>limits[k]>ceilings[k]))throw Error('Forecast exceeds current spending authorization');
 if((!p.businessTax&&assumptions.weeklyBusinessTaxOre!==0)||(!p.wageTaxBps&&!p.weeklyTaxBrackets?.some(b=>b.rateBps>0)&&assumptions.weeklyWageTaxOre!==0))throw Error('Forecast revenue lacks tax policy');
 const input={startMinute:s.calendar.minute,openingAvailableOre:t.availableOre,minimumReserveOre:p.publicEmployment?.minimumTreasuryOre??0,protectedAssistanceOre:t.budget?.protectedAssistanceOre??0,weeklyWageTaxOre:assumptions.weeklyWageTaxOre,weeklyBusinessTaxOre:assumptions.weeklyBusinessTaxOre,dailyAssistanceOre:assumptions.dailyAssistanceOre,weeklyEducationOre:assumptions.weeklyEducationOre,weeklyPayrollOre:assumptions.weeklyPayrollOre,weeklyMaintenanceOre:assumptions.weeklyMaintenanceOre,investments:assumptions.investments??[],limits:Object.fromEntries(Object.keys(ceilings).map(k=>[k,limits[k]]))};
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,observed:{cashOre:t.balanceOre,availableOre:t.availableOre,wageTaxOre:t.taxOre,businessTaxOre:t.businessTaxOre??0,assistanceOre:t.assistanceOre,educationPaidOre:t.educationPaidOre,payrollPaidOre:t.publicPayroll?.paidOre??0,capitalPaidOre:t.capitalPaidOre??0},assumptions:structuredClone(input),horizons:[7,30,365].map(days=>forecastMunicipalBudget({...input,days})),scope:'Conditional incremental cash-flow scenarios with explicit weekly receipts, no invented tax assessments. Opening available cash excludes existing reservations. Forecast spending uses remaining authorizations; unfunded requests are reported, not debt or actual arrears. No actual ledger changes or guaranteed service production.'};
}
// 9D-83C13: baseline uses the existing policy; alternatives are not enacted.
export function publicMunicipalPolicyComparison(s,assumptions){
 validate(s);
 const p=s.publicFinance;if(!p)return null;
 if(assumptions?.synthetic!==true||assumptions.accepted!==true||!Array.isArray(assumptions.alternatives)||!Array.isArray(assumptions.weeklyHouseholds)||!Array.isArray(assumptions.weeklyBusinesses))throw Error('Explicit synthetic policy comparison required');
 const t=publicTreasury(s),limits=assumptions.baselineLimits;
 const ceilings={assistance:t.budget?.assistanceRemainingOre??Number.MAX_SAFE_INTEGER,education:t.budget?.educationRemainingOre??Number.MAX_SAFE_INTEGER,payroll:t.publicPayroll?.remainingOre??0,capital:t.capital?.remainingCapitalBudgetOre??0};
 if(!limits||Object.keys(ceilings).some(k=>!int(limits[k])||limits[k]>ceilings[k]))throw Error('Baseline exceeds current spending authorization');
 const businesses=new Set((s.businessContracts??[]).filter(h=>h.operations).map(h=>h.businessId));
 if(assumptions.weeklyHouseholds.some(h=>!own(s.profiles,h?.id))||assumptions.weeklyBusinesses.some(h=>!businesses.has(h?.id)))throw Error('Unknown scenario tax base');
 const baseline={id:'current-policy',wageTaxBps:p.wageTaxBps,...(p.weeklyTaxBrackets?{weeklyTaxBrackets:p.weeklyTaxBrackets}:{}),businessTaxBps:p.businessTax?.rateBps??0,taxableBusinessIds:p.businessTax?.businessIds??[],limits};
 const comparison=compareMunicipalBudgetPolicies({...assumptions,startMinute:s.calendar.minute,openingAvailableOre:t.availableOre,minimumReserveOre:p.publicEmployment?.minimumTreasuryOre??0,protectedAssistanceOre:t.budget?.protectedAssistanceOre??0,policies:[baseline,...assumptions.alternatives]});
 return {...comparison,minute:s.calendar.minute,observed:{availableOre:t.availableOre,balanceOre:t.balanceOre,protectedAssistanceOre:t.budget?.protectedAssistanceOre??0}};
}
export function societyAccountsReview(state){
 validate(state);const s=structuredClone(state);initializeBusinesses(s);
 const w=s.calendar;if(w.archive)throw Error('Restore society account history');
 const total=(rows,key,signed=false)=>{let n=0;for(const r of rows){const v=r[key]??0;if(!Number.isSafeInteger(v)||!signed&&v<0||!Number.isSafeInteger(n+v))throw Error('Unsafe society account total');n+=v;}return n;};
 const households=[],work={population:Object.keys(w.agents).length,householdAccounts:0,employed:0,careerParticipants:0,careerEmployed:0,careerWithoutJob:0,otherWithoutRecordedWork:0,freightEmployed:0};
 for(const [id,p] of Object.entries(s.profiles)){
  const a=s.career.actors[id],employed=!!(a?.jobId||p.economyPolicy?.work||p.freightEmployment);
  if(employed)work.employed++;
  if(p.freightEmployment)work.freightEmployed++;
  if(a){work.careerParticipants++;if(employed)work.careerEmployed++;else work.careerWithoutJob++;}
  else if(!employed)work.otherWithoutRecordedWork++;
  const r=reconcileEconomy(s,id);if(!r)continue;
  if(!r.ok)throw Error('Unreconciled household '+id);
  const wageTaxOre=r.wageTaxPaidOre??0,disposableRecordedIncomeOre=r.paidWagesOre-wageTaxOre+r.aidOre+(r.dividendsReceivedOre??0);
  if(!int(disposableRecordedIncomeOre))throw Error('Unsafe household recorded income');
  households.push({id,balanceOre:r.balanceOre,earnedOre:r.earnedOre,paidWagesOre:r.paidWagesOre,wageTaxOre,unpaidOre:r.unpaidOre,aidOre:r.aidOre,dividendsOre:r.dividendsReceivedOre??0,disposableRecordedIncomeOre,spentOre:r.spentOre,arrearsOre:r.arrearsOre});
 }
 work.householdAccounts=households.length;
 work.careerWithoutJobBps=work.careerParticipants?Math.floor(work.careerWithoutJob*10000/work.careerParticipants):null;
 const distribution=key=>{
  const values=households.map(r=>r[key]).sort((a,b)=>a-b),n=values.length,sum=total(households,key);
  if(!n)return {count:0,totalOre:0,medianOre:null,meanOre:null,giniBps:null};
  const medianOre=n%2?values[(n-1)/2]:Number((BigInt(values[n/2-1])+BigInt(values[n/2]))/2n);
  const weighted=values.reduce((x,v,i)=>x+BigInt(2*i-n+1)*BigInt(v),0n);
  return {count:n,totalOre:sum,medianOre,meanOre:Math.floor(sum/n),giniBps:sum?Number(weighted*10000n/(BigInt(n)*BigInt(sum))):null};
 };
 const contracts=s.businessContracts??[],businesses=[],products=[];
 for(const h of contracts){
  const r=businessState(w,h,s.businessStartedMinute);
  businesses.push({businessId:h.businessId,balanceOre:r.balanceOre,availableOre:r.availableOre,receiptsOre:r.receiptsOre,freightReceivedOre:r.freight?.receivedOre??0,freightPaidOre:r.freight?.paidOre??0,earnedWageOre:r.payroll?.earnedWageOre??0,paidWageOre:r.payroll?.paidWageOre??0,businessTaxOre:r.businessTaxPaidOre??0,educationGrantOre:r.educationGrantOre??0,operatingResultOre:r.operations?.netTradingLessAssessedOre??null,arrearsOre:r.operations?.arrearsOre??0});
  for(const p of r.production??[])products.push({businessId:h.businessId,...p});
 }
 const government=publicTreasury(s);
 const freight=w.freight?pilotFreightReview(s):null;
 const freightEarnedOre=freight?total(freight.wages,'amountOre'):0,freightPaidOre=freight?.paidWageOre??0;
 const householdWages={earnedOre:total(households,'earnedOre'),paidOre:total(households,'paidWagesOre'),unpaidOre:total(households,'unpaidOre'),taxOre:total(households,'wageTaxOre')};
 const businessWages={earnedOre:total(businesses,'earnedWageOre')+freightEarnedOre,paidOre:total(businesses,'paidWageOre')+freightPaidOre};
 const wageTaxMatched=!government||government.taxOre===householdWages.taxOre,businessTaxMatched=!government||total(businesses,'businessTaxOre')===(government.businessTaxOre??0),grantMatched=!government||total(businesses,'educationGrantOre')===government.educationPaidOre,assistanceMatched=!government||total(households,'aidOre')===government.assistanceOre;
 const wageCoverage=householdWages.earnedOre>=businessWages.earnedOre&&householdWages.paidOre>=businessWages.paidOre;
 const checks={wageTaxMatched,businessTaxMatched,grantMatched,assistanceMatched,wageCoverage,grossPayrollMatched:householdWages.earnedOre===householdWages.paidOre+householdWages.unpaidOre,freightTradeMatched:freight?.tradeBalanced??true};
 return {synthetic:true,authority:'read-only',minute:w.minute,employment:work,households:{cash:distribution('balanceOre'),recordedDisposableIncome:distribution('disposableRecordedIncomeOre'),wages:householdWages,assistanceOre:total(households,'aidOre'),spentOre:total(households,'spentOre'),arrearsOre:total(households,'arrearsOre')},businesses:{count:businesses.length,operatingCount:businesses.filter(r=>r.operatingResultOre!==null).length,cashOre:total(businesses,'balanceOre'),grossReceiptsOre:total(businesses,'receiptsOre')+total(businesses,'freightReceivedOre'),operatingResultOre:total(businesses,'operatingResultOre',true),wages:businessWages,rows:businesses},production:{products,freightDeliveredTrips:freight?.competition?.totalDeliveredTrips??null},government,checks,ok:Object.values(checks).every(Boolean),scope:'Cumulative synthetic accounts, not GDP, annual income, net wealth or official unemployment. Gross receipts include intermediate transactions. Recorded disposable income includes paid wages less wage tax, assistance and dividends only; inequality is across individual accounts, not equivalized households.'};
}
function macroBasketCost(w,basket,minute){
 let n=0;
 for(const r of basket){
  const e=w.catalog[r.productId];
  if(e?.kind!=='business-purchase'||!int(r.packs)||r.packs<1||r.packs>10000)throw Error('Invalid macro basket product');
  const amount=retailPriceAt(w,r.productId,minute)*r.packs;
  if(!int(amount)||!int(n+amount))throw Error('Unsafe basket cost');
  n+=amount;
 }
 if(basket.length&&!n)throw Error('Zero macro basket cost');
 return basket.length?n:null;
}
function macroSnapshot(s,basket){
 const r=societyAccountsReview(s),h=r.households,b=r.businesses,g=r.government;
 if(!r.ok)throw Error('Unreconciled macro snapshot');
 return {minute:r.minute,population:r.employment.population,employed:r.employment.employed,careerWithoutJob:r.employment.careerWithoutJob,householdCashOre:h.cash.totalOre,recordedIncomeOre:h.recordedDisposableIncome.totalOre,grossWagesOre:h.wages.paidOre,wageTaxOre:h.wages.taxOre,householdSpentOre:h.spentOre,businessReceiptsOre:b.grossReceiptsOre,businessResultOre:b.operatingResultOre,freightDeliveredTrips:r.production.freightDeliveredTrips??0,governmentCashOre:g?.balanceOre??null,governmentTaxOre:g?(g.totalTaxOre??g.taxOre):null,governmentSpendingOre:g?g.assistanceOre+g.educationPaidOre+(g.publicPayroll?.paidOre??0)+(g.capitalPaidOre??0):null,basketCostOre:macroBasketCost(s.calendar,basket,r.minute)};
}
function validateMacroHistory(s){
 const m=s.macroHistory;if(!m)return;
 const w=s.calendar;
 if(m.synthetic!==true||m.accepted!==true||w.archive||!Array.isArray(m.basket)||m.basket.length>40||new Set(m.basket.map(r=>r.productId)).size!==m.basket.length||!Array.isArray(m.rows)||!m.rows.length||!int(m.startedMinute)||m.startedMinute%10080||m.startedMinute>w.minute)throw Error('Invalid macro history');
 if(m.rows.length!==Math.floor((w.minute-m.startedMinute)/10080)+1)throw Error('Missing macro history checkpoint');
 for(const [i,r] of m.rows.entries()){
  if(r.minute!==m.startedMinute+i*10080||r.basketCostOre!==macroBasketCost(w,m.basket,r.minute)||!['population','employed','careerWithoutJob','householdCashOre','recordedIncomeOre','grossWagesOre','wageTaxOre','householdSpentOre','businessReceiptsOre','freightDeliveredTrips'].every(k=>int(r[k]))||!Number.isSafeInteger(r.businessResultOre)||!['governmentCashOre','governmentTaxOre','governmentSpendingOre'].every(k=>r[k]===null||int(r[k]))||r.employed>r.population||r.careerWithoutJob>r.population||r.wageTaxOre>r.grossWagesOre)throw Error('Invalid macro snapshot');
  if(i&&['recordedIncomeOre','grossWagesOre','wageTaxOre','householdSpentOre','businessReceiptsOre','freightDeliveredTrips'].some(k=>r[k]<m.rows[i-1][k]))throw Error('Nonmonotonic macro flows');
 }
}
function recordMacroHistory(s){
 const m=s.macroHistory;if(!m||s.calendar.minute%10080!==0)return;
 if(m.rows.at(-1).minute===s.calendar.minute)return;
 m.rows.push(macroSnapshot(s,m.basket));validateMacroHistory(s);
}
export function enableMacroHistory(state,{synthetic,accepted,basket=[]}={}){
 validate(state);
 if(synthetic!==true||accepted!==true||state.calendar.minute%10080!==0||state.macroHistory||!Array.isArray(basket)||basket.length>40||new Set(basket.map(r=>r?.productId)).size!==basket.length)throw Error('Invalid macro history consent');
 const s=structuredClone(state);initializeBusinesses(s);
 const normalized=basket.map(r=>({productId:r.productId,packs:r.packs}));
 macroBasketCost(s.calendar,normalized,s.calendar.minute);
 s.macroHistory={synthetic:true,accepted:true,startedMinute:s.calendar.minute,basket:normalized,rows:[macroSnapshot(s,normalized)]};
 validateMacroHistory(s);return s;
}
export function macroHistoryReview(s){
 validate(s);validateMacroHistory(s);
 const m=s.macroHistory;if(!m)return null;
 const base=m.rows[0].basketCostOre,ratio=(n,d)=>d>0?Number(BigInt(n)*10000n/BigInt(d)):null;
 const rows=m.rows.map((r,i)=>{
  const p=m.rows[i-1],delta=k=>p&&r[k]!==null&&p[k]!==null?r[k]-p[k]:null;
  const nominalIncomeOre=delta('recordedIncomeOre'),priceIndexBps=base===null?null:ratio(r.basketCostOre,base);
  const realIncomeOre=nominalIncomeOre===null||base===null?null:Number(BigInt(nominalIncomeOre)*BigInt(base)/BigInt(r.basketCostOre));
  if(realIncomeOre!==null&&!int(realIncomeOre))throw Error('Unsafe real income');
  return {...r,priceIndexBps,priceChangeBps:p&&base!==null?ratio(r.basketCostOre,p.basketCostOre)-10000:null,weekly:{nominalIncomeOre,realIncomeOre,grossWagesOre:delta('grossWagesOre'),householdSpentOre:delta('householdSpentOre'),businessReceiptsOre:delta('businessReceiptsOre'),businessResultOre:delta('businessResultOre'),freightDeliveredTrips:delta('freightDeliveredTrips'),governmentTaxOre:delta('governmentTaxOre'),governmentSpendingOre:delta('governmentSpendingOre')}};
 });
 return {synthetic:true,authority:'read-only',startedMinute:m.startedMinute,basket:structuredClone(m.basket),rows,scope:'Fixed authored retail pack basket, not CPI; real recorded aggregate income deflated at week-end price. Weekly gross receipts include intermediate trade; not GDP. No forecast or official unemployment measure.'};
}
export function businessCycleReview(s,{thresholdBps=500,minimumSignals=2,persistenceWeeks=2}={}){
 validate(s);
 if(!int(thresholdBps)||thresholdBps<1||thresholdBps>10000||!int(minimumSignals)||minimumSignals<2||minimumSignals>5||!int(persistenceWeeks)||persistenceWeeks<2||persistenceWeeks>12)throw Error('Invalid cycle thresholds');
 const m=macroHistoryReview(s);if(!m)return null;
 const real=m.basket.length>0,base=m.rows[0].basketCostOre;
 const deflate=(v,r)=>v===null?null:real?Number(BigInt(v)*BigInt(base)/BigInt(r.basketCostOre)):v;
 const indicators=r=>({employment:r.employed,income:real?r.weekly.realIncomeOre:r.weekly.nominalIncomeOre,householdSpending:deflate(r.weekly.householdSpentOre,r),businessReceipts:deflate(r.weekly.businessReceiptsOre,r),freightTrips:r.weekly.freightDeliveredTrips});
 const change=(a,b)=>{
  if(a===null||b===null)return {direction:'unavailable',changeBps:null};
  if(!int(a)||!int(b))throw Error('Invalid cycle indicator');
  if(a===0)return {direction:b===0?'flat':'up',changeBps:null};
  const d=BigInt(b)-BigInt(a),ratio=d*10000n/BigInt(a),absolute=ratio<0n?-ratio:ratio;
  return {direction:absolute<BigInt(thresholdBps)?'flat':ratio<0n?'down':'up',changeBps:Number.isSafeInteger(Number(ratio))?Number(ratio):null};
 };
 let downStreak=0,upStreak=0,inContraction=false;
 const rows=m.rows.map((r,i)=>{
  if(i<2)return {minute:r.minute,status:'insufficient-history',signals:[],up:0,down:0,downStreak:0,upStreak:0};
  const a=indicators(m.rows[i-1]),b=indicators(r);
  const signals=Object.keys(a).map(key=>({key,previous:a[key],current:b[key],...change(a[key],b[key])}));
  const up=signals.filter(x=>x.direction==='up').length,down=signals.filter(x=>x.direction==='down').length;
  let status='mixed-or-stable';
  if(down>=minimumSignals&&down>up){downStreak++;upStreak=0;status=downStreak>=persistenceWeeks?'persistent-contraction':'contraction-signal';if(downStreak>=persistenceWeeks)inContraction=true;}
  else if(up>=minimumSignals&&up>down){upStreak++;downStreak=0;status=inContraction?'recovery-signal':'expansion-signal';if(upStreak>=persistenceWeeks){status=inContraction?'recovery-confirmed':'persistent-expansion';inContraction=false;}}
  else {downStreak=0;upStreak=0;}
  return {minute:r.minute,status,signals,up,down,downStreak,upStreak};
 });
 return {synthetic:true,authority:'read-only',thresholdBps,minimumSignals,persistenceWeeks,monetaryBasis:real?'fixed-basket-real':'nominal',rows,latest:rows.at(-1),scope:'Heuristic signals from observed weekly flows and recorded employment, not GDP recession dating or causal identification. Mixed and stable periods do not establish recovery. No policy or balance changes.'};
}
function stabilizationWindow(s,minute,strict=false){
 const p=s.publicFinance?.stabilization,m=s.macroHistory;if(!p||!m)return null;
 const last=m.rows.filter(r=>strict?r.minute<minute:r.minute<=minute).at(-1);if(!last)return null;
 const view={...s,calendar:{...s.calendar,minute:last.minute},nextDecision:last.minute,macroHistory:{...m,rows:m.rows.filter(r=>r.minute<=last.minute)}};
 const cycles=businessCycleReview(view).rows;
 let startedMinute=null;
 for(const r of cycles){if(r.status==='persistent-contraction'&&startedMinute===null)startedMinute=r.minute;else if(r.status==='recovery-confirmed')startedMinute=null;}
 return startedMinute===null?null:{startedMinute,expiresMinute:startedMinute+p.maxDays*1440,active:minute<=startedMinute+p.maxDays*1440,latest:cycles.at(-1).status};
}
function stabilizationPaid(s){
 const p=s.publicFinance?.stabilization;let paidOre=0,recipients=0,payments=0;
 for(const [id,a] of Object.entries(s.economy.accounts)){
  const rows=a.entries.filter(e=>e.kind==='assistance'&&e.ref==='9d76-stabilization');
  if(rows.length)recipients++;
  const days=new Set();
  for(const e of rows){
   if(!p||!int(e.minute)||e.minute%1440||e.minute>s.calendar.minute||!int(e.amountOre)||!e.amountOre||e.amountOre>p.dailySupplementOre||days.has(e.minute)||!s.career.losses?.some(x=>x.actorId===id&&x.day*1440<e.minute))throw Error('Invalid stabilization assistance record');
   days.add(e.minute);paidOre+=e.amountOre;payments++;
  }
 }
 if(!int(paidOre)||paidOre>(p?.totalBudgetOre??0))throw Error('Exceeded stabilization budget');
 return {paidOre,recipients,payments};
}
function stabilizationAvailable(s,id){
 const p=s.publicFinance?.stabilization,a=s.career.actors[id],profile=s.profiles[id];
 if(!p||!a||a.jobId!==null||profile.economyPolicy?.work||profile.freightEmployment||!s.career.losses?.some(x=>x.actorId===id&&x.day*1440<s.calendar.minute))return 0;
 const w=stabilizationWindow(s,s.calendar.minute,true);if(!w?.active)return 0;
 return Math.max(0,Math.min(p.dailySupplementOre,p.totalBudgetOre-stabilizationPaid(s).paidOre,publicAssistanceAvailable(s),publicTreasury(s).availableOre-p.minimumTreasuryOre));
}
export function stabilizationReview(s){
 validate(s);if(!s.publicFinance?.stabilization)return null;
 fiscalPolicy(s.publicFinance);validateMacroHistory(s);
 const p=s.publicFinance.stabilization,paid=stabilizationPaid(s),window=stabilizationWindow(s,s.calendar.minute);
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,window,...paid,budgetOre:p.totalBudgetOre,remainingOre:p.totalBudgetOre-paid.paidOre,scope:'Supplement to ordinary means-tested aid after persistent contraction, only for career participants with recorded job loss and no current work. Payments start after observed checkpoint; no borrowing or new money.'};
}
function grantBalance(p,charges){
 if(!p.publicGrant)return null;
 const {appropriationOre,perSessionOre}=p.publicGrant;
 const paidOre=charges.filter(r=>r.status==='completed').length*perSessionOre,reservedOre=charges.filter(r=>['pending','active'].includes(r.status)).length*perSessionOre;
 if(!int(paidOre)||!int(reservedOre)||!int(paidOre+reservedOre)||paidOre+reservedOre>appropriationOre)throw Error('Exceeded public education appropriation');
 return {appropriationOre,paidOre,reservedOre,remainingOre:appropriationOre-paidOre-reservedOre};
}
function educationSessionCharges(w,businessId){
 const policies=(w.educationFundingPolicies??[]).filter(p=>p.businessId===businessId),rows=[];
 if(!policies.length)return rows;
 const byCourse=new Map(policies.map(p=>[p.courseId,p])),bookings=new Map(w.bookings.map(b=>[b.id,b])),seen=new Set(),totals=new Map();
 for(const l of w.legs){
  if(l.type!=='event'||!l.bookingId.startsWith('["study8g",'))continue;
  const key=JSON.parse(l.bookingId),p=byCourse.get(key[3]);if(!p)continue;
  const b=bookings.get(l.bookingId);
  if(key[1]!==l.actorId||key[2]!==l.start||!int(l.start)||l.start>w.minute||b?.eventId!==p.eventId||b.members.length!==1||b.members[0]!==l.actorId||l.end-l.start!==w.catalog[p.eventId].durationMinutes||seen.has(l.bookingId))throw Error('Invalid funded study evidence');
  seen.add(l.bookingId);
  const spent=(totals.get(p.courseId)??0)+p.sessionCostOre;
  if(!int(spent)||spent>p.budgetOre)throw Error('Exceeded education budget');
  totals.set(p.courseId,spent);
  if(l.priceOre!==(p.tuitionOre??0))throw Error('Changed study tuition');
  rows.push({courseId:p.courseId,actorId:l.actorId,ref:l.bookingId,minute:l.start,end:l.end,amount:p.sessionCostOre,tuitionOre:l.priceOre,status:l.status});
 }
 for(const p of policies)grantBalance(p,rows.filter(r=>r.courseId===p.courseId));
 return rows;
}
function validateEducationFunding(s,contracts,initial){
 const w=s.calendar,policies=[];
 for(const q of s.career.catalog.courses){
  const p=q.sessionFunding;if(p===undefined)continue;
  const h=contracts.find(h=>h.businessId===p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!h?.operations||h.placeId!==w.catalog[q.eventId].placeId||q.dailyStudySlots===undefined||!int(p.sessionCostOre)||!p.sessionCostOre||!int(p.budgetOre)||p.budgetOre<p.sessionCostOre||!int(p.protectedOre))throw Error('Invalid institutional education funding');
  if(p.tuitionOre!==undefined&&(!int(p.tuitionOre)||p.tuitionOre!==w.catalog[q.eventId].priceOre||p.tuitionOre>100000000||q.instructor))throw Error('Invalid tuition contract');
  const g=p.publicGrant;
  if(g!==undefined&&(g?.synthetic!==true||g.accepted!==true||!int(g.appropriationOre)||!int(g.perSessionOre)||!g.perSessionOre||g.perSessionOre>p.sessionCostOre||g.perSessionOre>g.appropriationOre||p.tuitionOre||q.instructor))throw Error('Invalid public education appropriation');
  policies.push({courseId:q.id,eventId:q.eventId,businessId:p.businessId,sessionCostOre:p.sessionCostOre,budgetOre:p.budgetOre,protectedOre:p.protectedOre,...(p.tuitionOre?{tuitionOre:p.tuitionOre}:{}),...(g?{publicGrant:{appropriationOre:g.appropriationOre,perSessionOre:g.perSessionOre}}:{})});
 }
 if(initial&&policies.length)w.educationFundingPolicies=structuredClone(policies);
 if(JSON.stringify(w.educationFundingPolicies??[])!==JSON.stringify(policies))throw Error('Changed institutional education funding');
 for(const businessId of new Set(policies.map(p=>p.businessId)))educationSessionCharges(w,businessId);
}
function educationSessionFunded(s,q){
 const w=s.calendar,p=w.educationFundingPolicies?.find(p=>p.courseId===q.id);
 if(!p)return true;
 const h=s.businessContracts.find(h=>h.businessId===p.businessId);
 if(!h?.operations||businessWindDownAt(w,p.businessId))return false;
 const charges=educationSessionCharges(w,p.businessId).filter(r=>r.courseId===q.id),spent=charges.reduce((n,r)=>n+r.amount,0),grant=grantBalance(p,charges);
 if(grant&&(grant.remainingOre<p.publicGrant.perSessionOre||(s.publicFinance&&publicEducationAvailable(s)<p.publicGrant.perSessionOre)))return false;
 const cash=businessState(w,h,s.businessStartedMinute),protectedOre=p.protectedOre+negotiationExistingBlockCost(s,h,null);
 return spent+p.sessionCostOre<=p.budgetOre&&cash.availableOre>=p.sessionCostOre+protectedOre;
}
function educationTuitionAffordable(s,q,id){
 const fee=q.sessionFunding?.tuitionOre??0;if(!fee)return true;
 const p=s.profiles[id].careerPolicy,w=s.calendar,consent=p?.tuitionConsent;
 if(consent?.synthetic!==true||consent.accepted!==true||!Array.isArray(consent.courseIds)||!consent.courseIds.includes(q.id)||!int(consent.maximumSessionOre)||fee>consent.maximumSessionOre||!int(consent.totalBudgetOre))return false;
 const paid=w.legs.filter(l=>l.actorId===id&&l.type==='event'&&l.status!=='cancelled'&&l.bookingId.startsWith('["study8g",')).reduce((n,l)=>n+l.priceOre,0);
 return int(paid+fee)&&paid+fee<=consent.totalBudgetOre&&canSpendDiscretionary(s,id,fee);
}
export function educationFundingReview(s){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,rows=(w.educationFundingPolicies??[]).map(p=>{
  const charges=educationSessionCharges(w,p.businessId).filter(r=>r.courseId===p.courseId),spentOre=charges.reduce((n,r)=>n+r.amount,0);
  return {...p,spentOre,remainingBudgetOre:p.budgetOre-spentOre,paidSessions:charges.length,completedSessions:charges.filter(r=>r.status==='completed').length,...(p.tuitionOre?{tuitionReceivedOre:charges.filter(r=>r.status==='completed').reduce((n,r)=>n+r.tuitionOre,0),tuitionPendingOre:charges.filter(r=>r.status==='active'||r.status==='pending').reduce((n,r)=>n+r.tuitionOre,0)}:{}),...(p.publicGrant?{grantBalance:grantBalance(p,charges)}:{}),canFundNext:educationSessionFunded(next,next.career.catalog.courses.find(q=>q.id===p.courseId))};
 });
 return {synthetic:true,authority:'read-only',minute:w.minute,rows,scope:'Prepaid external instruction cost per accepted study booking, including cancelled bookings; optional student tuition recognized on completion; optional earmarked public appropriation for free courses; no tax collection or instructor-linked tuition'};
}
function initializeBusinesses(s,initial=false){
 const contracts=businessContracts(s.calendar);
 validateBusinessTax(s,contracts,initial);
 validateEducationFunding(s,contracts,initial);
 validatePublicEmployment(s,initial);
 const retraining=s.publicFinance?.retraining;
 if(retraining&&!retraining.courseIds.every(id=>s.career.catalog.courses.some(q=>q.id===id&&q.sessionFunding?.publicGrant&&!q.sessionFunding.tuitionOre)))throw Error('Retraining requires publicly funded free courses');
 const customers=[];
 for(const [id,p] of Object.entries(s.profiles)){
  const q=p.businessDemand;if(q===undefined)continue;
  if(q?.synthetic!==true||!s.economy.accounts[id]||!Array.isArray(q.eventIds)||q.eventIds.length>40||new Set(q.eventIds).size!==q.eventIds.length||!q.eventIds.every(x=>contracts.some(h=>h.products?.some(e=>e.eventId===x)))||!int(q.weeklyBudgetOre)||!int(q.maxTripOre)||!int(q.maxWeeklyPurchases)||q.maxWeeklyPurchases>20)throw Error('Invalid business demand');
  validateRetailChoice(q,contracts);
  customers.push({actorId:id,policy:structuredClone(q)});
 }
 customers.sort((a,b)=>cmp(a.actorId,b.actorId));
 if(initial&&customers.length)s.businessCustomers=customers;
 if(JSON.stringify(s.businessCustomers??[])!==JSON.stringify(customers))throw Error('Changed business demand requires new pilot');
 const careerJobs=s.career.catalog.jobs;
 const linked=careerJobs.filter(j=>s.calendar.catalog[j.eventId]?.businessEmployment!==undefined);
 const employerIds=[...new Set(linked.map(j=>s.calendar.catalog[j.eventId].businessEmployment.businessId))].sort(cmp);
 if(linked.length&&(linked.length!==careerJobs.length||linked.some(j=>{
  const e=s.calendar.catalog[j.eventId],q=e.businessEmployment;
  return !contracts.some(h=>h.businessId===q.businessId&&h.operations)||j.wageOrePerHour!==q.wageOrePerHour;
 })||new Set(linked.map(j=>j.eventId)).size!==linked.length))throw Error('Business career pilot requires distinct funded roles');
 // Preserve the saved single-employer contract shape for existing pilots.
 const marketContract=businessCareerContract(s,employerIds);
 if(initial&&marketContract)s.businessCareer=marketContract;
 if(JSON.stringify(s.businessCareer??null)!==JSON.stringify(marketContract))throw Error('Changed business career contract');
 const employees=[];
 for(const [id,p] of Object.entries(s.profiles)){
  const work=p.economyPolicy?.work,e=s.calendar.catalog[work?.eventId],q=e?.businessEmployment;
  if(own(s.career.actors,id)&&employerIds.length){
   const job=careerJobs.find(j=>j.id===s.career.actors[id].jobId);
   if(job){
    const expected={eventId:job.eventId,wageOrePerHour:job.wageOrePerHour,weekdays:job.weekdays,startMinute:job.startMinute,endMinute:job.endMinute};
    if(JSON.stringify(work)!==JSON.stringify(expected)||!s.career.hires.some(h=>h.actorId===id&&h.jobId===job.id))throw Error('Invalid market employment');
   }else if(work!=null)throw Error('Unassigned market actor has work');
   continue;
  }
  if(q===undefined)continue;
  if(!s.economy?.accounts[id]||p.careerPolicy!=null||work.lunchBreak!==undefined||work.continuousShift===true||work.wageOrePerHour!==q.wageOrePerHour)throw Error('Business employment requires fixed ordinary work contract');
  employees.push({actorId:id,businessId:q.businessId,work:structuredClone(work)});
 }
 employees.sort((a,b)=>cmp(a.actorId,b.actorId));
 if(initial&&employees.length)s.businessEmployees=employees;
 if(JSON.stringify(s.businessEmployees??[])!==JSON.stringify(employees))throw Error('Changed business employment requires a new pilot');
 if(initial&&contracts.length)s.businessContracts=contracts;
 if(initial&&contracts.some(h=>h.operations))s.businessStartedMinute=s.calendar.minute;
 if(contracts.some(h=>h.operations)){if(initial)s.calendar.businessStartedMinute=s.businessStartedMinute;if(s.calendar.businessStartedMinute!==s.businessStartedMinute)throw Error('Changed operating start');}
 if(contracts.some(h=>h.operations)&&(!int(s.businessStartedMinute)||s.businessStartedMinute>s.calendar.minute))throw Error('Invalid business operating history');
 if(JSON.stringify(s.businessContracts??[])!==JSON.stringify(contracts))throw Error('Changed business account requires a new pilot');
 validateBusinessWageOffers(s,contracts);
 validateBusinessWageAgreements(s,contracts);
 validateBusinessFormations(s,contracts);
 validateBusinessCapital(s,contracts);
 validateBusinessShareTrades(s,contracts);
 validateBusinessDividends(s,contracts);
 validateBusinessLoanAccounts(s,contracts);
 validateBusinessWindDown(s,contracts);
 validateBusinessEstateSales(s,contracts);
 validateBusinessLiquidations(s,contracts);
 validateProductionResponsePolicies(s,contracts);
 validateProductivityPolicies(s,contracts);
 validateSpecializationPolicies(s,contracts);
 validateTrainingSponsorships(s,contracts);
 validateAutonomousTrainingPolicies(s,contracts);
 validateBusinessEquipment(s,contracts);
 validateEquipmentReplacements(s,contracts);
 validateEquipmentAssignments(s,contracts);
 validateEquipmentMaintenance(s,contracts);
 validateAutonomousMaintenance(s,contracts);
 validateAutonomousReinvestment(s,contracts);
 validateReinvestmentBudgets(s,contracts);
 validateCapitalStrategy(s,contracts);
 validateCapitalForecasts(s);
 validateCapitalCalibration(s,contracts);
 validateCapitalRisk(s,contracts);
 validateBusinessEmergency(s,contracts);
 validateBusinessRecovery(s,contracts);
 validateRecoveryNegotiations(s,contracts);
 validateSupplierNegotiations(s,contracts);
 validateStrategicSourcing(s,contracts);
 validateSupplierTrust(s);
 validateSupplierDiversification(s);
 validateSupplyDisruptions(s,contracts);
 validateRetailPrices(s.calendar);
}
function saleDefinition(w,e,p){
 const q=e?.outfitSale,policy=p?.wardrobePolicy?.sale,target=w.catalog[q?.listingId];
 return !!policy&&e?.kind==='outfit-sale'&&q?.synthetic===true&&policy.eventIds.includes(e.id)&&merchantListing(target)&&target.placeId===e.placeId&&p.wardrobePolicy.acceptedKinds.includes(target.outfitPurchase.kind)&&int(q.payoutOre)&&q.payoutOre>0&&q.payoutOre<target.priceOre&&e.priceOre===0&&int(e.durationMinutes)&&e.durationMinutes>=10&&e.durationMinutes<=90?target:null;
}
function merchantTrade(w,e){
 if(w.archive)throw Error('Restore merchant history');
 const b=new Map(w.bookings.map(b=>[b.id,b])),q=e.outfitPurchase.secondhand;
 let receiptsOre=0,payoutOre=0,reservedPayoutOre=0,acquired=0;
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const event=w.catalog[b.get(l.bookingId)?.eventId];
  if(event?.id===e.id&&l.status==='completed'&&l.bookingId.startsWith('["9d40-outfit",'))receiptsOre+=l.priceOre;
  if(event?.kind==='outfit-sale'&&event.outfitSale?.listingId===e.id&&l.bookingId.startsWith('["9d43-sale",')){
   if(l.status==='completed'){payoutOre+=event.outfitSale.payoutOre;acquired++;}
   else if(['active','pending'].includes(l.status))reservedPayoutOre+=event.outfitSale.payoutOre;
  }
 }
 if(![receiptsOre,payoutOre,reservedPayoutOre,acquired].every(int))throw Error('Unsafe merchant trade totals');
 return {receiptsOre,payoutOre,reservedPayoutOre,acquired};
}
function cashReview(openingCashOre,trade){
 const balanceOre=openingCashOre+trade.receiptsOre-trade.payoutOre,availableOre=balanceOre-trade.reservedPayoutOre;
 if(![openingCashOre,balanceOre,availableOre,...Object.values(trade)].every(int))throw Error('Merchant cash exceeded');
 return {openingCashOre,...trade,balanceOre,availableOre};
}
function businessState(w,h,origin){
 const operations=h.operations;
 if(operations)return operatingBusinessState(w,h,businessOrigin(w,h.businessId,origin));

 const trade={receiptsOre:0,payoutOre:0,reservedPayoutOre:0,acquired:0};
 for(const id of h.listingIds){const t=merchantTrade(w,w.catalog[id]);for(const k of Object.keys(trade))trade[k]+=t[k];}
 return cashReview(h.openingCashOre,trade);
}
// Replay receipts, acquisitions and daily obligations in chronological order.
 // Existing acquisition commitments are protected; unpaid bills accumulate
 // as arrears. New acquisitions cannot spend the operating reserve or arrears.
// 9D-48: work completion produces stock, customer reservation holds it,
// and actual purchase completion transfers it. No automatic sales revenue.
// 9D-49: a wholesale input is reserved by an actual funded work booking.
 // At completion the input is consumed and the supplier receives the exact
 // buyer debit. This first model has no separate delivery or raw-stock stage.
function materialTerms(w,e,minute=w.minute,bookingId=null){
 const q=e?.businessEmployment,input=q?.production?.input;
 if(!input)return null;
 const choice=bookingId&&(w.strategicSourceSelections??[]).find(x=>x.bookingId===bookingId);
 const supplier=w.catalog[choice?.productId??input.eventId];
 return {buyerId:q.businessId,supplierId:supplier.businessProduct.businessId,productId:supplier.id,units:input.packs*supplier.businessProduct.units,costOre:input.packs*negotiatedWholesalePrice(w,q.businessId,supplier.id,minute,supplier.priceOre)};
}
function materialWorkRef(l){
 const ref=JSON.parse(l.bookingId);
 if(ref[0]!=='work8g'||ref[1]!==l.actorId||!int(ref[2])||ref[2]>l.start)throw Error('Invalid material commitment');
 return ref[2];
}
function productState(w,h,product){
 if(w.archive)throw Error('Restore production history');
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),jobs=new Map((h.employmentEvents??[]).filter(j=>j.production?.eventId===product.eventId).map(j=>[j.eventId,j.production.units])),events=[];
 let produced=0,sold=0,reserved=0,receiptsOre=0,wholesaleSold=0,wholesaleReserved=0,wholesaleReceiptsOre=0,estateSold=0,estateReceiptsOre=0;
 const wholesale=Object.values(w.catalog).some(e=>e.businessEmployment?.production?.input?.eventId===product.eventId)||(w.strategicSourcingPolicies??[]).some(p=>p.productIds.includes(product.eventId));
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const eventId=bookings.get(l.bookingId)?.eventId;
  const e=w.catalog[eventId],input=materialTerms(w,e,e?.businessEmployment?.production?.input?materialWorkRef(l):w.minute,l.bookingId);
  if(input?.productId===product.eventId){
   const minute=materialWorkRef(l);if(minute>w.minute)throw Error('Future material commitment');
   events.push({minute,order:2,kind:'wholesale-reserve',units:input.units});
   if(l.status==='completed')events.push({minute:l.end,order:1,kind:'wholesale-sell',units:input.units,amount:input.costOre});
  }
  if(jobs.has(eventId)&&l.status==='completed'&&l.bookingId.startsWith('["work8g",'))events.push({minute:l.end,order:0,kind:'produce',units:productionUnitsAt(w,eventId,l.actorId,materialWorkRef(l),jobs.get(eventId))});
  if(eventId===product.eventId&&l.bookingId.startsWith('["9d48-product",')){
   const ref=JSON.parse(l.bookingId);
   if(ref[2]!==l.actorId||!int(ref[1])||ref[1]>w.minute||ref[3]!==product.eventId||l.priceOre!==retailPriceAt(w,product.eventId,ref[1])||l.end-l.start!==product.durationMinutes)throw Error('Invalid product booking');
   events.push({minute:ref[1],order:2,kind:'reserve',units:product.units});
   if(l.status==='completed')events.push({minute:l.end,order:1,kind:'sell',units:product.units,amount:l.priceOre});
  }
 }
 for(const e of w.businessEstateSales??[])if(e.businessId===h.businessId&&e.productId===product.eventId)events.push({minute:e.minute,order:3,kind:'estate-sale',units:e.units,amount:e.amountOre});
 events.sort((a,b)=>a.minute-b.minute||a.order-b.order);
 for(const e of events){
  if(e.kind==='produce')produced+=e.units;
  else if(e.kind==='reserve'||e.kind==='wholesale-reserve'){
   if(produced-sold-reserved-wholesaleSold-wholesaleReserved-estateSold<e.units)throw Error('Product stock exceeded');
   if(e.kind==='reserve')reserved+=e.units;else wholesaleReserved+=e.units;
  }else if(e.kind==='wholesale-sell'){wholesaleReserved-=e.units;wholesaleSold+=e.units;wholesaleReceiptsOre+=e.amount;}
  else if(e.kind==='estate-sale'){if(!int(e.units)||!e.units||produced-sold-reserved-wholesaleSold-wholesaleReserved-estateSold<e.units)throw Error('Estate stock exceeded');estateSold+=e.units;estateReceiptsOre+=e.amount;}
  else{reserved-=e.units;sold+=e.units;receiptsOre+=e.amount;}
  if(![produced,sold,reserved,receiptsOre,wholesaleSold,wholesaleReserved,wholesaleReceiptsOre,estateSold,estateReceiptsOre].every(int))throw Error('Unsafe production totals');
 }
 return {eventId:product.eventId,produced,sold,reserved,available:produced-sold-reserved-wholesaleSold-wholesaleReserved-estateSold,receiptsOre,...(estateSold?{estateSold,estateReceiptsOre}:{}),...(wholesale?{wholesaleSold,wholesaleReserved,wholesaleReceiptsOre}:{})};
}
function operatingBusinessState(w,h,origin){
 if(w.archive||!int(origin)||origin>w.minute)throw Error('Restore operating business history');
 const q=h.operations,events=[],bookings=new Map(w.bookings.map(b=>[b.id,b]));

 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const b=bookings.get(l.bookingId),e=w.catalog[b?.eventId];
  const input=materialTerms(w,e,e?.businessEmployment?.production?.input?materialWorkRef(l):w.minute,l.bookingId);
  if(input&&(input.buyerId===h.businessId||input.supplierId===h.businessId)){
   const minute=materialWorkRef(l);
   if(input.buyerId===h.businessId){
    events.push({minute,order:3,kind:'material-reserve',amount:input.costOre});
    if(l.status==='completed')events.push({minute:l.end,order:1,kind:'material-pay',amount:input.costOre,units:input.units});
   }else if(l.status==='completed')events.push({minute:l.end,order:0,kind:'wholesale-receipt',amount:input.costOre});
  }
  const job=h.employmentEvents?.find(x=>x.eventId===e?.id);
  if(job){
   const ref=JSON.parse(l.bookingId),minute=ref[2],amount=Math.floor(employmentWageAt(w,job.eventId,l.actorId,minute,job.wageOrePerHour)*job.durationMinutes/60);
   if(ref[0]!=='work8g'||ref[1]!==l.actorId||!int(minute)||minute<origin||minute>w.minute||l.end-l.start!==job.durationMinutes||!int(amount)||amount<1)throw Error('Invalid employer wage commitment');
   events.push({minute,order:3,kind:'wage-reserve',amount});
   if(l.status==='completed'){
    events.push({minute:l.end,order:0,kind:'wage-earned',amount});
    const payday=Math.ceil(l.end/10080)*10080;
    if(payday<=w.minute)events.push({minute:payday,order:1,kind:'wage-pay',amount});
   }
  }
  if(h.listingIds.includes(e?.id)&&l.bookingId.startsWith('["9d40-outfit",')&&l.status==='completed')events.push({minute:l.end,order:0,kind:'receipt',amount:l.priceOre});
  if(h.products?.some(x=>x.eventId===e?.id)&&l.bookingId.startsWith('["9d48-product",')&&l.status==='completed')events.push({minute:l.end,order:0,kind:'receipt',amount:l.priceOre});
  if(e?.kind==='outfit-sale'&&h.listingIds.includes(e.outfitSale?.listingId)&&l.bookingId.startsWith('["9d43-sale",')){
   // The reservation is made at the decision minute encoded in the ID.
   const minute=JSON.parse(l.bookingId)[1],amount=e.outfitSale.payoutOre;
   if(!int(minute)||minute<origin||minute>w.minute||!int(amount))throw Error('Invalid acquisition commitment');
   events.push({minute,order:3,kind:'reserve',amount});
   if(l.status==='completed')events.push({minute:l.end,order:1,kind:'payout',amount});
  }
 }
 const closure=(w.businessLiquidations??[]).find(e=>e.businessId===h.businessId);
 const elapsed=Math.floor((closure?.minute??w.minute)/1440)-Math.floor(origin/1440),cycles=Math.floor(elapsed/q.cycleDays),cycleOre=q.rentOre+q.utilitiesOre+q.otherOre;
 if(!int(cycles*cycleOre))throw Error('Unsafe operating costs');
 for(let i=1;i<=cycles;i++)events.push({minute:(Math.floor(origin/1440)+i*q.cycleDays)*1440,order:2,kind:'bill',amount:cycleOre});
 if(w.freight)events.push(...(freightEventPlan(w,w.freight).events[h.businessId]??[]));
 for(const e of w.businessCapital??[])if(e.businessId===h.businessId)events.push({minute:e.minute,order:0,kind:'capital-credit',amount:e.amountOre,ref:e.ref});
 const formation=(w.businessFormations??[]).find(e=>e.businessId===h.businessId);
 if(formation)events.push({minute:formation.minute,order:1,kind:'formation-cost',amount:formation.openingCostOre});
 for(const e of w.savingsBankEvents??[]){
  if(e.businessId!==h.businessId)continue;
  const loanRef=JSON.stringify(['9d50-business-loan',e.bankId,e.loanId]);
  if(e.kind==='business-loan-open')events.push({minute:e.minute,order:0,kind:'business-loan-credit',ref:loanRef,amount:e.principalOre});
  if(e.kind==='business-loan-close')events.push({minute:e.minute,order:5,kind:'business-loan-close',loanRef,recoveryOre:e.recoveryOre,writeOffOre:e.writeOffOre});
  if(e.kind==='business-loan-payment')events.push({minute:e.minute,order:4,kind:'business-loan-debit',loanRef,ref:JSON.stringify([loanRef,e.installment]),amount:e.amountOre,principalOre:e.principalOre,interestOre:e.interestOre});
 }
 for(const e of w.businessDividends??[])if(e.businessId===h.businessId)events.push({minute:e.minute,order:4,kind:'dividend-debit',amount:e.amountOre,ref:e.ref});
 for(const e of w.businessEstateSales??[])if(e.businessId===h.businessId)events.push({minute:e.minute,order:4,kind:'estate-receipt',amount:e.amountOre,ref:e.ref});
 if(closure)events.push({minute:closure.minute,order:6,kind:'liquidation-close',billsWrittenOffOre:closure.billsWrittenOffOre});
 for(const e of educationSessionCharges(w,h.businessId)){
  events.push({minute:e.minute,order:4,kind:'education-session-debit',amount:e.amount,ref:e.ref});
  if(e.status==='completed'&&e.tuitionOre)events.push({minute:e.end,order:0,kind:'education-tuition-receipt',amount:e.tuitionOre,ref:e.ref});
  const g=w.educationFundingPolicies.find(p=>p.courseId===e.courseId)?.publicGrant;
  if(e.status==='completed'&&g)events.push({minute:e.end,order:0,kind:'education-grant-receipt',amount:g.perSessionOre,ref:e.ref});
 }
 for(const e of w.businessTrainingSponsorships??[])if(e.businessId===h.businessId)events.push({minute:e.minute,order:4,kind:'training-debit',amount:e.tuitionOre,ref:e.ref});
 for(const a of w.businessEquipment??[])if(a.businessId===h.businessId){
  events.push({minute:a.minute,order:4,kind:'equipment-debit',ref:a.assetId,amount:a.costOre});
  const days=Math.min(a.usefulLifeDays,Math.floor(((closure?.minute??w.minute)-a.minute)/1440));
  let previous=0;
  for(let day=1;day<=days;day++){
   const total=Number(BigInt(a.costOre)*BigInt(day)/BigInt(a.usefulLifeDays)),amount=total-previous;
   if(amount)events.push({minute:a.minute+day*1440,order:2,kind:'equipment-depreciation',ref:a.assetId,amount});
   previous=total;
  }
 }
 for(const e of w.equipmentMaintenance??[])if(e.businessId===h.businessId)events.push({minute:e.minute,order:4,kind:'equipment-maintenance',assetId:e.assetId,ref:e.ref,amount:e.costOre});
 const tax=w.businessTaxPolicy;
 if(tax?.businessIds.includes(h.businessId))for(let minute=(Math.floor(origin/10080)+1)*10080;minute<=(closure?.minute??w.minute);minute+=10080)events.push({minute,order:2.5,kind:'business-tax-checkpoint',rateBps:tax.rateBps});
 const {businessTaxPaidOre,businessTaxTargetOre,educationGrantOre,educationTuitionOre,educationExpenseOre,maintenanceExpenseOre,equipmentInvestmentOre,depreciationOre,equipmentBookValueOre,trainingExpenseOre,formationCostOre,liquidation,estateReceiptsOre,receiptsOre,payoutOre,reservedPayoutOre,acquired,reservedWageOre,earnedWageOre,paidWageOre,materialReservedOre,materialPaidOre,wholesaleReceiptsOre,consumedUnits,balanceOre,assessedOre,paidOre,arrearsOre,availableOre,freightReservedOre,freightPaidOre,freightReceivedOre,contributedCapitalOre,distributableOre,dividendsPaidOre,loanPrincipalOre,loanInterestPaidOre,loanPrincipalPaidOre,loanReceivedOre}=replayOperatingCash(h,events);
 const production=h.products?.map(p=>productState(w,h,p));
 return {...(businessTaxPaidOre!==undefined?{businessTaxPaidOre,businessTaxTargetOre}:{}),...(educationGrantOre!==undefined?{educationGrantOre}:{}),...(educationTuitionOre!==undefined?{educationTuitionOre}:{}),...(educationExpenseOre!==undefined?{educationExpenseOre}:{}),...(maintenanceExpenseOre!==undefined?{maintenanceExpenseOre}:{}),...(equipmentInvestmentOre!==undefined?{equipmentInvestmentOre,depreciationOre,equipmentBookValueOre}:{}),...(trainingExpenseOre!==undefined?{trainingExpenseOre}:{}),...(formationCostOre!==undefined?{formationCostOre}:{}),...(estateReceiptsOre!==undefined?{estateReceiptsOre}:{}),...(liquidation?{liquidation}:{}), ...(production?{production}:{}),...(h.materialInputs||production?.some(p=>p.wholesaleSold!==undefined)?{materials:{reservedOre:materialReservedOre,paidOre:materialPaidOre,consumedUnits,wholesaleReceiptsOre}}:{}),openingCashOre:h.openingCashOre,...(contributedCapitalOre!==undefined?{contributedCapitalOre,distributableOre,dividendsPaidOre}:{}),receiptsOre,payoutOre,reservedPayoutOre,balanceOre,availableOre,acquired,...(loanPrincipalOre!==undefined?{financing:{loanPrincipalOre,loanInterestPaidOre,loanPrincipalPaidOre,loanReceivedOre}}:{}),...(w.freight?{freight:{reservedOre:freightReservedOre,paidOre:freightPaidOre,receivedOre:freightReceivedOre}}:{}),...(h.employmentEvents?{payroll:{reservedWageOre,earnedWageOre,paidWageOre,unpaidWageOre:earnedWageOre-paidWageOre,unearnedReservedOre:reservedWageOre-earnedWageOre+paidWageOre}}:{}),operations:{cycles,rentAssessedOre:cycles*q.rentOre,utilitiesAssessedOre:cycles*q.utilitiesOre,otherAssessedOre:cycles*q.otherOre,assessedOre,paidOre,arrearsOre,cashReserveOre:q.cashReserveOre,netCashFlowOre:receiptsOre-payoutOre-paidOre-paidWageOre-materialPaidOre+freightReceivedOre-freightPaidOre-(loanInterestPaidOre??0)-(formationCostOre??0)-(trainingExpenseOre??0)-(educationExpenseOre??0)-(businessTaxPaidOre??0)-(equipmentInvestmentOre??0)-(maintenanceExpenseOre??0),netTradingLessAssessedOre:receiptsOre-payoutOre-assessedOre-earnedWageOre-materialPaidOre+freightReceivedOre-freightPaidOre-(loanInterestPaidOre??0)-(formationCostOre??0)-(trainingExpenseOre??0)-(educationExpenseOre??0)-(businessTaxPaidOre??0)-(depreciationOre??0)-(maintenanceExpenseOre??0),liquidity:arrearsOre>0?'arrears':availableOre===0?'constrained':'available'}};
}
function merchantState(w,e){
 const trade=merchantTrade(w,e),q=e.outfitPurchase.secondhand;
 if(!q.business)return cashReview(q.openingCashOre,trade);
 const h=businessContracts(w).find(x=>x.businessId===q.business.id);
 if(!h)throw Error('Missing business account');
 const cash=businessState(w,h,w.businessStartedMinute);
 return {...trade,businessId:h.businessId,availableOre:cash.availableOre};
}
export function businessEconomyReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const h=(s.businessContracts??[]).find(x=>x.businessId===businessId);if(!h)return null;
 const cash=businessState(s.calendar,h,s.businessStartedMinute),listings=secondhandMarketReview(s).filter(r=>h.listingIds.includes(r.eventId));
 const totals=Object.fromEntries(['openingStock','donated','sold','reserved','available'].map(k=>[k,listings.reduce((n,r)=>n+(r[k]??0),0)]));
 totals.acquired=cash.acquired;
 const inventoryOk=totals.openingStock+totals.donated+totals.acquired===totals.sold+totals.reserved+totals.available;
 const w=s.calendar,bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const acquisitions=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&l.bookingId.startsWith('["9d43-sale",')&&h.listingIds.includes(w.catalog[bookings.get(l.bookingId)?.eventId]?.outfitSale?.listingId));
 const entries=Object.entries(s.economy.accounts).flatMap(([actorId,a])=>a.entries.filter(e=>e.kind==='outfit-sale'&&h.listingIds.includes(e.listingId)).map(e=>({...e,actorId})));
 const matched=acquisitions.every(l=>{
  const q=w.catalog[bookings.get(l.bookingId).eventId].outfitSale;
  return entries.filter(e=>e.ref===l.id&&e.actorId===l.actorId&&e.listingId===q.listingId&&e.amountOre===q.payoutOre&&e.minute===l.end).length===1;
 });
 const payoutsOk=matched&&entries.length===acquisitions.length&&entries.reduce((n,e)=>n+e.amountOre,0)===cash.payoutOre;
 const employees=(s.businessEmployees??[]).filter(e=>e.businessId===businessId);
 const careerJobIds=new Set(businessCareerJobs(s,businessId).map(j=>j.id));
 for(const id of s.businessCareer?.actorIds??[])if(s.career.hires.some(h=>h.actorId===id&&careerJobIds.has(h.jobId)))employees.push({actorId:id,businessId});
 const payrollOk=!cash.payroll||(()=>{
  const jobs=new Map(h.employmentEvents.map(j=>[j.eventId,j])),legs=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&jobs.has(bookings.get(l.bookingId)?.eventId));
  const ledgers=employees.map(e=>s.economy.accounts[e.actorId]),dueBy=minute=>Math.ceil(minute/10080)*10080;
  let earned=0,paid=0;
  const matched=legs.every(l=>{
   const j=jobs.get(bookings.get(l.bookingId).eventId),a=s.economy.accounts[l.actorId],amount=Math.floor(employmentWageAt(w,j.eventId,l.actorId,JSON.parse(l.bookingId)[2],j.wageOrePerHour)*j.durationMinutes/60);
   earned+=amount;if(dueBy(l.end)<=w.minute)paid+=amount;
   return employees.some(e=>e.actorId===l.actorId)&&a?.entries.filter(e=>e.ref===l.bookingId).length===1&&a.entries.some(e=>e.kind==='wage-earned'&&e.ref===l.bookingId&&e.amountOre===amount&&e.minute===l.end);
  });
  // An actor can have wages from several employers in the same weekly
  // payment. Reconcile the whole personal payment once per payday, then
  // attribute only this employer's actual completed work.
  const valid=ledgers.every(l=>{
   const wages=l.entries.filter(e=>e.kind==='wage-earned'),payments=l.entries.filter(e=>e.kind==='payroll'),weeks=new Map();
   if(wages.some(e=>!int(e.amountOre)||!int(e.minute)||e.minute>w.minute||typeof e.ref!=='string'||l.entries.filter(x=>x.ref===e.ref).length!==1))return false;
   for(const e of wages){const d=dueBy(e.minute);if(d<=w.minute)weeks.set(d,(weeks.get(d)??0)+e.amountOre);}
   return payments.length===weeks.size&&payments.every(e=>weeks.get(e.minute)===e.amountOre&&payments.filter(x=>x.minute===e.minute).length===1)&&wages.reduce((n,e)=>n+e.amountOre,0)===l.earnedOre&&payments.reduce((n,e)=>n+e.amountOre,0)===l.paidWagesOre&&l.earnedOre-l.paidWagesOre===l.unpaidOre;
  });
  return matched&&valid&&earned===cash.payroll.earnedWageOre&&paid===cash.payroll.paidWageOre&&earned-paid===cash.payroll.unpaidWageOre;
 })();
 return {synthetic:true,businessId,placeId:h.placeId,listingIds:[...h.listingIds],...cash,netTradingCashOre:cash.receiptsOre-cash.payoutOre,inventory:totals,inventoryOk,payoutsOk,...(cash.payroll?{payrollOk,employeeIds:employees.map(e=>e.actorId)}:{}),ok:inventoryOk&&payoutsOk&&payrollOk,scope:h.operations?(cash.payroll?'trading cash, fixed expenses and funded ordinary payroll; no inventory valuation':'trading cash and assessed fixed operating expenses; no inventory valuation or payroll'):'shared trading cash before operating expenses; no duplicate listing cash'};

}
function acquiredStock(w,e){return merchantListing(e)?merchantState(w,e).acquired:0;}
function outfitPurchase(e,p){
 const q=e?.outfitPurchase,shop=p?.wardrobePolicy?.shopping;
 return !!shop&&e?.kind==='outfit-purchase'&&q?.synthetic===true&&p.wardrobePolicy.acceptedKinds.includes(q.kind)&&int(q.count)&&q.count>=1&&q.count<=10&&int(e.priceOre)&&e.priceOre>0&&int(e.durationMinutes)&&e.durationMinutes>=10&&e.durationMinutes<=90&&shop.eventIds.includes(e.id)&&(q.secondhand===undefined||usedListing(e)&&!!shop.secondhand&&q.secondhand.conditionPercent>=shop.secondhand.minimumConditionPercent&&Math.floor(p.wardrobePolicy.lifecycle.maximumCondition*q.secondhand.conditionPercent/100)>=1);
}
function outfitOwned(v,k){return v.clean[k]+v.dirty.filter(x=>x.kind===k).length+(v.worn===k?1:0);}
// 9D-41: optional condition ledger. Wear is elapsed time in a worn outfit;
// retirement occurs only after a completed change, preserving current clothing.
function wornCondition(v,minute){
 return Math.max(0,v.life.wornCondition-Math.ceil(Math.max(0,minute-v.life.wornSince)/v.life.policy.minutesPerWearUnit));
}
function repairDefinition(e,p){
 const life=p?.wardrobePolicy?.lifecycle,q=e?.outfitRepair;
 return !!life&&e?.kind==='outfit-repair'&&q?.synthetic===true&&p.wardrobePolicy.acceptedKinds.includes(q.kind)&&life.repairEventIds.includes(e.id)&&e.priceOre===0&&int(e.durationMinutes)&&e.durationMinutes>=10&&e.durationMinutes<=90;
}
function repairIndex(v,k){
 const values=v.life.clean[k];let best=-1;
 for(let i=0;i<values.length;i++)if(values[i]<=v.life.policy.repairThreshold&&(best<0||values[i]<values[best]))best=i;
 return best;
}
function wardrobeStates(s,ids){
 const w=s.calendar,states=new Map(),bookings=new Map(w.bookings.map(b=>[b.id,b]));
 for(const id of ids){
  const p=s.profiles[id],q=p?.wardrobePolicy;if(!q)continue;
  const origin=p.wardrobe.startedMinute;
  if(w.archive&&w.archive.throughMinute>origin)throw Error('Restore wardrobe history');
  states.set(id,{clean:{...q.openingClean},worn:q.openingWorn,dirty:[],changes:0,washed:0,purchased:0,purchasedUsed:0,donated:0,sold:0,...(q.lifecycle?{life:{policy:q.lifecycle,clean:Object.fromEntries(outfitKinds.map(k=>[k,Array(q.openingClean[k]).fill(q.lifecycle.maximumCondition)])),wornCondition:q.lifecycle.openingWornCondition,wornSince:origin,retired:0,retiredChanges:[],repairs:0}}:{})});
 }
 const events=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&(states.has(l.actorId)&&(l.bookingId.startsWith('["9d38-care",')||l.bookingId.startsWith('["9d40-outfit",')||l.bookingId.startsWith('["9d41-repair",')||l.bookingId.startsWith('["9d42-donation",')||l.bookingId.startsWith('["9d43-sale",'))||l.bookingId.startsWith('["9d35-chore",'))).sort((a,b)=>a.end-b.end||cmp(a.id,b.id));
 for(const l of events){
  const b=bookings.get(l.bookingId),e=w.catalog[b?.eventId];if(!e)throw Error('Missing wardrobe event');
  if(l.bookingId.startsWith('["9d40-outfit",')){
   const p=s.profiles[l.actorId],v=states.get(l.actorId),q=e.outfitPurchase,shop=p.wardrobePolicy.shopping;
   if(!outfitPurchase(e,p)||l.priceOre!==e.priceOre||e.placeId===w.agents[l.actorId].homeId||outfitOwned(v,q.kind)+q.count>shop.targetOwned[q.kind]||outfitKinds.reduce((n,k)=>n+outfitOwned(v,k),0)+q.count>shop.maxOwned)throw Error('Invalid completed outfit purchase');
   v.clean[q.kind]+=q.count;v.purchased+=q.count;
   if(q.secondhand!==undefined){
    if(w.archive||usedCommitted(w,e.id)>q.secondhand.stock+donatedStock(w,e.id)+acquiredStock(w,e))throw Error('Secondhand stock cannot be reconciled');
    v.purchasedUsed+=q.count;
   }
   if(v.life)v.life.clean[q.kind].push(...Array(q.count).fill(q.secondhand?Math.floor(v.life.policy.maximumCondition*q.secondhand.conditionPercent/100):v.life.policy.maximumCondition));
  }else if(l.bookingId.startsWith('["9d43-sale",')){
   const p=s.profiles[l.actorId],v=states.get(l.actorId),target=saleDefinition(w,e,p),policy=p.wardrobePolicy.sale;
   if(!target||!v.life||e.placeId===w.agents[l.actorId].homeId||l.priceOre!==0)throw Error('Invalid completed outfit sale');
   const k=target.outfitPurchase.kind,i=donationIndex(v,target);
   if(i<0||outfitOwned(v,k)<=policy.minRetained[k])throw Error('Sale exceeds accepted surplus or condition');
   v.life.clean[k].splice(i,1);v.clean[k]--;v.sold++;
  }else if(l.bookingId.startsWith('["9d42-donation",')){
   const p=s.profiles[l.actorId],v=states.get(l.actorId),target=donationDefinition(w,e,p),policy=p.wardrobePolicy.donation;
   if(!target||!v.life||e.placeId===w.agents[l.actorId].homeId||l.priceOre!==0)throw Error('Invalid completed outfit donation');
   const k=target.outfitPurchase.kind,i=donationIndex(v,target);
   if(i<0||outfitOwned(v,k)<=policy.minRetained[k])throw Error('Donation exceeds accepted surplus or condition');
   v.life.clean[k].splice(i,1);v.clean[k]--;v.donated++;
  }else if(l.bookingId.startsWith('["9d38-care",')&&e.personalCare?.task==='clothes'){
   const id=l.actorId,p=s.profiles[id],v=states.get(id),k=e.personalCare.outfitKind;
   if(!v||!careDefinition(e)||!p.personalCarePolicy.eventIds.includes(e.id)||!p.wardrobePolicy.acceptedKinds.includes(k)||v.clean[k]<1)throw Error('Invalid completed outfit change');
   v.clean[k]--;
   if(v.life){
    const remaining=wornCondition(v,l.end),values=v.life.clean[k],index=values.indexOf(Math.max(...values));
    if(index<0||values[index]<=0)throw Error('Invalid clean outfit condition');
    if(remaining===0){v.life.retired++;v.life.retiredChanges.push(l.id);}
    else v.dirty.push({kind:v.worn,minute:l.end,condition:remaining});
    v.life.wornCondition=values.splice(index,1)[0];v.life.wornSince=l.end;
   }else v.dirty.push({kind:v.worn,minute:l.end});
   v.worn=k;v.changes++;
  }else if(l.bookingId.startsWith('["9d41-repair",')){
   const p=s.profiles[l.actorId],v=states.get(l.actorId);
   if(!v?.life||!repairDefinition(e,p)||e.placeId!==w.agents[l.actorId].homeId)throw Error('Invalid completed outfit repair');
   const k=e.outfitRepair.kind,i=repairIndex(v,k);
   if(i<0)throw Error('Repair requires a worn clean outfit');
   v.life.clean[k][i]=Math.min(v.life.policy.maximumCondition,v.life.clean[k][i]+v.life.policy.repairGain);v.life.repairs++;
  }else if(l.bookingId.startsWith('["9d35-chore",')&&laundryDefinition(e)){
   const h=wardrobeHousehold(s,l.actorId);
   if(!h||JSON.parse(l.bookingId)[2]!==h.householdId||!h.chores?.needs||e.placeId!==h.homeId)continue;
   // Only garments dirty before the wash started can be included.
   const available=h.members.flatMap(id=>{
    const p=s.profiles[id],v=states.get(id);
    return v&&p.wardrobePolicy.laundryEventIds.includes(e.id)?v.dirty.filter(x=>x.minute<=l.start).map(x=>({id,x})):[];
   }).sort((a,b)=>a.x.minute-b.x.minute||cmp(a.id,b.id)||cmp(a.x.kind,b.x.kind));
   for(const {id,x} of available.slice(0,e.householdChore.wardrobeLaundry.capacity)){
    const v=states.get(id);v.dirty.splice(v.dirty.indexOf(x),1);v.clean[x.kind]++;v.washed++;
    if(v.life)v.life.clean[x.kind].push(x.condition);
   }
  }
 }
 return states;
}
function wardrobeState(s,id){
 const h=wardrobeHousehold(s,id);
 return wardrobeStates(s,h?.members??[id]).get(id);
}
export function wardrobeReview(s,id){
 validate(s);const p=s.profiles[id];if(!p?.wardrobePolicy)return null;
 validateWardrobe(p,s.calendar.minute);
 const v=wardrobeState(s,id),dirty=Object.fromEntries(outfitKinds.map(k=>[k,v.dirty.filter(x=>x.kind===k).length]));
 return {synthetic:true,actorId:id,clean:v.clean,worn:v.worn,dirty,changes:v.changes,washed:v.washed,totalOwned:Object.values(v.clean).reduce((n,x)=>n+x,0)+v.dirty.length+1,...(v.life?{lifecycle:{maximumCondition:v.life.policy.maximumCondition,cleanCondition:structuredClone(v.life.clean),wornCondition:wornCondition(v,s.calendar.minute),dirtyCondition:v.dirty.map(x=>({kind:x.kind,condition:x.condition})),retired:v.life.retired,repairs:v.life.repairs}}:{})};
}
function validatePersonalCare(p,now,initial=false){
 const q=p.personalCarePolicy;
 if(q===undefined){if(p.personalCare!==undefined)throw Error('Personal care without policy');return;}
 if(q?.synthetic!==true||!Array.isArray(q.eventIds)||q.eventIds.length>30||new Set(q.eventIds).size!==q.eventIds.length||!q.eventIds.every(x=>typeof x==='string'&&x.trim())||!['openingNeed','increasePer120Minutes','threshold','relief','openingSupplies','unitsPerUse'].every(k=>q[k]&&Object.keys(q[k]).length===careTasks.length&&careTasks.every(t=>own(q[k],t)&&int(q[k][t])&&q[k][t]<=100000))||careTasks.some(t=>q.threshold[t]===0||q.relief[t]===0)||!int(q.maxDailyMinutes)||q.maxDailyMinutes>180)throw Error('Invalid personal care policy');
 if(initial)p.personalCare={startedMinute:now,policy:structuredClone(q)};
 if(!p.personalCare||!int(p.personalCare.startedMinute)||p.personalCare.startedMinute>now||JSON.stringify(p.personalCare.policy)!==JSON.stringify(q))throw Error('Invalid personal care history or changed policy');
}
function careDefinition(e){
 const q=e?.personalCare;
 return e?.kind==='personal-care'&&q?.synthetic===true&&careTasks.includes(q.task)&&['morning','evening'].includes(q.slot)&&int(q.windowStart)&&int(q.windowEnd)&&q.windowStart<q.windowEnd&&q.windowEnd<=1440&&int(e.durationMinutes)&&e.durationMinutes>=5&&e.durationMinutes<=60&&e.durationMinutes<=q.windowEnd-q.windowStart&&e.priceOre===0;
}
function personalCareState(s,id){
 const p=s.profiles[id],q=p.personalCarePolicy,w=s.calendar,origin=p.personalCare.startedMinute;
 if(w.archive&&w.archive.throughMinute>origin)throw Error('Restore personal care history');
 const need={...q.openingNeed},supplies={...q.openingSupplies},bookings=new Map(w.bookings.map(b=>[b.id,b]));
 let step=0;
 function growTo(minute){
  const next=Math.floor((minute-origin)/120);
  for(const k of careTasks){need[k]+=(next-step)*q.increasePer120Minutes[k];if(!int(need[k]))throw Error('Unsafe personal care need');}
  step=next;
 }
 const legs=w.legs.filter(l=>l.actorId===id&&l.type==='event'&&l.status!=='cancelled'&&l.bookingId.startsWith('["9d38-care",'));
 for(const l of legs.filter(l=>l.status==='completed').sort((a,b)=>a.end-b.end||cmp(a.id,b.id))){
  const e=w.catalog[bookings.get(l.bookingId)?.eventId];
  if(!careDefinition(e)||!q.eventIds.includes(e.id)||e.placeId!==w.agents[id].homeId||l.end> w.minute||l.end<origin)throw Error('Invalid completed personal care');
  growTo(l.end);
  const k=e.personalCare.task;
  if(supplies[k]<q.unitsPerUse[k])throw Error('Insufficient personal care supplies');
  supplies[k]-=q.unitsPerUse[k];need[k]=Math.max(0,need[k]-q.relief[k]);
 }
 growTo(w.minute);
 if(p.wardrobePolicy)supplies.clothes=Object.values(wardrobeState(s,id).clean).reduce((n,x)=>n+x,0);
 return {need,supplies,legs};
}
export function personalCareReview(s,id,{week=Math.floor(s.calendar.minute/10080)}={}){
 validate(s);
 const p=s.profiles[id];if(!p?.personalCarePolicy)return null;
 validatePersonalCare(p,s.calendar.minute);
 if(!int(week)||!int((week+1)*10080))throw Error('Invalid personal care week');
 const q=p.personalCarePolicy,v=personalCareState(s,id),from=week*10080,to=from+10080,legs=v.legs.filter(l=>l.start>=from&&l.start<to);
 return {synthetic:true,actorId:id,week,asOfMinute:s.calendar.minute,tasks:careTasks.map(task=>({task,needUnits:v.need[task],threshold:q.threshold[task],supplies:v.supplies[task],due:v.need[task]>=q.threshold[task],suppliesAvailable:task==='clothes'&&p.wardrobePolicy?p.wardrobePolicy.acceptedKinds.some(k=>wardrobeState(s,id).clean[k]>0):v.supplies[task]>=q.unitsPerUse[task]})),completedMinutes:legs.filter(l=>l.status==='completed').reduce((n,l)=>n+l.end-l.start,0),reservedMinutes:legs.filter(l=>['pending','active'].includes(l.status)).reduce((n,l)=>n+l.end-l.start,0),completedRoutines:legs.filter(l=>l.status==='completed').length,scope:'synthetic personal routine needs, not medical assessment'};
}
function planPersonalCare(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440;
 for(const id of Object.keys(s.profiles).sort(cmp)){
  const p=s.profiles[id],q=p.personalCarePolicy,w=s.calendar,a=w.agents[id];
  if(!q||a.placeId!==a.homeId||p.needs.hunger>=65||p.needs.fatigue>=80||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  const v=personalCareState(s,id),used=v.legs.filter(l=>l.start>=base&&l.start<base+1440).reduce((n,l)=>n+l.end-l.start,0),job=p.economyPolicy?.work;
  const candidates=[];
  for(const eventId of q.eventIds){
   const e=w.catalog[eventId];if(!careDefinition(e)||e.placeId!==a.homeId)continue;
   const m=e.personalCare,k=m.task,start=Math.max(now,base+m.windowStart,e.startMinute??0),end=start+e.durationMinutes,bookingId=JSON.stringify(['9d38-care',day,id,k,m.slot]);
   if(k==='clothes'&&p.wardrobePolicy&&(!p.wardrobePolicy.acceptedKinds.includes(m.outfitKind)||!wardrobeState(s,id).clean[m.outfitKind]))continue;
   if(v.need[k]<q.threshold[k]||v.supplies[k]<q.unitsPerUse[k]||used+e.durationMinutes>q.maxDailyMinutes||end>Math.min(now+limit,base+m.windowEnd)||e.endMinute!=null&&end>e.endMinute||w.bookings.some(b=>b.id===bookingId)||w.archive?.bookingIds.includes(bookingId)||job&&job.weekdays.includes(day%7)&&start<base+job.endMinute&&end>base+job.startMinute)continue;
   candidates.push({e,start,bookingId,priority:v.need[k]-q.threshold[k]});
  }
  candidates.sort((a,b)=>a.start-b.start||b.priority-a.priority||cmp(a.e.id,b.e.id));
  for(const {e,start,bookingId} of candidates){
   const r=reserve(w,{bookingId,eventId:e.id,start,members:[id],accepted:[id]});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
function outfitShoppingLegs(s,id,week){
 return s.calendar.legs.filter(l=>l.actorId===id&&l.status!=='cancelled'&&l.start>=week*10080&&l.start<(week+1)*10080&&l.bookingId.startsWith('["9d40-outfit",'));
}
export function wardrobeShoppingReview(s,id,{week=Math.floor(s.calendar.minute/10080)}={}){
 validate(s);const p=s.profiles[id],shop=p?.wardrobePolicy?.shopping;
 if(!shop)return null;
 if(!int(week)||!int((week+1)*10080)||s.calendar.archive&&week*10080<s.calendar.archive.throughMinute)throw Error('Invalid or archived wardrobe week');
 validateWardrobe(p,s.calendar.minute);
 const legs=outfitShoppingLegs(s,id,week),spentOre=legs.filter(l=>['active','completed'].includes(l.status)).reduce((n,l)=>n+l.priceOre,0),reservedOre=legs.filter(l=>l.status==='pending').reduce((n,l)=>n+l.priceOre,0),v=wardrobeState(s,id);
 return {synthetic:true,actorId:id,week,weeklyBudgetOre:shop.weeklyBudgetOre,spentOre,reservedOre,remainingOre:shop.weeklyBudgetOre-spentOre-reservedOre,completedPurchases:legs.filter(l=>l.type==='event'&&l.status==='completed').length,purchasedOutfits:v.purchased,...(shop.secondhand?{purchasedUsedOutfits:v.purchasedUsed}:{}),ownedByKind:Object.fromEntries(outfitKinds.map(k=>[k,outfitOwned(v,k)])),targetOwned:{...shop.targetOwned}};
}
export function secondhandMarketReview(s){
 validate(s);
 if(s.calendar.archive)throw Error('Restore secondhand market history');
 return Object.values(s.calendar.catalog).filter(e=>e.kind==='outfit-purchase'&&usedListing(e)).sort((a,b)=>cmp(a.id,b.id)).map(e=>{
  const q=e.outfitPurchase.secondhand,committed=usedCommitted(s.calendar,e.id);
  const donated=donatedStock(s.calendar,e.id);
  const acquired=acquiredStock(s.calendar,e);
  if(committed>q.stock+donated+acquired)throw Error('Secondhand stock exceeded');
  const ids=new Set(s.calendar.bookings.filter(b=>b.eventId===e.id).map(b=>b.id));
  const sold=s.calendar.legs.filter(l=>l.type==='event'&&l.status==='completed'&&ids.has(l.bookingId)).length*e.outfitPurchase.count;
  return {eventId:e.id,placeId:e.placeId,kind:e.outfitPurchase.kind,conditionPercent:q.conditionPercent,priceOre:e.priceOre,referencePriceOre:q.referencePriceOre,openingStock:q.stock,...(q.acceptsDonations?{donated}:{}),sold,reserved:committed-sold,available:q.stock+donated+acquired-committed,...(merchantListing(e)?{merchant:merchantState(s.calendar,e)}:{})};
 });
}
function planOutfitShopping(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440,week=Math.floor(now/10080);
 for(const id of Object.keys(s.profiles).sort(cmp)){
  const p=s.profiles[id],shop=p.wardrobePolicy?.shopping,w=s.calendar,a=w.agents[id],job=p.economyPolicy?.work;
  if(!shop||a.placeId!==a.homeId||p.needs.hunger>=65||p.needs.fatigue>=75||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status))||w.archive&&week*10080<w.archive.throughMinute)continue;
  const v=wardrobeState(s,id),owned=outfitKinds.reduce((n,k)=>n+outfitOwned(v,k),0),used=outfitShoppingLegs(s,id,week).reduce((n,l)=>n+l.priceOre,0),options=[];
  for(const eventId of shop.eventIds){
   const e=w.catalog[eventId];if(!outfitPurchase(e,p)||e.placeId===a.homeId||businessWindDownAt(w,e.outfitPurchase?.secondhand?.business?.id))continue;
   const q=e.outfitPurchase,deficit=shop.targetOwned[q.kind]-outfitOwned(v,q.kind);
   if(q.count>deficit||owned+q.count>shop.maxOwned||q.secondhand&&(w.archive||usedCommitted(w,e.id)+q.count>q.secondhand.stock+donatedStock(w,e.id)+acquiredStock(w,e)))continue;
   const out=route(w,a,a.homeId,e.placeId),back=route(w,a,e.placeId,a.homeId);if(!out||!back)continue;
   const start=Math.max(now+out.minutes,e.startMinute??0),end=start+e.durationMinutes,finish=end+back.minutes,total=e.priceOre+out.costOre+back.costOre;
   if(finish>Math.min(now+limit,base+1440)||e.endMinute!=null&&end>e.endMinute||job&&job.weekdays.includes(day%7)&&start-out.minutes<base+job.endMinute&&finish>base+job.startMinute||!int(total)||total>shop.maxTripOre||total>shop.weeklyBudgetOre-used||!canSpendDiscretionary(s,id,total))continue;
   options.push({e,start,out,back,total,deficit,usedPreference:shop.secondhand?.preferUsed&&q.secondhand?1:0});
  }
  options.sort((a,b)=>b.deficit-a.deficit||b.usedPreference-a.usedPreference||a.total-b.total||cmp(a.e.id,b.e.id));
  for(const {e,start,out,back} of options){
   const r=reserve(w,{bookingId:JSON.stringify(['9d40-outfit',now,id,e.id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:{outRoute:out.id,returnRoute:back.id}}});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
export function wardrobeDonationReview(s,id){
 validate(s);const p=s.profiles[id];if(!p?.wardrobePolicy?.donation)return null;
 validateWardrobe(p,s.calendar.minute);const v=wardrobeState(s,id),legs=s.calendar.legs.filter(l=>l.actorId===id&&l.status!=='cancelled'&&l.bookingId.startsWith('["9d42-donation",'));
 return {synthetic:true,actorId:id,donatedOutfits:v.donated,travelSpentOre:legs.filter(l=>['active','completed'].includes(l.status)).reduce((n,l)=>n+l.priceOre,0),reservedOre:legs.filter(l=>l.status==='pending').reduce((n,l)=>n+l.priceOre,0)};
}
function planOutfitDonations(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440,week=Math.floor(now/10080);
 for(const id of Object.keys(s.profiles).sort(cmp)){
  const p=s.profiles[id],policy=p.wardrobePolicy?.donation,w=s.calendar,a=w.agents[id],job=p.economyPolicy?.work;
  if(!policy||w.archive||a.placeId!==a.homeId||p.needs.hunger>=65||p.needs.fatigue>=75||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  const count=w.legs.filter(l=>l.actorId===id&&l.type==='event'&&l.status!=='cancelled'&&l.start>=week*10080&&l.bookingId.startsWith('["9d42-donation",')).length;
  if(count>=policy.maxWeeklyDonations)continue;
  const v=wardrobeState(s,id),options=[];
  for(const eventId of policy.eventIds){
   const e=w.catalog[eventId],target=donationDefinition(w,e,p);if(!target||e.placeId===a.homeId||businessWindDownAt(w,target.outfitPurchase?.secondhand?.business?.id))continue;
   const k=target.outfitPurchase.kind;
   if(outfitOwned(v,k)<=policy.minRetained[k]||donationIndex(v,target)<0)continue;
   const out=route(w,a,a.homeId,e.placeId),back=route(w,a,e.placeId,a.homeId);if(!out||!back)continue;
   const start=Math.max(now+out.minutes,e.startMinute??0),end=start+e.durationMinutes,finish=end+back.minutes,total=out.costOre+back.costOre;
   if(finish>Math.min(now+limit,base+1440)||e.endMinute!=null&&end>e.endMinute||job&&job.weekdays.includes(day%7)&&start-out.minutes<base+job.endMinute&&finish>base+job.startMinute||!int(total)||total>policy.maxTripOre||!canSpendDiscretionary(s,id,total))continue;
   options.push({e,start,out,back,total});
  }
  options.sort((a,b)=>a.total-b.total||cmp(a.e.id,b.e.id));
  for(const {e,start,out,back} of options){
   const r=reserve(w,{bookingId:JSON.stringify(['9d42-donation',now,id,e.id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:{outRoute:out.id,returnRoute:back.id}}});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
export function wardrobeSaleReview(s,id){
 validate(s);const p=s.profiles[id];if(!p?.wardrobePolicy?.sale)return null;
 validateWardrobe(p,s.calendar.minute);const v=wardrobeState(s,id),entries=s.economy.accounts[id].entries.filter(e=>e.kind==='outfit-sale');
 const legs=s.calendar.legs.filter(l=>l.actorId===id&&l.status!=='cancelled'&&l.bookingId.startsWith('["9d43-sale",'));
 return {synthetic:true,actorId:id,soldOutfits:v.sold,proceedsOre:entries.reduce((n,e)=>n+e.amountOre,0),travelSpentOre:legs.filter(l=>['active','completed'].includes(l.status)).reduce((n,l)=>n+l.priceOre,0),reservedOre:legs.filter(l=>l.status==='pending').reduce((n,l)=>n+l.priceOre,0)};
}
function planOutfitSales(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440,week=Math.floor(now/10080);
 for(const id of Object.keys(s.profiles).sort(cmp)){
  const p=s.profiles[id],policy=p.wardrobePolicy?.sale,w=s.calendar,a=w.agents[id],job=p.economyPolicy?.work;
  if(!policy||w.archive||a.placeId!==a.homeId||p.needs.hunger>=65||p.needs.fatigue>=75||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  const count=w.legs.filter(l=>l.actorId===id&&l.type==='event'&&l.status!=='cancelled'&&l.start>=week*10080&&l.bookingId.startsWith('["9d43-sale",')).length;
  if(count>=policy.maxWeeklySales)continue;
  const v=wardrobeState(s,id),options=[];
  for(const eventId of policy.eventIds){
   const e=w.catalog[eventId],target=saleDefinition(w,e,p);if(!target||e.placeId===a.homeId||businessWindDownAt(w,target.outfitPurchase?.secondhand?.business?.id)||merchantState(w,target).availableOre<e.outfitSale.payoutOre)continue;
   const k=target.outfitPurchase.kind;
   if(outfitOwned(v,k)<=policy.minRetained[k]||donationIndex(v,target)<0)continue;
   const out=route(w,a,a.homeId,e.placeId),back=route(w,a,e.placeId,a.homeId);if(!out||!back)continue;
   const start=Math.max(now+out.minutes,e.startMinute??0),end=start+e.durationMinutes,finish=end+back.minutes,total=out.costOre+back.costOre;
   if(finish>Math.min(now+limit,base+1440)||e.endMinute!=null&&end>e.endMinute||job&&job.weekdays.includes(day%7)&&start-out.minutes<base+job.endMinute&&finish>base+job.startMinute||!int(total)||total>policy.maxTripOre||total>=e.outfitSale.payoutOre||!canSpendDiscretionary(s,id,total))continue;
   options.push({e,start,out,back,total,net:e.outfitSale.payoutOre-total});
  }
  options.sort((a,b)=>b.net-a.net||cmp(a.e.id,b.e.id));
  for(const {e,start,out,back} of options){
   const r=reserve(w,{bookingId:JSON.stringify(['9d43-sale',now,id,e.id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:{outRoute:out.id,returnRoute:back.id}}});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
function planOutfitRepairs(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440;
 for(const id of Object.keys(s.profiles).sort(cmp)){
  const p=s.profiles[id],life=p.wardrobePolicy?.lifecycle,w=s.calendar,a=w.agents[id],job=p.economyPolicy?.work;
  if(!life?.repairEventIds.length||a.placeId!==a.homeId||p.needs.hunger>=65||p.needs.fatigue>=75||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  const v=wardrobeState(s,id);
  for(const eventId of [...life.repairEventIds].sort(cmp)){
   const e=w.catalog[eventId];if(!repairDefinition(e,p)||e.placeId!==a.homeId||repairIndex(v,e.outfitRepair.kind)<0)continue;
   const start=Math.max(now,e.startMinute??0),end=start+e.durationMinutes,bookingId=JSON.stringify(['9d41-repair',now,id,eventId]);
   if(end>Math.min(now+limit,base+1440)||e.endMinute!=null&&end>e.endMinute||job&&job.weekdays.includes(day%7)&&start<base+job.endMinute&&end>base+job.startMinute)continue;
   const r=reserve(w,{bookingId,eventId,start,members:[id],accepted:[id]});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
function businessFunding(s,id,e,wage){
 if(e.publicEmployment!==undefined){const j=s.career.catalog.jobs.find(j=>j.id===s.career.actors[id]?.jobId&&j.eventId===e.id),demand=j?publicServiceStaffing(s,j):null;return !!j&&s.publicFinance?.publicEmployment?.jobIds.includes(j.id)&&wage<=publicWorkHeadroom(s)&&(demand?.remainingUnits??1)>0&&(demand?.currentBlockCapacityUnits??1)>0;}
 const q=e.businessEmployment,h=(s.businessContracts??[]).find(h=>h.businessId===q?.businessId);
 const fixed=(s.businessEmployees??[]).some(a=>a.actorId===id&&a.businessId===h?.businessId&&a.work.eventId===e.id);
 const actor=s.career.actors[id],job=s.career.catalog.jobs.find(j=>j.id===actor?.jobId);
 const market=!!h&&s.businessCareer?.actorIds.includes(id)&&businessCareerJobs(s,h.businessId).some(j=>j.id===job?.id&&j.eventId===e.id);
 if(h&&businessWindDownAt(s.calendar,h.businessId))return false;
 if(h&&supplyDisruptionAt(s.calendar,h.businessId))return false;
 if(h&&q.production){const p=(s.calendar.productionResponsePolicies??[]).find(x=>x.businessId===h.businessId&&x.productId===q.production.eventId);if(p&&!productionResponseRow(s,h,p,productionUnitsAt(s.calendar,e.id,id,s.calendar.minute,q.production.units)).allowNextBlock)return false;}
 const recipe=q?.production?.freightInputs;
 if(recipe){
  if(!s.calendar.freight)return false;
  const inventory=freightInventory(s.calendar);
  if(!recipe.every(x=>(inventory.availableStock.find(r=>r.businessId===q.businessId&&r.productId===x.productId)?.units??0)>=x.units))return false;
 }
 const sourcing=(s.calendar.strategicSourcingPolicies??[]).find(p=>p.workEventId===e.id&&p.effectiveMinute<=s.calendar.minute);
 if(sourcing&&h&&(fixed||market)){
  const rows=strategicSourcingCandidates(s,sourcing,wage),chosen=rows.find(x=>x.eligible);
  observeSupplierAvailability(s,sourcing,rows);
  return chosen?{strategicSource:{productId:chosen.productId,costOre:chosen.costOre}}:false;
 }
 const input=materialTerms(s.calendar,e);
 if(input){const supplier=(s.businessContracts??[]).find(x=>x.businessId===input.supplierId),product=supplier?.products.find(p=>p.eventId===input.productId);if(!product||businessWindDownAt(s.calendar,supplier.businessId)||supplyDisruptionAt(s.calendar,supplier.businessId)||productState(s.calendar,supplier,product).available<input.units)return false;}
 return !!h&&(fixed||market)&&businessState(s.calendar,h,s.businessStartedMinute).availableOre>=wage+(input?.costOre??0);
}
// Admission is a conservative one-work-block affordability check, not
// an employment guarantee. Existing contracts are never cancelled by a
// temporary cash shortage; the actual work planner still checks every wage.
function fundedVacancies(s,job,free,record=true){
 const e=s.calendar.catalog[job.eventId],q=e.businessEmployment;
 if(e.publicEmployment!==undefined){const cost=Math.floor(job.wageOrePerHour*e.durationMinutes/60),demand=publicServiceStaffing(s,job);return cost?Math.min(free,demand?.newWorkerLimit??free,Math.floor(publicWorkHeadroom(s)/cost)):0;}
 if(!q)return free;
 const h=(s.businessContracts??[]).find(x=>x.businessId===q.businessId);
 const cash=businessState(s.calendar,h,s.businessStartedMinute);
 if(businessWindDownAt(s.calendar,h.businessId)||supplyDisruptionAt(s.calendar,h.businessId))return 0;
 const block=(j,id)=>Math.floor((id?employmentWageAt(s.calendar,j.eventId,id,s.calendar.minute,j.wageOrePerHour):j.wageOrePerHour)*s.calendar.catalog[j.eventId].durationMinutes/60)+(materialTerms(s.calendar,s.calendar.catalog[j.eventId])?.costOre??0);
 let occupied=0;
 for(const [id,a] of Object.entries(s.career.actors)){
  const j=s.career.catalog.jobs.find(j=>j.id===a.jobId);
  if(j&&s.calendar.catalog[j.eventId].businessEmployment?.businessId===q.businessId)occupied+=block(j,id);
 }
 for(const a of s.businessEmployees??[])if(a.businessId===q.businessId)occupied+=block(a.work,a.actorId);
 const offered=advertisedBusinessWage(s,job),blockCost=Math.floor(offered*e.durationMinutes/60)+(materialTerms(s.calendar,e)?.costOre??0);
 const demand=instructorStaffingDemand(s,job);
 const funded=Math.min(free,demand?.newTeacherLimit??free,Math.max(0,Math.floor((cash.availableOre-occupied)/blockCost)));
 if(record)(s.career.fundingHistory??=[]).push({day:Math.floor(s.calendar.minute/1440),jobId:job.id,businessId:q.businessId,openPositions:free,fundedPositions:funded,availableOre:cash.availableOre,existingBlockCostOre:occupied,blockCostOre:blockCost});
 return funded;
}
export function educationStaffingReview(s){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const rows=next.career.catalog.jobs.map(j=>({job:j,demand:instructorStaffingDemand(next,j)})).filter(x=>x.demand).map(({job,demand})=>({...demand,fundedNewTeachers:fundedVacancies(next,job,Math.max(0,demand.positions-demand.employed),false)}));
 return {synthetic:true,authority:'read-only',minute:next.calendar.minute,rows,scope:'Demand-limited new hires for authored single-block teaching roles. No dismissal, new institution, tuition or guaranteed attendance.'};
}
export function businessLaborReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const roles=businessCareerJobs(s,businessId);if(!roles.length)return null;
 const jobs=roles.map(j=>{
  const employed=Object.keys(s.career.actors).filter(id=>s.career.actors[id].jobId===j.id).sort(cmp);
  const history=(s.career.fundingHistory??[]).filter(x=>x.jobId===j.id);
  return {jobId:j.id,requiredCertificates:[...j.requires],employed,latestFunding:history.at(-1)??null};
 });
 return {synthetic:true,businessId,jobs,hires:s.career.hires.filter(h=>jobs.some(j=>j.jobId===h.jobId)),losses:s.career.losses.filter(h=>jobs.some(j=>j.jobId===h.jobId)),scope:'one-block admission check; actual work requires separate wage funding'};
}
export function businessSupplyReview(s){
 validate(s);initializeBusinesses(s);
 const contracts=s.businessContracts??[],w=s.calendar,bookings=new Map(w.bookings.map(b=>[b.id,b])),transfers=[];
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const e=w.catalog[bookings.get(l.bookingId)?.eventId],input=materialTerms(w,e,e?.businessEmployment?.production?.input?materialWorkRef(l):w.minute,l.bookingId);
  if(input)transfers.push({...input,bookingId:l.bookingId,status:l.status,minute:l.end});
 }
 const completed=transfers.filter(t=>t.status==='completed'),pending=transfers.filter(t=>['active','pending'].includes(t.status)),states=contracts.filter(h=>h.operations).map(h=>businessState(w,h,s.businessStartedMinute));
 const paidOre=states.reduce((n,r)=>n+(r.materials?.paidOre??0),0),receivedOre=states.reduce((n,r)=>n+(r.materials?.wholesaleReceiptsOre??0),0),reservedOre=states.reduce((n,r)=>n+(r.materials?.reservedOre??0),0),consumedUnits=states.reduce((n,r)=>n+(r.materials?.consumedUnits??0),0);
 const wholesaleUnits=states.flatMap(r=>r.production??[]).reduce((n,p)=>n+(p.wholesaleSold??0),0);
 return {synthetic:true,completed,pending,paidOre,receivedOre,reservedOre,consumedUnits,wholesaleUnits,ok:paidOre===receivedOre&&paidOre===completed.reduce((n,t)=>n+t.costOre,0)&&reservedOre===pending.reduce((n,t)=>n+t.costOre,0)&&consumedUnits===wholesaleUnits&&consumedUnits===completed.reduce((n,t)=>n+t.units,0)};
}
function productPurchaseLegs(w,id,week){
 return w.legs.filter(l=>l.actorId===id&&l.status!=='cancelled'&&l.start>=week*10080&&l.start<(week+1)*10080&&l.bookingId.startsWith('["9d48-product",'));
}
export function businessDemandReview(s,id,{week=Math.floor(s.calendar.minute/10080)}={}){
 validate(s);initializeBusinesses(s);const q=s.profiles[id]?.businessDemand;if(!q)return null;
 if(!int(week)||!int((week+1)*10080)||s.calendar.archive)throw Error('Invalid demand history');
 const legs=productPurchaseLegs(s.calendar,id,week),spentOre=legs.filter(l=>['active','completed'].includes(l.status)).reduce((n,l)=>n+l.priceOre,0),reservedOre=legs.filter(l=>l.status==='pending').reduce((n,l)=>n+l.priceOre,0);
 return {synthetic:true,actorId:id,week,spentOre,reservedOre,remainingOre:q.weeklyBudgetOre-spentOre-reservedOre,purchases:legs.filter(l=>l.type==='event'&&l.status==='completed').length};
}
function planBusinessDemand(s,limit){
 const now=s.calendar.minute,day=Math.floor(now/1440),base=day*1440,week=Math.floor(now/10080);
 for(const {actorId:id,policy:q} of s.businessCustomers??[]){
  const w=s.calendar,p=s.profiles[id],a=w.agents[id],job=p.economyPolicy.work;
  if(w.archive||a.placeId!==a.homeId||p.needs.hunger>=65||p.needs.fatigue>=75||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  const legs=productPurchaseLegs(w,id,week),used=legs.reduce((n,l)=>n+l.priceOre,0);
  if(legs.filter(l=>l.type==='event').length>=q.maxWeeklyPurchases)continue;
  const options=[];
  for(const eventId of q.eventIds){
   const h=(s.businessContracts??[]).find(h=>h.products?.some(e=>e.eventId===eventId)),product=h?.products.find(e=>e.eventId===eventId),e=w.catalog[eventId];
   if(!product||businessWindDownAt(w,h.businessId)||supplyDisruptionAt(w,h.businessId)||e.placeId===a.homeId||productState(w,h,product).available<product.units)continue;
   const out=route(w,a,a.homeId,e.placeId),back=route(w,a,e.placeId,a.homeId);if(!out||!back)continue;
   const start=Math.max(now+out.minutes,e.startMinute??0),end=start+e.durationMinutes,finish=end+back.minutes,total=retailPriceAt(w,eventId,now)+out.costOre+back.costOre;
   if(finish>Math.min(now+limit,base+1440)||e.endMinute!=null&&end>e.endMinute||job&&job.weekdays.includes(day%7)&&start-out.minutes<base+job.endMinute&&finish>base+job.startMinute||!int(total)||total>q.maxTripOre||total>q.weeklyBudgetOre-used||!canSpendDiscretionary(s,id,total))continue;
   const preference=retailChoiceScore(w,id,q,eventId,h.businessId,total,out.minutes+back.minutes);
   if(!preference.willing)continue;
   options.push({e,start,out,back,total,score:preference.score});
  }
  options.sort((a,b)=>a.score-b.score||a.total-b.total||cmp(a.e.id,b.e.id));
  for(const {e,start,out,back} of options){
   const r=reserve(w,{bookingId:JSON.stringify(['9d48-product',now,id,e.id]),eventId:e.id,start,members:[id],accepted:[id],travel:{[id]:{outRoute:out.id,returnRoute:back.id}}});
   if(r.ok){s.calendar=r.world;break;}
  }
 }
}
// 9D-50G: opt-in freight market on the existing decision clock.
function validateCarrierPricing(p){
 const nat=n=>Number.isSafeInteger(n)&&n>=0;
 if(p?.synthetic!==true||typeof p.carrierId!=='string'||!p.carrierId||!nat(p.windowDays)||p.windowDays<1||p.windowDays>90||!nat(p.minimumTrips)||p.minimumTrips<1||!['fixedShareBps','targetContributionBps','maxMarkupBps','maxAdjustmentBps'].every(k=>nat(p[k])&&p[k]<=10000))throw Error('Invalid carrier price response policy');
}
function carrierPriceResponse(s,p,baseMarkupBps){
 validateCarrierPricing(p);
 if(!int(baseMarkupBps)||baseMarkupBps>10000)throw Error('Invalid authored markup');
 const w=s.calendar,f=w.freight,h=(s.businessContracts??[]).find(x=>x.businessId===p.carrierId);
 if(!f||!h?.operations)throw Error('Missing carrier account');
 const origin=businessOrigin(w,h.businessId,s.businessStartedMinute),end=Math.floor(w.minute/1440)*1440,start=Math.max(origin,end-p.windowDays*1440);
 const plan=freightEventPlan(w,f),completed=plan.wages.filter(x=>x.businessId===p.carrierId&&x.minute>start&&x.minute<=end);
 let revenueOre=0,directCostOre=0;
 for(const wage of completed){
  const id=JSON.parse(wage.bookingId)[1],q=f.accepted.find(x=>x.demandId===id)?.quote;
  if(!q||q.carrierId!==p.carrierId||q.wageOre!==wage.amountOre)throw Error('Missing completed carrier quote');
  revenueOre+=q.freightOre;directCostOre+=q.carrierReserveOre;
 }
 const cycles=Math.max(0,Math.floor((Math.floor(end/1440)-Math.floor(origin/1440))/h.operations.cycleDays)-Math.floor((Math.floor(start/1440)-Math.floor(origin/1440))/h.operations.cycleDays));
 const fixedOre=Math.ceil(cycles*(h.operations.rentOre+h.operations.utilitiesOre+h.operations.otherOre)*p.fixedShareBps/10000);
 const numerator=fixedOre*10000;
 if(![revenueOre,directCostOre,fixedOre,numerator].every(int))throw Error('Unsafe carrier price evidence');
 const breakEvenMarkupBps=directCostOre?Math.ceil(numerator/directCostOre):null;
 const enough=completed.length>=p.minimumTrips&&directCostOre>0;
 const desired=enough?breakEvenMarkupBps+p.targetContributionBps:baseMarkupBps;
 const markupBps=enough?Math.min(p.maxMarkupBps,baseMarkupBps+p.maxAdjustmentBps,Math.max(0,baseMarkupBps-p.maxAdjustmentBps,desired)):baseMarkupBps;
 return {synthetic:true,carrierId:p.carrierId,minute:w.minute,windowStart:start,windowEnd:end,completedTrips:completed.length,revenueOre,directCostOre,fixedOre,operatingResultOre:revenueOre-directCostOre-fixedOre,breakEvenMarkupBps,baseMarkupBps,markupBps,reason:enough?'completed-trip-cost-response':'insufficient-completed-trips'};
}
function validateCarrierCapacity(p){
 if(p?.synthetic!==true||typeof p.carrierId!=='string'||!p.carrierId||!int(p.windowDays)||p.windowDays<1||p.windowDays>90||!int(p.minTrips)||!int(p.baseTrips)||!int(p.maxTrips)||p.minTrips<1||p.minTrips>p.baseTrips||p.baseTrips>p.maxTrips||p.maxTrips>100||!int(p.expandBps)||!int(p.reduceBps)||p.reduceBps>=p.expandBps||p.expandBps>10000||!int(p.minimumCashOre))throw Error('Invalid carrier capacity policy');
}
function carrierCapacityResponse(s,p){
 validateCarrierCapacity(p);
 const w=s.calendar,f=w.freight,h=(s.businessContracts??[]).find(x=>x.businessId===p.carrierId);
 if(!h?.operations)throw Error('Missing carrier capacity account');
 const end=Math.floor(w.minute/1440)*1440,start=Math.max(businessOrigin(w,h.businessId,s.businessStartedMinute),end-p.windowDays*1440);
 const plan=freightEventPlan(w,f),done=plan.wages.filter(x=>x.businessId===p.carrierId&&x.minute>start&&x.minute<=end);
 const priorOffers=f.offers.filter(o=>o.contract.carrierId===p.carrierId&&o.contract.departMinute>=start&&o.contract.departMinute<end);
 const days=new Map();
 for(const o of priorOffers){
  const day=Math.floor(o.contract.departMinute/1440),slots=days.get(day)??new Set();
  slots.add(JSON.stringify([o.contract.driverId,o.contract.departMinute]));days.set(day,slots);
 }
 const offeredBaselineTrips=[...days.values()].reduce((n,x)=>n+Math.min(x.size,p.baseTrips),0);
 let revenueOre=0,directCostOre=0,completedTrips=0;
 for(const wage of done){
  const id=JSON.parse(wage.bookingId)[1],c=f.contracts.find(x=>x.shipmentId===id),q=f.accepted.find(x=>x.demandId===id)?.quote;
  if(!c||!q)throw Error('Missing capacity history');
  if(c.departMinute<start||c.departMinute>=end)continue;
  completedTrips++;revenueOre+=q.freightOre;directCostOre+=q.carrierReserveOre;
 }
 const cycles=Math.max(0,Math.floor((Math.floor(end/1440)-Math.floor(businessOrigin(w,h.businessId,s.businessStartedMinute)/1440))/h.operations.cycleDays)-Math.floor((Math.floor(start/1440)-Math.floor(businessOrigin(w,h.businessId,s.businessStartedMinute)/1440))/h.operations.cycleDays));
 const fixedOre=cycles*(h.operations.rentOre+h.operations.utilitiesOre+h.operations.otherOre),resultOre=revenueOre-directCostOre-fixedOre;
 const cash=businessState(w,h,s.businessStartedMinute).availableOre;
 if(![offeredBaselineTrips,completedTrips,completedTrips*10000,revenueOre,directCostOre,fixedOre,cash].every(int))throw Error('Unsafe capacity evidence');
 const utilizationBps=offeredBaselineTrips?Math.min(10000,Math.floor(completedTrips*10000/offeredBaselineTrips)):null;
 const reason=utilizationBps===null?'insufficient-offer-history':resultOre<0||utilizationBps<=p.reduceBps?'reduce':utilizationBps>=p.expandBps&&resultOre>0&&cash>=p.minimumCashOre?'expand':'maintain';
 const tripLimit=reason==='expand'?Math.min(p.maxTrips,p.baseTrips+1):reason==='reduce'?Math.max(p.minTrips,p.baseTrips-1):p.baseTrips;
 const day=Math.floor(w.minute/1440),reservedTrips=f.contracts.filter(c=>c.carrierId===p.carrierId&&Math.floor(c.departMinute/1440)===day).length;
 return {carrierId:p.carrierId,windowStart:start,windowEnd:end,offeredBaselineTrips,completedTrips,utilizationBps,revenueOre,directCostOre,fixedOre,resultOre,availableOre:cash,tripLimit,reservedTrips,remainingTrips:Math.max(0,tripLimit-reservedTrips),reason};
}
function validateCarrierInvestment(p){
 if(p?.synthetic!==true||typeof p.carrierId!=='string'||!p.carrierId||typeof p.assetId!=='string'||!p.assetId||!int(p.costOre)||p.costOre<1||p.costOre>1000000000||!int(p.usefulLifeDays)||p.usefulLifeDays<1||p.usefulLifeDays>3650||!int(p.protectedOre)||!int(p.maxPaybackDays)||p.maxPaybackDays<1||p.maxPaybackDays>p.usefulLifeDays)throw Error('Invalid carrier investment policy');
}
function carrierInvestmentDecision(s,p,capacity){
 validateCarrierInvestment(p);
 const w=s.calendar,f=w.freight,h=s.businessContracts.find(h=>h.businessId===p.carrierId);
 const policy=f.carrierCapacity.find(x=>x.carrierId===p.carrierId);
 if(!h?.operations||!policy)throw Error('Missing carrier investment capacity contract');
 const asset=(w.businessEquipment??[]).find(x=>x.assetId===p.assetId);
 if(asset&&(asset.businessId!==p.carrierId||asset.costOre!==p.costOre||asset.usefulLifeDays!==p.usefulLifeDays||asset.name!=='Transport capacity '+p.assetId))throw Error('Carrier asset contract mismatch');
 const active=!!asset&&asset.minute<=w.minute&&w.minute<asset.minute+asset.usefulLifeDays*1440;
 const future=new Map();
 for(const o of f.offers.filter(o=>o.contract.carrierId===p.carrierId&&o.contract.departMinute>=w.minute&&o.contract.departMinute<w.minute+p.usefulLifeDays*1440)){
  const day=Math.floor(o.contract.departMinute/1440),drivers=future.get(day)??new Set();
  drivers.add(o.contract.driverId);future.set(day,drivers);
 }
 const futureStaffedDays=[...future.values()].filter(d=>d.size>policy.baseTrips).length;
 const contributionOre=capacity.completedTrips?Math.floor((capacity.revenueOre-capacity.directCostOre)/capacity.completedTrips):0;
 const paybackDays=contributionOre>0?Math.ceil(p.costOre/contributionOre):null;
 const cash=businessState(w,h,s.businessStartedMinute),headroom=Math.max(0,cash.availableOre-p.protectedOre-negotiationExistingBlockCost(s,h,null));
 const reason=asset?(active?'already-acquired':'asset-expired'):businessWindDownAt(w,p.carrierId)?'winding-down':capacity.reason!=='expand'||capacity.tripLimit<=policy.baseTrips?'no-expansion-signal':futureStaffedDays===0?'no-staffed-expansion-slots':cash.operations?.arrearsOre>0||headroom<p.costOre?'insufficient-protected-capital':paybackDays===null||paybackDays>p.maxPaybackDays||paybackDays>futureStaffedDays?'payback-not-supported':'eligible';
 return {carrierId:p.carrierId,assetId:p.assetId,assetActive:active,costOre:p.costOre,availableInvestmentOre:headroom,observedContributionOrePerTrip:contributionOre,estimatedPaybackDays:paybackDays,futureStaffedDays,ready:reason==='eligible',reason,unfundedTripLimit:policy.baseTrips,effectiveTripLimit:Math.min(capacity.tripLimit,policy.baseTrips+(active?1:0)),scope:'One extra daily dispatch slot backed by accepted equipment purchase; estimated one extra trip per staffed day, not guaranteed sales or actual vehicle scheduling'};
}
function driverCertificate(s,p,minute){
 const a=s.career.actors[p.actorId],c=s.career.catalog.courses.find(c=>c.certificate===p.certificate),w=s.calendar,r=a?.certificates.find(x=>x.certificate===p.certificate&&x.minute<=minute);
 if(!c||!r||r.courseId!==c.id)return false;
 const attempt=a.attempts.find(x=>x.courseId===c.id&&x.attempt===r.attempt&&x.minute===r.minute&&x.passed===true&&x.minutes>=c.requiredMinutes);
 return !!attempt&&gradeExam(c,attempt.answers).passed&&a.reservations.some(x=>x.courseId===c.id&&x.credited&&w.bookings.some(b=>b.id===x.bookingId&&b.eventId===c.eventId&&b.members.length===1&&b.members[0]===p.actorId)&&w.legs.some(l=>l.bookingId===x.bookingId&&l.actorId===p.actorId&&l.type==='event'&&l.status==='completed'&&l.end===r.minute)&&w.agents[p.actorId].memory.some(m=>m.kind==='certificate'&&m.certificate===p.certificate&&m.minute===r.minute&&m.outcome==='completed'));
}
function validateDriverRecruitment(s,f){
 const policies=f.driverRecruitment??[],hires=f.driverHires??[],releases=f.driverReleases??[],seen=new Set();
 if(!Array.isArray(policies)||!Array.isArray(hires)||!Array.isArray(releases))throw Error('Invalid driver recruitment history');
 for(const p of policies){
  const profile=s.profiles[p?.actorId],career=s.career.actors[p?.actorId],h=s.businessContracts.find(h=>h.businessId===p?.carrierId);
  if(p?.synthetic!==true||p.employerAccepted!==true||p.workerAccepted!==true||!profile?.economyPolicy||!career||!h?.operations||!s.career.catalog.courses.some(c=>c.certificate===p.certificate)||!int(p.minimumCashOre)||p.mobilityIdleDays!==undefined&&(!int(p.mobilityIdleDays)||p.mobilityIdleDays<1||p.mobilityIdleDays>90)||seen.has(p.actorId)||!f.offers.some(o=>o.contract.driverId===p.actorId&&o.contract.carrierId===p.carrierId)||!f.offers.every(o=>o.contract.driverId!==p.actorId||o.contract.carrierId===p.carrierId)||!f.carrierCapacity?.some(c=>c.carrierId===p.carrierId))throw Error('Invalid driver recruitment contract');
  if(p.retrainingJobIds!==undefined&&(!p.mobilityIdleDays||!Array.isArray(p.retrainingJobIds)||!p.retrainingJobIds.length||new Set(p.retrainingJobIds).size!==p.retrainingJobIds.length||!p.retrainingJobIds.every(id=>s.career.catalog.jobs.some(j=>j.id===id))))throw Error('Invalid accepted retraining options');
  seen.add(p.actorId);
  const records=hires.filter(x=>x.actorId===p.actorId),r=records[0],ended=releases.filter(x=>x.actorId===p.actorId),release=ended[0];
  if(ended.length>1||release&&(!r||p.mobilityIdleDays===undefined||release.carrierId!==r.carrierId||!int(release.minute)||release.minute<r.minute+p.mobilityIdleDays*1440||release.minute>s.calendar.minute||!['business-wind-down','no-near-term-dispatch'].includes(release.reason)||profile.freightEmployment!=null||s.calendar.freight.contracts.some(c=>c.driverId===p.actorId&&c.departMinute>=release.minute)))throw Error('Invalid driver release history');
  if(records.length>1||r&&(r.carrierId!==p.carrierId||r.certificate!==p.certificate||!int(r.minute)||r.minute>s.calendar.minute||!driverCertificate(s,p,r.minute)||!release&&(profile.freightEmployment?.synthetic!==true||profile.freightEmployment.carrierId!==p.carrierId||profile.freightEmployment.hiredMinute!==r.minute||career.jobId!==null||profile.economyPolicy.work!=null))||!r&&profile.freightEmployment!=null)throw Error('Invalid recruited driver evidence');
 }
 if(hires.some(r=>!seen.has(r.actorId))||releases.some(r=>!seen.has(r.actorId)))throw Error('Unmatched driver hire');
}
function driverIsEmployed(s,o){
 const p=s.profiles[o.contract.driverId];return p?.freightEmployment?.synthetic===true&&p.freightEmployment.carrierId===o.contract.carrierId&&p.economyPolicy?.work==null;
}
function planDriverRecruitment(s){
 const w=s.calendar,f=w.freight;if(!f?.driverRecruitment?.length||w.minute%1440!==0)return;
 validateDriverRecruitment(s,f);
 const end=w.minute+1440;
 for(const p of f.driverRecruitment){
  const profile=s.profiles[p.actorId],career=s.career.actors[p.actorId],h=s.businessContracts.find(x=>x.businessId===p.carrierId);
  if(f.driverHires.some(x=>x.actorId===p.actorId)||profile.freightEmployment||career.jobId!==null||profile.economyPolicy.work!=null||businessWindDownAt(w,p.carrierId)||w.legs.some(l=>l.actorId===p.actorId&&['pending','active'].includes(l.status))||!driverCertificate(s,p,w.minute))continue;
  const policy=f.carrierCapacity.find(c=>c.carrierId===p.carrierId),capacity=carrierCapacityResponse(s,policy);
  if(capacity.reason!=='expand'||capacity.tripLimit<=policy.baseTrips)continue;
  const offers=f.offers.filter(o=>o.contract.carrierId===p.carrierId&&o.contract.departMinute>=w.minute&&o.contract.departMinute<end),employed=new Set(offers.filter(o=>driverIsEmployed(s,o)).map(o=>o.contract.driverId));
  if(employed.size>=capacity.tripLimit)continue;
  const activeDemand=f.demands.filter(d=>!f.orders.some(o=>o.shipmentId===d.id)&&!businessWindDownAt(w,d.buyerId)&&!businessWindDownAt(w,d.supplierId)&&(d.earliestMinute??0)<end&&d.deadlineMinute>=w.minute);
  if(activeDemand.length<=employed.size)continue;
  const costs=[];
  for(const o of offers.filter(o=>o.contract.driverId===p.actorId&&o.terms.wageOrePerHour>=(profile.careerPolicy.reservationWageOrePerHour??0)))for(const d of activeDemand){
   const route=w.routes.find(r=>r.id===o.contract.routeId);
   if(!route||route.from!==d.originPlaceId||route.to!==d.destinationPlaceId||o.contract.departMinute<(d.earliestMinute??0)||o.contract.departMinute+route.minutes+(w.catalog[o.contract.unloadEventId]?.durationMinutes??Infinity)>d.deadlineMinute)continue;
   try{
    const q=freightCostQuote(w,{...d,shipmentId:d.id,carrierId:p.carrierId,durationMinutes:route.minutes,freightOre:1},o.contract,o.terms);
    const pricing=f.carrierPricing?.find(x=>x.carrierId===p.carrierId),markup=pricing?carrierPriceResponse(s,pricing,o.markupBps).markupBps:o.markupBps;
    const price=q.carrierReserveOre+Math.ceil(q.carrierReserveOre*markup/10000),buyer=s.businessContracts.find(x=>x.businessId===d.buyerId);
    if(price<=d.maxFreightOre&&buyer&&businessState(w,buyer,s.businessStartedMinute).availableOre>=d.goodsOre+price)costs.push(q.carrierReserveOre);
   }catch(e){if(!(e instanceof Error))throw e;}
  }
  if(!costs.length||businessState(w,h,s.businessStartedMinute).availableOre<p.minimumCashOre+Math.min(...costs))continue;
  profile.freightEmployment={synthetic:true,carrierId:p.carrierId,hiredMinute:w.minute};
  (f.driverHires??=[]).push({actorId:p.actorId,carrierId:p.carrierId,certificate:p.certificate,minute:w.minute});
 }
 validateDriverRecruitment(s,f);
}
function settleDriverMobility(s){
 const w=s.calendar,f=w.freight;if(!f?.driverRecruitment?.length||w.minute%1440!==0)return;
 validateDriverRecruitment(s,f);
 for(const p of f.driverRecruitment){
  const r=f.driverHires.find(x=>x.actorId===p.actorId),profile=s.profiles[p.actorId];
  if(!r||!profile.freightEmployment||p.mobilityIdleDays===undefined||w.legs.some(l=>l.actorId===p.actorId&&['pending','active'].includes(l.status)))continue;
  const last=Math.max(r.minute,...w.legs.filter(l=>l.actorId===p.actorId&&l.bookingId.startsWith('["9d50-freight",')&&l.status==='completed').map(l=>l.end));
  if(w.minute-last<p.mobilityIdleDays*1440)continue;
  const future=f.offers.some(o=>o.contract.driverId===p.actorId&&o.contract.departMinute>=w.minute&&o.contract.departMinute<w.minute+1440);
  if(future&&!businessWindDownAt(w,p.carrierId))continue;
  (f.driverReleases??=[]).push({actorId:p.actorId,carrierId:p.carrierId,minute:w.minute,reason:businessWindDownAt(w,p.carrierId)?'business-wind-down':'no-near-term-dispatch'});
  delete profile.freightEmployment;
 }
 validateDriverRecruitment(s,f);
}
function validateDriverRetraining(s){
 const f=s.calendar.freight;if(!f)return;
 const records=f.driverRetraining??[],seen=new Set();
 if(!Array.isArray(records))throw Error('Invalid driver retraining history');
 for(const r of records){
  const p=f.driverRecruitment?.find(p=>p.actorId===r.actorId),release=f.driverReleases?.find(x=>x.actorId===r.actorId),job=s.career.catalog.jobs.find(j=>j.id===r.jobId);
  if(!p?.retrainingJobIds?.includes(r.jobId)||!release||!job||seen.has(r.actorId)||!int(r.minute)||r.minute<release.minute||r.minute>s.calendar.minute||!Array.isArray(r.courseIds)||!r.courseIds.length||new Set(r.courseIds).size!==r.courseIds.length||!r.courseIds.every(id=>s.career.catalog.courses.some(c=>c.id===id)))throw Error('Invalid retraining evidence');
  seen.add(r.actorId);
 }
}
function planDriverRetraining(s){
 const w=s.calendar,f=w.freight;if(!f?.driverRecruitment?.length||w.minute%1440!==0)return;
 validateDriverRetraining(s);
 const day=Math.floor(w.minute/1440);
 for(const p of f.driverRecruitment){
  const release=f.driverReleases?.find(r=>r.actorId===p.actorId),a=s.career.actors[p.actorId],profile=s.profiles[p.actorId];
  if(!release||!p.retrainingJobIds?.length||a.jobId!==null||profile.freightEmployment||(f.driverRetraining??[]).some(r=>r.actorId===p.actorId))continue;
  const has=cert=>a.certificates.some(r=>r.certificate===cert&&r.minute<=w.minute);
  const candidates=[];
  for(const job of s.career.catalog.jobs.filter(j=>p.retrainingJobIds.includes(j.id))){
   const free=jobCapacity(s.career,job,day)-Object.values(s.career.actors).filter(a=>a.jobId===job.id).length;
   if(free<=0||advertisedBusinessWage(s,job)<(profile.careerPolicy.reservationWageOrePerHour??0)||fundedVacancies(s,job,free)<=0)continue;
   const needed=new Set(),add=cert=>{
    if(has(cert))return;
    const c=s.career.catalog.courses.find(x=>x.certificate===cert);if(!c)throw Error('Unknown retraining certificate');
    for(const pre of c.prerequisites)add(pre);
    needed.add(c.id);
   };
   for(const cert of job.requires)add(cert);
   if(!needed.size)continue;
   const courses=s.career.catalog.courses.filter(c=>needed.has(c.id));
   if(courses.some(c=>w.catalog[c.eventId].placeId!==w.agents[p.actorId].homeId))continue;
   const minutes=courses.reduce((n,c)=>n+c.requiredMinutes,0);if(!int(minutes))throw Error('Unsafe retraining duration');
   candidates.push({job,courses,minutes,wage:advertisedBusinessWage(s,job)});
  }
  candidates.sort((a,b)=>a.minutes-b.minutes||b.wage-a.wage||cmp(a.job.id,b.job.id));
  const best=candidates[0];if(!best)continue;
  (f.driverRetraining??=[]).push({actorId:p.actorId,jobId:best.job.id,courseIds:best.courses.map(c=>c.id),minute:w.minute});
 }
 validateDriverRetraining(s);
}
function initializeFreightPilot(s,config){
 const w=s.calendar;
 if(config?.synthetic!==true||!Array.isArray(config.opening)||!Array.isArray(config.demands)||!Array.isArray(config.offers))throw Error('Invalid freight pilot configuration');
 const businesses=new Map((s.businessContracts??[]).filter(b=>b.operations).map(b=>[b.businessId,b]));
 const validStock=(businessId,productId)=>businesses.has(businessId)&&typeof productId==='string'&&productId.startsWith('freight:')&&!Object.hasOwn(w.catalog,productId);
 for(const x of config.opening)if(!validStock(x.businessId,x.productId)||!int(x.units))throw Error('Freight stock must be distinct from ordinary production');
 replayFreight(config.opening,[],w.minute);
 const ids=new Set(),replenishment=config.replenishment??[];
 const stockKey=(b,p)=>JSON.stringify([b,p]);
 const reorderKeys=new Set();
 for(const r of replenishment){
  if(!validStock(r.buyerId,r.productId)||!validStock(r.supplierId,r.productId)||businesses.get(r.supplierId).placeId!==r.originPlaceId||businesses.get(r.buyerId).placeId!==r.destinationPlaceId)throw Error('Invalid replenishment business or place');
  reorderKeys.add(stockKey(r.buyerId,r.productId));
 }
 freightReorderReview(replayFreight(config.opening,[],w.minute),replenishment,w.minute);
 for(const d of config.demands){
  if(reorderKeys.has(stockKey(d.buyerId,d.productId)))throw Error('Fixed demand and replenishment overlap');
  if(d.synthetic!==true||typeof d.id!=='string'||!d.id||ids.has(d.id)||!validStock(d.buyerId,d.productId)||!validStock(d.supplierId,d.productId)||businesses.get(d.supplierId).placeId!==d.originPlaceId||businesses.get(d.buyerId).placeId!==d.destinationPlaceId||!int(d.deadlineMinute)||d.deadlineMinute<w.minute||d.earliestMinute!==undefined&&(!int(d.earliestMinute)||d.earliestMinute>d.deadlineMinute))throw Error('Invalid freight demand contract');
  for(const a of d.alternativeSuppliers??[])if(!validStock(a.supplierId,d.productId)||businesses.get(a.supplierId).placeId!==a.originPlaceId)throw Error('Invalid alternative supplier place');
  ids.add(d.id);
 }
 const driverRecruitment=config.driverRecruitment??[];
 if(!Array.isArray(driverRecruitment))throw Error('Invalid driver recruitment');
 for(const o of config.offers){
  const p=s.profiles[o.contract?.driverId],candidate=driverRecruitment.some(r=>r.actorId===o.contract?.driverId&&r.carrierId===o.contract?.carrierId);
  if(o.synthetic!==true||!businesses.has(o.contract?.carrierId)||!p?.economyPolicy||p.economyPolicy.work!=null||(!candidate&&(p.careerPolicy!=null||p.freightEmployment?.synthetic!==true||p.freightEmployment.carrierId!==o.contract.carrierId)))throw Error('Freight driver needs exclusive authored employment');
 }
 const carrierPricing=config.carrierPricing??[];
 if(!Array.isArray(carrierPricing)||new Set(carrierPricing.map(p=>p.carrierId)).size!==carrierPricing.length)throw Error('Duplicate carrier pricing policy');
 for(const p of carrierPricing){validateCarrierPricing(p);if(!businesses.has(p.carrierId)||!config.offers.some(o=>o.contract.carrierId===p.carrierId))throw Error('Missing carrier pricing contract');}
 const carrierCapacity=config.carrierCapacity??[];
 if(!Array.isArray(carrierCapacity)||new Set(carrierCapacity.map(p=>p.carrierId)).size!==carrierCapacity.length)throw Error('Duplicate carrier capacity policy');
 for(const p of carrierCapacity){validateCarrierCapacity(p);if(!businesses.has(p.carrierId)||!config.offers.some(o=>o.contract.carrierId===p.carrierId))throw Error('Missing carrier capacity contract');}
 const carrierInvestment=config.carrierInvestment??[];
 if(!Array.isArray(carrierInvestment)||new Set(carrierInvestment.map(p=>p.carrierId)).size!==carrierInvestment.length||new Set(carrierInvestment.map(p=>p.assetId)).size!==carrierInvestment.length)throw Error('Duplicate carrier investment policy');
 for(const p of carrierInvestment){validateCarrierInvestment(p);if(!carrierCapacity.some(c=>c.carrierId===p.carrierId))throw Error('Missing carrier capacity policy for investment');}
 w.freight={synthetic:true,...(driverRecruitment.length?{driverRecruitment:structuredClone(driverRecruitment),driverHires:[]}:{}),...(carrierInvestment.length?{carrierInvestment:structuredClone(carrierInvestment)}:{}),...(carrierCapacity.length?{carrierCapacity:structuredClone(carrierCapacity)}:{}),...(carrierPricing.length?{carrierPricing:structuredClone(carrierPricing)}:{}),opening:structuredClone(config.opening),demands:structuredClone(config.demands),offers:structuredClone(config.offers),...(replenishment.length?{replenishment:structuredClone(replenishment)}:{}),orders:[],contracts:[],accepted:[],cancellations:[]};
 validateDriverRecruitment(s,w.freight);
}
function freightInventory(w){
 const f=w.freight;if(!f)throw Error('Missing freight inventory');
 return projectFreightBatch(w,f.opening,f.orders,f.contracts,f.cancellations,freightWorkCommitments(w));
}
function freightReplenishmentReview(s,projection){
 const w=s.calendar,r=freightReorderReview(projection,w.freight.replenishment??[],w.minute);
 const rows=r.rows.map(row=>{
  const h=(s.businessContracts??[]).find(h=>h.businessId===row.buyerId);
  const jobs=(h?.employmentEvents??[]).filter(j=>j.production?.freightInputs?.some(x=>x.productId===row.productId));
  const relevant=jobs.map(j=>{
   const p=(w.productionResponsePolicies??[]).find(p=>p.businessId===h.businessId&&p.productId===j.production.eventId);
   return {productId:j.production.eventId,regulated:!!p,allows:p?productionResponseRow(s,h,p,j.production.units).allowNextBlock:true};
  });
  const suspended=relevant.length>0&&relevant.every(x=>x.regulated&&!x.allows);
  return {...row,productionSuspended:suspended,productionProducts:[...new Set(relevant.map(x=>x.productId))],effectiveOrderUnits:suspended?0:row.orderUnits,...(suspended?{status:'production-target-met-or-capped'}:{})};
 });
 return {...r,rows,demands:r.demands.filter(d=>rows.some(row=>row.buyerId===d.buyerId&&row.productId===d.productId&&!row.productionSuspended))};
}
function planPilotFreight(s){
 const w=s.calendar,f=w.freight;if(!f)return;
 const old=new Set(f.orders.map(o=>o.shipmentId)),now=w.minute;
 const demands=f.demands.filter(d=>!businessWindDownAt(w,d.buyerId)&&!businessWindDownAt(w,d.supplierId)&&!old.has(d.id)&&(d.earliestMinute??0)<=now&&d.deadlineMinute>=now);
 if(f.replenishment?.length){
  const projection=freightInventory(w);
  demands.push(...freightReplenishmentReview(s,projection).demands);
 }
 for(let i=demands.length-1;i>=0;i--){const d=demands[i];if(businessWindDownAt(w,d.buyerId)||businessWindDownAt(w,d.supplierId)){demands.splice(i,1);continue;}if(d.alternativeSuppliers)demands[i]={...d,alternativeSuppliers:d.alternativeSuppliers.filter(a=>!businessWindDownAt(w,a.supplierId))};}
 const offers=f.offers.filter(o=>driverIsEmployed(s,o)&&!businessWindDownAt(w,o.contract.carrierId)&&o.contract.departMinute>=now&&o.contract.departMinute<now+STEP).map(o=>{
  const p=f.carrierPricing?.find(p=>p.carrierId===o.contract.carrierId);
  return p?{...o,markupBps:carrierPriceResponse(s,p,o.markupBps).markupBps}:o;
 });
 if(!demands.length||!offers.length)return;
 const reviews=(s.businessContracts??[]).filter(h=>h.operations).map(h=>({synthetic:true,ok:true,businessId:h.businessId,availableOre:businessState(w,h,s.businessStartedMinute).availableOre}));
 const consumption=freightWorkCommitments(w);
 const capacityLimits=[];
 for(const p of f.carrierCapacity??[]){
  const review=carrierCapacityResponse(s,p);
  for(const day of new Set(offers.filter(o=>o.contract.carrierId===p.carrierId).map(o=>Math.floor(o.contract.departMinute/1440)))){
   const existing=f.contracts.filter(c=>c.carrierId===p.carrierId&&Math.floor(c.departMinute/1440)===day).length;
   const investment=f.carrierInvestment?.find(x=>x.carrierId===p.carrierId);
   const asset=investment&&(w.businessEquipment??[]).find(x=>x.assetId===investment.assetId&&x.businessId===p.carrierId);
   if(investment)carrierInvestmentDecision(s,investment,review);
   const dayOffers=offers.filter(o=>o.contract.carrierId===p.carrierId&&Math.floor(o.contract.departMinute/1440)===day);
   const active=asset&&dayOffers.every(o=>o.contract.departMinute<asset.minute+asset.usefulLifeDays*1440);
   const limit=investment?Math.min(review.tripLimit,p.baseTrips+(active?1:0)):review.tripLimit;
   capacityLimits.push({carrierId:p.carrierId,day,remaining:Math.max(0,limit-existing)});
  }
 }
 const r=allocateFreightMarket(w,f.opening,demands,offers,reviews,f.orders.length||consumption.length?{...f,consumption}:null,capacityLimits);
 if(!r.orders.length)return;
 r.world.freight={...structuredClone(f),orders:[...f.orders,...r.orders],contracts:[...f.contracts,...r.contracts],accepted:[...f.accepted,...r.accepted]};
 // Revalidate actual canonical commitments before adopting calendar.
 const plan=freightEventPlan(r.world,r.world.freight);
 for(const h of s.businessContracts.filter(h=>h.operations))businessState(r.world,h,s.businessStartedMinute);
 s.calendar=r.world;
}
function observePilotFreight(s){
 const w=s.calendar;if(!w.freight)return;
 validateDriverRecruitment(s,w.freight);
 validateDriverRetraining(s);
 freightInventory(w);
 const plan=freightEventPlan(w,w.freight);
 const h=(s.businessContracts??[]).filter(x=>x.operations);
 if(plan.businessIds.some(id=>!h.some(x=>x.businessId===id)))throw Error('Missing canonical freight business');
 for(const x of h)businessState(w,x,s.businessStartedMinute);
 recordFreightWages(s,plan.wages);
}
function carrierCompetitionReview(s,projection,plan){
 const f=s.calendar.freight;
 const ids=[...new Set(f.offers.map(o=>o.contract.carrierId))].sort(cmp);
 const rows=ids.map(carrierId=>({carrierId,acceptedTrips:0,cancelledTrips:0,openTrips:0,deliveredTrips:0,completedTrips:0,deliveredUnits:0,revenueOre:0,completedRevenueOre:0,completedDirectCostOre:0,earnedWageOre:0,paidWageOre:0}));
 const byId=new Map(rows.map(r=>[r.carrierId,r])),completed=new Map(plan.wages.map(w=>[JSON.parse(w.bookingId)[1],w]));
 for(const x of projection.shipments){
  const row=byId.get(x.carrierId),q=f.accepted.find(a=>a.demandId===x.shipmentId)?.quote;
  if(!row||!q||q.carrierId!==x.carrierId)throw Error('Missing carrier competition evidence');
  row.acceptedTrips++;
  if(x.status==='cancelled')row.cancelledTrips++;
  else if(x.status==='delivered'){row.deliveredTrips++;row.deliveredUnits+=x.units;row.revenueOre+=x.freightOre;}
  else row.openTrips++;
  const wage=completed.get(x.shipmentId);
  if(wage){row.completedTrips++;row.completedRevenueOre+=x.freightOre;row.completedDirectCostOre+=q.carrierReserveOre;row.earnedWageOre+=wage.amountOre;if(wage.payday<=s.calendar.minute)row.paidWageOre+=wage.amountOre;}
 }
 const totalDeliveredTrips=rows.reduce((n,r)=>n+r.deliveredTrips,0),totalRevenueOre=rows.reduce((n,r)=>n+r.revenueOre,0);
 for(const r of rows)if(!Object.entries(r).filter(([k])=>k!=='carrierId').every(([,v])=>int(v))||r.acceptedTrips!==r.cancelledTrips+r.openTrips+r.deliveredTrips||!int(r.deliveredTrips*10000)||!int(r.revenueOre*10000))throw Error('Unsafe carrier competition totals');
 if(!int(totalRevenueOre)||!int(totalDeliveredTrips))throw Error('Unsafe carrier market totals');
 return {synthetic:true,minute:s.calendar.minute,totalDeliveredTrips,totalRevenueOre,carriers:rows.map(r=>({...r,tripShareBps:totalDeliveredTrips?Math.floor(r.deliveredTrips*10000/totalDeliveredTrips):null,revenueShareBps:totalRevenueOre?Math.floor(r.revenueOre*10000/totalRevenueOre):null,completedContributionOre:r.completedRevenueOre-r.completedDirectCostOre})),scope:'Cumulative delivered trips and realized freight revenue; completed direct contribution excludes fixed costs; shares are floored to whole basis points'};
}
export function acquireCarrierExpansion(s,{synthetic,accepted,carrierId}={}){
 validate(s);
 if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Accepted carrier expansion required');
 const p=s.calendar.freight?.carrierInvestment?.find(x=>x.carrierId===carrierId),capacity=s.calendar.freight?.carrierCapacity?.find(x=>x.carrierId===carrierId);
 if(!p||!capacity||!carrierInvestmentDecision(s,p,carrierCapacityResponse(s,capacity)).ready)throw Error('Carrier expansion not eligible');
 return acquireBusinessEquipment(s,{synthetic:true,accepted:true,businessId:carrierId,assetId:p.assetId,name:'Transport capacity '+p.assetId,costOre:p.costOre,usefulLifeDays:p.usefulLifeDays});
}
export function pilotFreightReview(s){
 validate(s);
 if(!s.calendar.freight)return null;
 const w=s.calendar,f=w.freight,plan=freightEventPlan(w,f);
 validateDriverRecruitment(s,f);
 validateDriverRetraining(s);
 const projection=freightInventory(w);
 const materialCommitments=freightWorkCommitments(w);
 const carrierPricing=(f.carrierPricing??[]).map(p=>carrierPriceResponse(s,p,f.offers.find(o=>o.contract.carrierId===p.carrierId).markupBps));
 return {synthetic:true,projection,materialCommitments,competition:carrierCompetitionReview(s,projection,plan),...(f.driverRecruitment?.length?{driverRecruitment:f.driverRecruitment.map(p=>({actorId:p.actorId,carrierId:p.carrierId,certificate:p.certificate,certified:driverCertificate(s,p,w.minute),hire:f.driverHires.find(r=>r.actorId===p.actorId)??null,release:(f.driverReleases??[]).find(r=>r.actorId===p.actorId)??null,retraining:(f.driverRetraining??[]).find(r=>r.actorId===p.actorId)??null,currentJobId:s.career.actors[p.actorId].jobId,aidOre:s.economy.accounts[p.actorId].aidOre,balanceOre:w.agents[p.actorId].balanceOre}))}:{}),...(f.carrierInvestment?.length?{carrierInvestment:f.carrierInvestment.map(p=>carrierInvestmentDecision(s,p,carrierCapacityResponse(s,f.carrierCapacity.find(x=>x.carrierId===p.carrierId))))}:{}),...(f.carrierCapacity?.length?{carrierCapacity:f.carrierCapacity.map(p=>carrierCapacityResponse(s,p))}:{}),...(carrierPricing.length?{carrierPricing}:{}),ordered:f.orders.length,...(f.replenishment?.length?{replenishment:freightReplenishmentReview(s,projection).rows}:{}),wages:plan.wages,tradeBalanced:plan.tradeBalanced,paidWageOre:plan.wages.filter(x=>x.payday<=w.minute).reduce((n,x)=>n+x.amountOre,0)};
}
function publicRetrainingEligible(s,id){
 const r=s.publicFinance?.retraining,a=s.career.actors[id],p=s.profiles[id];
 if(!r||!a||a.jobId!==null||p.freightEmployment||p.economyPolicy?.work||p.careerPolicy?.publicRetraining!==true)return false;
 const last=s.career.losses?.filter(x=>x.actorId===id).at(-1);
 return !!last&&s.calendar.minute>=last.day*1440+r.minimumJoblessDays*1440;
}
export function publicRetrainingReview(state){
 validate(state);const s=structuredClone(state);initializeBusinesses(s);
 const p=s.publicFinance?.retraining;if(!p)return null;
 fiscalPolicy(s.publicFinance);
 const market=competenceMarket(s,{retrainingOnly:true}),eligible=Object.keys(s.career.actors).filter(id=>publicRetrainingEligible(s,id));
 const participants=[];
 for(const [id,a] of Object.entries(s.career.actors)){
  const rows=a.reservations.filter(r=>p.courseIds.includes(r.courseId));
  if(!rows.length)continue;
  const sessions=rows.map(r=>({courseId:r.courseId,bookingId:r.bookingId,credited:r.credited,minute:JSON.parse(r.bookingId)[2]}));
  const first=Math.min(...sessions.map(x=>x.minute));
  const certificates=a.certificates.filter(c=>p.courseIds.some(q=>s.career.catalog.courses.find(x=>x.id===q).certificate===c.certificate)&&c.minute>=first);
  const hire=s.career.hires.find(h=>h.actorId===id&&certificates.some(c=>c.minute<=h.day*1440&&s.career.catalog.jobs.find(j=>j.id===h.jobId)?.requires.includes(c.certificate)))??null;
  participants.push({actorId:id,sessions,certificates,hire,currentJobId:a.jobId});
 }
 const grantRows=educationFundingReview(s).rows.filter(r=>p.courseIds.includes(r.courseId)),paidOre=grantRows.reduce((n,r)=>n+r.grantBalance.paidOre,0);
 return {synthetic:true,authority:'read-only',minute:s.calendar.minute,eligible,proposals:market.proposals,participants,paidOre,certifiedParticipants:participants.filter(r=>r.certificates.length).length,subsequentlyHired:participants.filter(r=>r.hire).length,scope:'Opt-in retraining after recorded career job loss, matched to funded vacancies and free public courses. Later relevant hire is an observed outcome, not proof of causal effect or guaranteed job.'};
}
function competenceMarket(s,{retrainingOnly=false}={}){
 const w=s.calendar,c=s.career,day=Math.floor(w.minute/1440),rows=[],proposals=[],claimed=new Set();
 const has=(a,cert)=>a.certificates.some(x=>x.certificate===cert&&x.minute<=w.minute);
 const eligible=(id,j,wage)=>{const a=c.actors[id],p=s.profiles[id];return a.jobId===null&&!p.freightEmployment&&effectiveInterests(p).includes(j.topicId)&&wage>=(p.careerPolicy.reservationWageOrePerHour??0)&&mayApplyForBusinessWage(s,j,id);};
 for(const j of [...c.catalog.jobs].sort((a,b)=>advertisedBusinessWage(s,b)-advertisedBusinessWage(s,a)||cmp(a.id,b.id))){
  const wage=advertisedBusinessWage(s,j),positions=jobCapacity(c,j,day),employed=Object.values(c.actors).filter(a=>a.jobId===j.id).length,free=Math.max(0,positions-employed);
  const funded=free?fundedVacancies(s,j,free,false):0;
  const qualified=Object.keys(c.actors).filter(id=>eligible(id,j,wage)&&j.requires.every(cert=>has(c.actors[id],cert))).length;
  const gap=Math.max(0,funded-qualified),candidates=[];
  for(const [id,a] of Object.entries(c.actors)){
   if(!eligible(id,j,wage)||claimed.has(id)||(retrainingOnly?!publicRetrainingEligible(s,id):s.profiles[id].careerPolicy.marketStudy!==true)||j.requires.every(cert=>has(a,cert)))continue;
   const required=new Set(),add=cert=>{if(has(a,cert))return;const q=c.catalog.courses.find(x=>x.certificate===cert);if(!q)throw Error('Missing competence course');for(const pre of q.prerequisites)add(pre);required.add(q.id);};
   for(const cert of j.requires)add(cert);
   const courses=c.catalog.courses.filter(q=>required.has(q.id));
   if(courses.some(q=>w.catalog[q.eventId].placeId!==w.agents[id].homeId||retrainingOnly&&!s.publicFinance.retraining.courseIds.includes(q.id)))continue;
   const next=courses.find(q=>q.prerequisites.every(cert=>has(a,cert)));
   const minutes=courses.reduce((n,q)=>n+Math.max(0,q.requiredMinutes-(a.progress[q.id]??0)),0);
   if(next&&int(minutes)&&(!retrainingOnly||educationSessionFunded(s,next)))candidates.push({actorId:id,jobId:j.id,courseId:next.id,remainingStudyMinutes:minutes,wageOrePerHour:wage});
  }
  candidates.sort((a,b)=>a.remainingStudyMinutes-b.remainingStudyMinutes||s.profiles[b.actorId].careerPolicy.aptitude-s.profiles[a.actorId].careerPolicy.aptitude||cmp(a.actorId,b.actorId));
  const selected=candidates.slice(0,gap);for(const p of selected){claimed.add(p.actorId);proposals.push(p);}
  rows.push({jobId:j.id,positions,employed,freePositions:free,fundedPositions:funded,qualifiedSeekers:qualified,competenceGap:gap,interestedStudyCandidates:candidates.length,proposedStudyPlaces:selected.length,wageOrePerHour:wage});
 }
 return {synthetic:true,authority:'read-only',minute:w.minute,rows,proposals,scope:'Opt-in unemployed learners; snapshot of funded vacancies, not a reservation or guarantee of employment. Existing interests and ordinary study continue.'};
}
export function competenceMarketReview(s){validate(s);const next=structuredClone(s);initializeBusinesses(next);return competenceMarket(next);}
function choose(s){
 settleWindDownEmployment(s);
 observeBusinessEmergency(s);
 planBusinessRecovery(s);
 planRecoveryNegotiations(s);
 planSupplierNegotiations(s);
 planAutonomousTraining(s);
 planAutonomousMaintenance(s);
 planAutonomousReinvestment(s);
 settleDriverMobility(s);
 planDriverRecruitment(s);
 planDriverRetraining(s);
 planPilotFreight(s);
 planMunicipalMaintenance(s);
 runLaborMarket(s,fundedVacancies,advertisedBusinessWage,acceptAdvertisedWage,mayApplyForBusinessWage);
 planWork(s,STEP,afterWorkGroceryEligible,businessFunding,recordStrategicSource);
 planMunicipalCapital(s);
 planColleagueDinners(s);
 const retraining=s.publicFinance?.retraining,proposals=retraining?competenceMarket(s,{retrainingOnly:true}).proposals:[];
 const ordinary=Object.values(s.profiles).some(p=>p.careerPolicy?.marketStudy===true)?competenceMarket(s).proposals:[];
 planStudy(s,STEP,[...proposals,...ordinary],educationSessionFunded,(state,q,id)=>educationTuitionAffordable(state,q,id)&&(!retraining?.courseIds.includes(q.id)||proposals.some(r=>r.actorId===id&&r.courseId===q.id)));
 planFamilyCash(s,familyContactAllowed);
 planCulture(s,STEP);
 settleFutureCulture(s,STEP);
 planFutureCulture(s,STEP);
 planHostedDinners(s,STEP);
 planFamilySupport(s,STEP,familyFoodEligible);
 planFamilyVisits(s,STEP);
 planGroups(s,STEP);
 planSocial(s,STEP);
 planHouseholdMeals(s,STEP);
 planPersonalCare(s,STEP);
 planHouseholdChores(s,STEP);
 planHouseholdSupplies(s,STEP);
 planOutfitSales(s,STEP);
 planOutfitDonations(s,STEP);
 planOutfitRepairs(s,STEP);
 planOutfitShopping(s,STEP);
 planBusinessDemand(s,STEP);
 const w=s.calendar,ids=Object.keys(w.agents).sort(cmp);
 const offset=s.decisions%Math.max(1,ids.length);
 for(const id of [...ids.slice(offset),...ids.slice(0,offset)]){
  const a=s.calendar.agents[id],p=s.profiles[id];
  if(s.calendar.legs.some(l=>l.actorId===id&&['active','pending'].includes(l.status)))continue;
  if(planDailyMeal(s,id,STEP)||planGroceries(s,id,STEP))continue;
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
// 9D-29: transfer existing dated inventory, not a purchase or cash payment.
// Require dated lots on both sides; expiry is never extended by a gift.
function sharingPolicy(p){
 const q=p?.familyPolicy?.support?.foodSharing;
 return q?.synthetic===true&&int(q.minRetainedUnits)&&int(q.maxDailyGiftUnits)&&q.maxDailyGiftUnits>0&&p.pantryPolicy&&p.cooking?q:null;
}
function familyFoodEligible(s,e,end){
 const f=e.familySupport,h=f?.helperId,g=f?.recipientId,p=s.profiles[h],q=s.profiles[g],a=sharingPolicy(p),b=sharingPolicy(q),gift=f?.foodUnits;
 if(f?.task!=='food-delivery'||sharedPantryContract(s,h)||sharedPantryContract(s,g)||!a||!b||!int(end)||!units(gift,Object.keys(p.pantry.stock),true)||!units(gift,Object.keys(q.pantry.stock),true)||!mealTags(f.foodTags)||!f.foodTags.length||f.foodTags.some(t=>q.mealRhythm.avoidTags.includes(t)))return false;
 const surviving=Object.fromEntries(Object.keys(p.pantry.stock).map(k=>[k,p.cooking.lots.filter(l=>l.ingredient===k&&l.expires>end).reduce((n,l)=>n+l.units,0)]));
 const given=s.calendar.agents[h].memory.filter(m=>m.kind==='family-food-transfer'&&m.role==='donor'&&m.day===Math.floor(end/1440)&&m.outcome==='completed').reduce((n,m)=>n+stockTotal(m.units),0);
 const count=stockTotal(gift);
 return int(given)&&given+count<=a.maxDailyGiftUnits&&stockTotal(surviving)-count>=a.minRetainedUnits&&Object.entries(gift).every(([k,n])=>surviving[k]>=n)&&stockTotal(q.pantry.stock)+count<=q.pantryPolicy.maxUnits;
}
function settleFamilyFood(s,events){
 const ids=new Set(events.map(l=>l.bookingId));
 for(const b of s.calendar.bookings){
  if(!ids.has(b.id)||!b.id.startsWith('["9d28-support",')||b.members.length!==2)continue;
  const e=s.calendar.catalog[b.eventId],f=e?.familySupport;
  if(e?.kind!=='family-support'||f?.task!=='food-delivery')continue;
  const h=f.helperId,g=f.recipientId,p=s.profiles[h],q=s.profiles[g];
  if(![h,g].every(id=>b.members.includes(id)&&events.some(l=>l.bookingId===b.id&&l.actorId===id&&l.end===b.end)))throw Error('Invalid completed family transfer');
  if(!familyFoodEligible(s,e,b.end))throw Error('Invalid completed family food inventory');
  const moved=[];
  for(const [ingredient,count] of Object.entries(f.foodUnits)){
   let remaining=count;
   for(const lot of p.cooking.lots.filter(l=>l.ingredient===ingredient&&l.expires>b.end).sort((a,b)=>a.expires-b.expires)){
    const n=Math.min(remaining,lot.units);if(!n)continue;
    lot.units-=n;remaining-=n;moved.push({ingredient,units:n,expires:lot.expires});
   }
   if(remaining)throw Error('Missing family food lots');
   p.pantry.stock[ingredient]-=count;q.pantry.stock[ingredient]+=count;
  }
  p.cooking.lots=p.cooking.lots.filter(l=>l.units>0);q.cooking.lots.push(...moved);
  for(const [id,partnerId,role] of [[h,g,'donor'],[g,h,'recipient']])s.calendar.agents[id].memory.push({eventId:JSON.stringify([b.id,id,'family-food-transfer']),bookingId:b.id,kind:'family-food-transfer',partnerId,role,day:Math.floor(b.end/1440),minute:b.end,units:{...f.foodUnits},lots:structuredClone(moved),priceOre:0,outcome:'completed'});
 }
}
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
   expireFood(p,s.calendar.agents[id],l.end);
   settlePantry(s,id,p,e,l);
   if(e.kind==='business-purchase'&&l.bookingId.startsWith('["9d48-product",'))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'business-purchase']),kind:'business-purchase',bookingId:l.bookingId,minute:l.end,productId:e.id,units:e.businessProduct.units,priceOre:l.priceOre,outcome:'completed'});
   if(e.kind==='outfit-sale'&&l.bookingId.startsWith('["9d43-sale",')){
    const listing=saleDefinition(s.calendar,e,p);if(!listing)throw Error('Invalid sale settlement');
    wardrobeState(s,id);merchantState(s.calendar,listing);
    creditOutfitSale(s,id,l,listing.id,e.outfitSale.payoutOre);
    s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'outfit-sale']),kind:'outfit-sale',bookingId:l.bookingId,minute:l.end,listingId:listing.id,proceedsOre:e.outfitSale.payoutOre,outcome:'completed'});
   }
   if(e.kind==='outfit-donation'&&l.bookingId.startsWith('["9d42-donation",')&&donationDefinition(s.calendar,e,p))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'outfit-donation']),kind:'outfit-donation',bookingId:l.bookingId,minute:l.end,listingId:e.outfitDonation.listingId,outcome:'completed'});
   if(e.kind==='outfit-repair'&&l.bookingId.startsWith('["9d41-repair",')&&repairDefinition(e,p))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'outfit-repair']),kind:'outfit-repair',bookingId:l.bookingId,minute:l.end,outfitKind:e.outfitRepair.kind,durationMinutes:l.end-l.start,outcome:'completed'});
   if(e.kind==='outfit-purchase'&&l.bookingId.startsWith('["9d40-outfit",')&&outfitPurchase(e,p))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'outfit-purchase']),kind:'outfit-purchase',bookingId:l.bookingId,minute:l.end,outfitKind:e.outfitPurchase.kind,count:e.outfitPurchase.count,priceOre:l.priceOre,...(e.outfitPurchase.secondhand?{secondhand:true,conditionPercent:e.outfitPurchase.secondhand.conditionPercent}:{}),outcome:'completed'});
   if(e.kind==='personal-care'&&l.bookingId.startsWith('["9d38-care",')&&careDefinition(e))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'personal-care']),kind:'personal-care',task:e.personalCare.task,slot:e.personalCare.slot,bookingId:l.bookingId,minute:l.end,durationMinutes:l.end-l.start,outcome:'completed'});
   if(e.kind==='household-supply'&&l.bookingId.startsWith('["9d37-supply",'))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'household-supply']),kind:'household-supply',bookingId:l.bookingId,minute:l.end,units:{...e.householdSupply.units},priceOre:l.priceOre,outcome:'completed'});
   if(e.kind==='household-chore'&&l.bookingId.startsWith('["9d35-chore",')&&choreDefinition(e))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'household-chore']),kind:'household-chore',task:e.householdChore.task,bookingId:l.bookingId,minute:l.end,durationMinutes:l.end-l.start,outcome:'completed'});
   if(e.kind==='hosted-dinner'){settleHostedDinner(s,id,p,e,l);observeHostedDinner(s,id,e,l);}
   let signal=.1;
   if(e.kind==='meal'||e.kind==='culture-meal'||e.kind==='hosted-dinner'||e.kind==='rest'){
    const k=e.kind==='rest'?'fatigue':'hunger',prev=p.needs[k];
    p.needs[k]=clamp(prev-e.relief);signal=(prev-p.needs[k])/100;
   }
   if(!own(p.learning,e.id))Object.defineProperty(p.learning,e.id,{value:{completed:0,value:0},enumerable:true,writable:true,configurable:true});
   const q=p.learning[e.id];q.completed++;q.value+=.2*(signal-q.value);
   if(p.mealRhythm&&mealDefinition(e))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'daily-meal']),kind:'daily-meal',day:Math.floor(l.start/1440),slot:e.dailyMeal.slot,setting:e.dailyMeal.setting,placeId:e.placeId,minute:l.end,priceOre:l.priceOre,outcome:'completed'});
   if(e.kind==='culture-meal'&&e.colleagueDinner?.synthetic===true&&l.bookingId.startsWith('["9d19-colleague-dinner",'))s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'daily-meal']),kind:'daily-meal',day:Math.floor(l.start/1440),slot:'dinner',setting:'restaurant',placeId:e.placeId,minute:l.end,priceOre:l.priceOre,outcome:'completed'});
   if(e.kind==='culture-meal'&&l.dish)s.calendar.agents[id].memory.push({eventId:JSON.stringify([l.id,'dish']),kind:'meal-choice',dishId:l.dish.id,dishName:l.dish.name,placeId:e.placeId,minute:l.end,priceOre:l.dish.priceOre,outcome:'completed'});
   observeInterest(s,id,e,l);
  }
  grow(p,target-t);
  expireFood(p,s.calendar.agents[id],target);
 }
 settleFamilyFood(s,events);
 observeSocial(s);
 observeCoworkers(s);
 observeFamilyVisits(s);
 observeFamilySupport(s);
 observeGroups(s);
 observePilotFreight(s);
 observeEconomy(s,publicAssistanceAvailable,stabilizationAvailable);
 if(s.publicFinance)publicTreasury(s);
 if(Math.floor(before/1440)<Math.floor(target/1440)&&s.calendar.savingsBanks?.length)payDueBusinessLoans(s);
 observeCareer(s);
 observeCulture(s);
}
export function advancePilot(state,target){
 validate(state);
 if(!int(target)||target<state.calendar.minute||target-state.calendar.minute>1440)throw Error('Invalid pilot clock advance');
 const s=structuredClone(state);
 for(const p of Object.values(s.profiles)){validateMealPolicy(p);validateFoodLifestyle(p);validatePantry(p);validateCooking(p,s.calendar.minute);validateHosting(p);validatePersonalCare(p,s.calendar.minute);validateWardrobe(p,s.calendar.minute);}
 validateFamily(s);
 syncFoodBudgets(s);
 if(!s.social)initializeSocial(s);
 initializeGroups(s);initializeEconomy(s);initializeCareer(s);initializeCulture(s);initializeBusinesses(s);
 if(s.publicFinance)publicTreasury(s);
 validateMacroHistory(s);
 while(s.calendar.minute<target){
  if(s.calendar.minute===s.nextDecision)choose(s);
  // Settle a planned after-work stop before later transport completes. This
  // keeps meal memory chronology independent of a save during the return.
  let boundary=Math.min(target,s.nextDecision);
  for(const l of s.calendar.legs){
   if(l.type==='event'&&['active','pending'].includes(l.status)&&(l.bookingId.startsWith('["9d17-after-work",')||l.bookingId.startsWith('["9d19-colleague-dinner",')||l.bookingId.startsWith('["9d10-hosted",')||l.bookingId.startsWith('["9d37-supply",')||l.bookingId.startsWith('["9d40-outfit",')||l.bookingId.startsWith('["9d42-donation",')||l.bookingId.startsWith('["9d43-sale",')||l.bookingId.startsWith('["9d48-product",')||l.bookingId.startsWith('["9d28-support",')&&s.calendar.catalog[s.calendar.bookings.find(b=>b.id===l.bookingId)?.eventId]?.familySupport?.task==='food-delivery')&&l.end>s.calendar.minute&&l.end<boundary)boundary=l.end;
  }
  // A shared pantry must settle at each stock operation's end before
  // another resident's clock advancement can expire or reorder its lots.
  for(const l of s.calendar.legs){
   if(l.type!=='event'||!['active','pending'].includes(l.status)||l.end<=s.calendar.minute||l.end>=boundary||!sharedPantryContract(s,l.actorId))continue;
   const e=s.calendar.catalog[s.calendar.bookings.find(b=>b.id===l.bookingId)?.eventId];
   if(e?.kind==='grocery'||e?.dailyMeal?.setting==='home'&&e.pantryRecipe!==undefined)boundary=l.end;
  }
  // Settle introduction bookings when their final travel leg completes, so
  // replay across several group outings preserves the order of social memories.
  for(const b of s.calendar.bookings){
   if(!(b.id.startsWith('["9d22-introduction",')||b.id.startsWith('["9d26-family",')||b.id.startsWith('["9d28-support",'))||b.status==='completed'||b.status==='cancelled')continue;
   const finish=Math.max(b.end,...s.calendar.legs.filter(l=>l.bookingId===b.id).map(l=>l.end));
   if(finish>s.calendar.minute&&finish<boundary)boundary=finish;
  }
  if(s.calendar.freight)for(const l of s.calendar.legs)if(l.bookingId.startsWith('["9d50-freight",')&&['active','pending'].includes(l.status)&&l.end>s.calendar.minute&&l.end<boundary)boundary=l.end;
  settle(s,boundary);
  recordMacroHistory(s);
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


// 9D-13: read-only weekly projection from calendar debits and reservations.
// Costs belong to the day on which the leg starts. No forecasts are bookings.
export function gastronomicWeek(s,actorId,{week=Math.floor(s.calendar.minute/10080),weeklyBudgetOre=s.profiles[actorId]?.mealRhythm?.weeklyBudgetOre??null}={}){
 validate(s);
 const w=s.calendar,a=w.agents[actorId],p=s.profiles[actorId];
 if(!own(w.agents,actorId)||a.kind!=='npc'||!int(week)||!int((week+1)*10080)||weeklyBudgetOre!==null&&!int(weeklyBudgetOre))throw Error('Invalid gastronomic week');
 const from=week*10080,to=from+10080,now=w.minute;
 if(w.archive&&from<w.archive.throughMinute)throw Error('Restore archived calendar history before reviewing this week');
 const days=Array.from({length:7},(_,i)=>({day:week*7+i,weekday:i,activities:[],mealWindows:[],spentOre:0,reservedOre:0,foodOre:0,transportOre:0,completedMeals:0,completedShopping:0}));
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const foodKinds=new Set(['meal','culture-meal','hosted-dinner','grocery']);
 const allPendingOre=w.legs.filter(l=>l.actorId===actorId&&l.status==='pending').reduce((n,l)=>n+l.priceOre,0);
 for(const l of w.legs.filter(l=>l.actorId===actorId&&l.status!=='cancelled'&&l.start>=from&&l.start<to)){
  const b=bookings.get(l.bookingId),e=b&&w.catalog[b.eventId];
  if(!e)throw Error('Missing calendar event for week review');
  const d=days[Math.floor((l.start-from)/1440)],food=foodKinds.has(e.kind);
  if(food){
   if(l.status==='pending')d.reservedOre+=l.priceOre;
   else if(['active','completed'].includes(l.status)){d.spentOre+=l.priceOre;if(l.type==='event')d.foodOre+=l.priceOre;else d.transportOre+=l.priceOre;}
  }
  if(l.type!=='event'||!food&&e.kind!=='work'&&e.kind!=='study'&&e.kind!=='work-break')continue;
  const slot=e.kind==='hosted-dinner'||e.kind==='culture-meal'&&e.colleagueDinner?.synthetic===true&&b.id.startsWith('["9d19-colleague-dinner",')?'dinner':e.dailyMeal?.slot??null;
  const setting=e.kind==='hosted-dinner'?(e.hostedDinner.hostId===actorId?'home':'guest-home'):e.dailyMeal?.setting??(e.kind==='culture-meal'?'restaurant':null);
  d.activities.push({bookingId:b.id,eventId:e.id,kind:e.kind,placeId:e.placeId,start:l.start,end:l.end,status:l.status,slot,setting,priceOre:l.priceOre,participants:b.members.filter(id=>id!==actorId),dish:l.dish?structuredClone(l.dish):null});
  if(l.status==='completed'&&food){if(e.kind==='grocery')d.completedShopping++;else d.completedMeals++;}
 }
 const customs=p.hostingPolicy?.autonomous?.weeklyTraditions===true?weeklyDinnerTraditions(s,actorId).filter(t=>s.profiles[t.partnerId]?.hostingPolicy?.autonomous?.weeklyTraditions===true):[];
 const colleagueCustoms=weeklyColleagueTraditions(s,actorId);
 const familyCustoms=weeklyDinnerTraditions(s,actorId,{familyOnly:true});
 for(const d of days){
  d.activities.sort((a,b)=>a.start-b.start||cmp(a.bookingId,b.bookingId));
  if(!p.mealRhythm)continue;
  for(const [slot,[begin,end]] of Object.entries(mealWindows)){
   const existing=d.activities.filter(e=>e.slot===slot);
   const status=existing.some(e=>e.status==='completed')?'completed':existing.some(e=>e.status==='active')?'active':existing.some(e=>e.status==='pending')?'reserved':d.day*1440+end<=now?'elapsed-unfilled':'possible';
   const traditions=slot==='dinner'&&status==='possible'?customs.filter(t=>t.weekday===d.weekday&&d.day>Math.floor(t.lastMinute/1440)).map(t=>({partnerId:t.partnerId,completedWeeks:t.completedWeeks,status:'possible-not-reserved'})):[];
   const colleagueTraditions=slot==='dinner'&&status==='possible'?colleagueCustoms.filter(t=>d.day===Math.floor(t.lastMinute/1440)+7).map(t=>({partnerId:t.partnerId,completedWeeks:t.completedWeeks,status:'possible-not-reserved'})):[];
   const familyTraditions=slot==='dinner'&&status==='possible'?familyCustoms.filter(t=>d.day===Math.floor(t.lastMinute/1440)+7&&Object.values(s.calendar.catalog).some(e=>e.kind==='hosted-dinner'&&[e.hostedDinner?.hostId,...(e.hostedDinner?.guestIds??[])].includes(actorId)&&[e.hostedDinner?.hostId,...(e.hostedDinner?.guestIds??[])].includes(t.partnerId)&&familyDinnerAllowed(s,e,d.day))).map(t=>({partnerId:t.partnerId,completedWeeks:t.completedWeeks,status:'possible-not-reserved'})):[];
   d.mealWindows.push({slot,start:d.day*1440+begin,end:d.day*1440+end,status,preferredSetting:preferredMealSetting(p,slot,d.day),traditions,...(colleagueTraditions.length?{colleagueTraditions}:{}),...(familyTraditions.length?{familyTraditions}:{})});
  }
 }
 const totals=days.reduce((r,d)=>({spentOre:r.spentOre+d.spentOre,reservedOre:r.reservedOre+d.reservedOre,foodOre:r.foodOre+d.foodOre,transportOre:r.transportOre+d.transportOre,completedMeals:r.completedMeals+d.completedMeals,completedShopping:r.completedShopping+d.completedShopping}),{spentOre:0,reservedOre:0,foodOre:0,transportOre:0,completedMeals:0,completedShopping:0});
 if(!Object.values(totals).every(int)||!int(allPendingOre))throw Error('Unsafe gastronomic totals');
 return {synthetic:true,actorId,week,asOfMinute:now,days,totals,budget:{weeklyBudgetOre,remainingOre:weeklyBudgetOre===null?null:weeklyBudgetOre-totals.spentOre-totals.reservedOre,currentBalanceOre:a.balanceOre,allPendingOre,uncommittedBalanceOre:a.balanceOre-allPendingOre},pantry:p.pantry?structuredClone(pantryView(s,actorId).pantry.stock):null,scope:'direct food bookings and their own transport legs; no allocated shared culture travel or cost of opening stock'};
}

// 9D-25: a read-only personal social week. Calendar legs remain the sole
// authority for booked time and debits. Tentative plans and contact preferences
// are not appointments. Unallocated minutes are not inferred to be solitude.
export function socialWeek(s,actorId,{week=Math.floor(s.calendar.minute/10080)}={}){
 validate(s);
 const w=s.calendar,now=w.minute;
 if(!own(w.agents,actorId)||w.agents[actorId].kind!=='npc'||!int(week)||!int((week+1)*10080))throw Error('Invalid social week');
 const from=week*10080,to=from+10080;
 if(w.archive&&from<w.archive.throughMinute)throw Error('Restore archived calendar history before reviewing this week');
 const days=Array.from({length:7},(_,i)=>({day:week*7+i,weekday:i,activities:[],tentative:[],occupiedMinutes:0,socialMinutes:0,familyMinutes:0,careGivenMinutes:0,careReceivedMinutes:0,houseworkMinutes:0,personalCareMinutes:0,workMinutes:0,restMinutes:0,travelMinutes:0,unallocatedMinutes:1440,spentOre:0,reservedOre:0}));
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const people=new Map();
 function person(id){
  if(!people.has(id))people.set(id,{partnerId:id,contexts:[],completedSharedMinutes:0,bookedSharedMinutes:0});
  return people.get(id);
 }
 function context(id,kind){const p=person(id);if(!p.contexts.includes(kind))p.contexts.push(kind);return p;}
 const socialKinds=new Set(['social','group','culture','culture-meal','hosted-dinner','meal','family-visit','family-support']);
 for(const l of w.legs){
  if(l.actorId!==actorId||l.status==='cancelled'||l.start>=to||l.end<=from)continue;
  const b=bookings.get(l.bookingId),e=b&&w.catalog[b.eventId];
  if(!e)throw Error('Missing calendar event for social week');
  const participants=b.members.filter(id=>id!==actorId),social=l.type==='event'&&participants.length>0&&socialKinds.has(e.kind);
  for(let d=Math.floor(Math.max(l.start,from)/1440);d<=Math.floor((Math.min(l.end,to)-1)/1440);d++){
   const day=days[d-week*7],start=Math.max(l.start,d*1440),end=Math.min(l.end,(d+1)*1440),minutes=end-start;
   day.occupiedMinutes+=minutes;
   if(l.type!=='event')day.travelMinutes+=minutes;
   else if(e.kind==='household-chore'&&b.id.startsWith('["9d35-chore",'))day.houseworkMinutes+=minutes;
   else if(e.kind==='personal-care'&&b.id.startsWith('["9d38-care",'))day.personalCareMinutes+=minutes;
   else if(e.kind==='work'||e.kind==='study')day.workMinutes+=minutes;
   else if(e.kind==='rest'||e.kind==='work-break')day.restMinutes+=minutes;
   if(social){
    day.socialMinutes+=minutes;
    if(e.kind==='family-support'){
     if(e.familySupport?.helperId===actorId)day.careGivenMinutes+=minutes;
     else if(e.familySupport?.recipientId===actorId)day.careReceivedMinutes+=minutes;
    }
    if(e.kind==='family-support'||e.kind==='family-visit'||e.kind==='hosted-dinner'&&e.hostedDinner?.familyDinner?.synthetic===true)day.familyMinutes+=minutes;
    for(const id of participants){const p=context(id,e.kind);if(l.status==='completed')p.completedSharedMinutes+=minutes;else p.bookedSharedMinutes+=minutes;}
   }
   const priceOre=start===l.start?l.priceOre:0;
   if(l.status==='pending')day.reservedOre+=priceOre;
   else if(l.status==='active'||l.status==='completed')day.spentOre+=priceOre;
   day.activities.push({legId:l.id,bookingId:b.id,eventId:e.id,kind:l.type==='event'?e.kind:'travel',start,end,status:l.status,participants:[...participants],priceOre,placeId:l.type==='event'?e.placeId:null,social});
  }
 }
 for(const q of s.culture.futurePlans??[]){
  if(q.status!=='tentative'||!q.members.includes(actorId)||!int(q.startMinute)||q.startMinute<Math.max(now,from)||q.startMinute>=to)continue;
  const d=days[Math.floor((q.startMinute-from)/1440)];
  d.tentative.push({id:q.id,eventId:q.eventId,startMinute:q.startMinute,participants:q.members.filter(id=>id!==actorId),status:'tentative-not-reserved'});
 }
 for(const r of colleagueLeisureNetwork(s,actorId)){const p=context(r.partnerId,'colleague');p.colleagueStatus=r.status;}
 for(const r of independentSocialNetwork(s,actorId)){const p=context(r.partnerId,'independent');p.status=r.status;p.mutualTrust=r.mutualTrust;}
 for(const r of friendshipMaintenanceNetwork(s,actorId)){const p=person(r.partnerId);p.status=r.status;p.mutualTrust=r.mutualTrust;p.contactDue=r.contactDue;p.mutualContactWindow=r.mutualContactWindow;p.lastContactMinute=r.lastContactMinute;}
 const blocked=new Set(s.profiles[actorId].socialPolicy?.blockedIds??[]);
 const network=[...people.values()].filter(p=>!blocked.has(p.partnerId)&&!(s.profiles[p.partnerId]?.socialPolicy?.blockedIds??[]).includes(actorId)).map(p=>({...p,contexts:p.contexts.sort(cmp),mutualTrust:p.mutualTrust??Math.min(relationship(s,actorId,p.partnerId).trust,relationship(s,p.partnerId,actorId).trust),status:p.status??p.colleagueStatus??'shared-activity'})).sort((a,b)=>b.mutualTrust-a.mutualTrust||cmp(a.partnerId,b.partnerId));
 for(const day of days){
  day.activities.sort((a,b)=>a.start-b.start||cmp(a.legId,b.legId));day.tentative.sort((a,b)=>a.startMinute-b.startMinute||cmp(a.id,b.id));
  if(day.occupiedMinutes>1440||!int(day.occupiedMinutes))throw Error('Overlapping personal calendar');
  day.unallocatedMinutes=1440-day.occupiedMinutes;
 }
 const keys=['occupiedMinutes','socialMinutes','familyMinutes','careGivenMinutes','careReceivedMinutes','houseworkMinutes','personalCareMinutes','workMinutes','restMinutes','travelMinutes','unallocatedMinutes','spentOre','reservedOre'];
 const totals=Object.fromEntries(keys.map(k=>[k,days.reduce((n,d)=>n+d[k],0)]));
 if(!Object.values(totals).every(int))throw Error('Unsafe social week totals');
 return {synthetic:true,actorId,week,asOfMinute:now,days,network,family:familyNetwork(s,actorId),totals,scope:'calendar-derived time and personal debits; unallocated time is not inferred to be solitude; tentative invitations are not bookings'};
}

// 9D-50L: explicit capitalization of an existing authored operating business.
// Calendar transfer evidence is shared by personal and business reconciliation;
// the operating cash reducer is the sole company cash authority.
function validateBusinessCapital(s,contracts){
 const rows=s.calendar.businessCapital??[],seen=new Set(),actors=new Set();
 if(!Array.isArray(rows)||rows.length&&s.calendar.archive)throw Error('Restore capital history');
 for(const e of rows){
  if(!e||e.synthetic!==true||typeof e.roundId!=='string'||!e.roundId.trim()||e.ref!==JSON.stringify(['9d50-capital',e.businessId,e.roundId,e.actorId])||seen.has(e.ref)||!contracts.some(h=>h.businessId===e.businessId&&h.operations)||!own(s.economy.accounts,e.actorId)||s.calendar.agents[e.actorId]?.kind!=='npc'||!int(e.amountOre)||!e.amountOre||!int(e.minute)||e.minute<s.businessStartedMinute||e.minute>s.calendar.minute)throw Error('Invalid business capital evidence');
  seen.add(e.ref);actors.add(e.actorId);
 }
 for(const [id,l] of Object.entries(s.economy.accounts))if(l.entries.some(e=>e.kind==='business-capital-contribution'))actors.add(id);
 for(const id of actors)if(!reconcileEconomy(s,id)?.ok)throw Error('Unreconciled owner capital');
}
export function settleBusinessCapital(s,{synthetic,businessId,roundId,contributions}={}){
 validate(s);
 if(synthetic!==true||typeof roundId!=='string'||!roundId.trim()||!Array.isArray(contributions)||!contributions.length||s.calendar.archive)throw Error('Invalid capital round');
 const next=structuredClone(s);
 initializeBusinesses(next);
 const h=(next.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);
 if(!h)throw Error('Missing authored operating business');
 if((next.calendar.businessLiquidations??[]).some(e=>e.businessId===businessId))throw Error('Liquidated business');
 const rows=next.calendar.businessCapital??[],now=next.calendar.minute,seen=new Set();
 if(rows.some(e=>e.businessId===businessId&&e.roundId===roundId))throw Error('Capital round already settled');
 if((next.calendar.businessShareTrades??[]).some(e=>e.businessId===businessId&&e.minute===now)||(next.calendar.businessDividends??[]).some(e=>e.businessId===businessId&&e.minute===now))throw Error('Capital round requires separate decision minute');
 const records=[];
 for(const f of contributions){
  if(f?.synthetic!==true||f.accepted!==true||typeof f.actorId!=='string'||seen.has(f.actorId)||!int(f.amountOre)||!f.amountOre)throw Error('Invalid accepted contribution');
  seen.add(f.actorId);
  const a=next.calendar.agents[f.actorId],l=next.economy.accounts[f.actorId],p=next.profiles[f.actorId]?.economyPolicy;
  if(a?.kind!=='npc'||!l||!p||!reconcileEconomy(next,f.actorId)?.ok)throw Error('Unreconciled owner account');
  const pending=next.calendar.legs.filter(q=>q.actorId===f.actorId&&q.status==='pending').reduce((n,q)=>n+q.priceOre,0);
  const gifts=l.entries.filter(e=>e.kind==='family-gift-received'&&e.minute>=Math.floor(now/1440)*1440).reduce((n,e)=>n+e.amountOre,0);
  const protectedOre=pending+gifts+p.foodReserveOre+p.rentOre+p.fixedOre+l.arrearsOre;
  if(!int(protectedOre)||f.amountOre>a.balanceOre-protectedOre)throw Error('Insufficient owner surplus');
  const ref=JSON.stringify(['9d50-capital',businessId,roundId,f.actorId]);
  records.push({synthetic:true,ref,businessId,roundId,actorId:f.actorId,amountOre:f.amountOre,minute:now});
 }
 const before=businessState(next.calendar,h,next.businessStartedMinute);
 next.calendar.businessCapital=[...rows,...records];
 for(const e of records){
  next.calendar.agents[e.actorId].balanceOre-=e.amountOre;
  next.economy.accounts[e.actorId].entries.push({kind:'business-capital-contribution',ref:e.ref,businessId,amountOre:e.amountOre,minute:now});
 }
 validateBusinessCapital(next,next.businessContracts);
 const after=businessState(next.calendar,h,next.businessStartedMinute),amount=records.reduce((n,e)=>n+e.amountOre,0);
 if(!int(amount)||after.contributedCapitalOre-(before.contributedCapitalOre??0)!==amount)throw Error('Unbalanced capital round');
 return next;
}
export function businessCapitalReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const h=(s.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);if(!h)return null;
 const records=(s.calendar.businessCapital??[]).filter(e=>e.businessId===businessId),totals=new Map();
 let totalOre=0;
 for(const e of records){totalOre+=e.amountOre;totals.set(e.actorId,(totals.get(e.actorId)??0)+e.amountOre);}
 if(!int(totalOre))throw Error('Unsafe owner capital');
 const cash=businessState(s.calendar,h,s.businessStartedMinute);
 return {synthetic:true,businessId,totalOre,contributions:records.map(e=>({...e})),owners:[...totals].sort(([a],[b])=>cmp(a,b)).map(([actorId,contributionOre])=>({actorId,contributionOre,shareNumerator:contributionOre,shareDenominator:totalOre})),ok:totalOre===(cash.contributedCapitalOre??0),scope:'Historical contributions only; use businessOwnershipReview for current transferable units'};
}

// 9D-50M: exact integer dividend allocation to paid-in-capital participants.
// This synthetic rule does not claim legal ownership of pre-existing assets.
function dividendAllocation(w,businessId,minute,amountOre){
 const owners=equityAt(w,businessId,minute,false);
 const total=[...owners.values()].reduce((n,x)=>n+x,0);
 if(!int(total)||!total||!int(amountOre)||!amountOre)throw Error('Missing dividend capital or amount');
 const rows=[...owners].map(([actorId,contributionOre])=>{
  const numerator=BigInt(amountOre)*BigInt(contributionOre),denominator=BigInt(total);
  return {actorId,amountOre:Number(numerator/denominator),remainder:numerator%denominator};
 });
 rows.sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:cmp(a.actorId,b.actorId));
 let left=amountOre-rows.reduce((n,x)=>n+x.amountOre,0);
 for(const x of rows)if(left>0){x.amountOre++;left--;}
 return rows.sort((a,b)=>cmp(a.actorId,b.actorId)).map(({actorId,amountOre})=>({actorId,amountOre}));
}
function validateBusinessDividends(s,contracts){
 const w=s.calendar,rows=w.businessDividends??[],refs=new Set(),groups=new Map(),actors=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore dividend history');
 for(const e of rows){
  if(e?.synthetic!==true||typeof e.roundId!=='string'||!e.roundId.trim()||e.ref!==JSON.stringify(['9d50-dividend',e.businessId,e.roundId,e.actorId])||refs.has(e.ref)||!contracts.some(h=>h.businessId===e.businessId&&h.operations)||!own(s.economy.accounts,e.actorId)||w.agents[e.actorId]?.kind!=='npc'||!int(e.amountOre)||!e.amountOre||!int(e.minute)||e.minute<s.businessStartedMinute||e.minute>w.minute)throw Error('Invalid dividend evidence');
  refs.add(e.ref);actors.add(e.actorId);
  const key=JSON.stringify([e.businessId,e.roundId]),group=groups.get(key)??[];
  group.push(e);groups.set(key,group);
 }
 for(const group of groups.values()){
  const e=group[0],total=group.reduce((n,x)=>n+x.amountOre,0);
  if(group.some(x=>x.minute!==e.minute))throw Error('Inconsistent dividend round');
  const expected=dividendAllocation(w,e.businessId,e.minute,total).filter(x=>x.amountOre>0);
  const actual=group.map(({actorId,amountOre})=>({actorId,amountOre})).sort((a,b)=>cmp(a.actorId,b.actorId));
  if(JSON.stringify(expected)!==JSON.stringify(actual))throw Error('Invalid dividend allocation');
 }
 for(const [id,l] of Object.entries(s.economy.accounts))if(l.entries.some(e=>e.kind==='business-dividend-received'))actors.add(id);
 for(const id of actors)if(!reconcileEconomy(s,id)?.ok)throw Error('Unreconciled owner dividend');
 // Revalidate the chronological funding of all recorded distributions.
 for(const h of contracts)if(rows.some(e=>e.businessId===h.businessId))businessState(w,h,s.businessStartedMinute);
}
export function settleBusinessDividend(s,{synthetic,businessId,roundId,amountOre,acceptedActorIds}={}){
 validate(s);
 if(synthetic!==true||typeof roundId!=='string'||!roundId.trim()||!int(amountOre)||!amountOre||!Array.isArray(acceptedActorIds)||s.calendar.archive)throw Error('Invalid dividend round');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(x=>x.businessId===businessId&&x.operations);
 if(!h)throw Error('Missing authored operating business');
 const rows=w.businessDividends??[],now=w.minute;
 if(rows.some(e=>e.businessId===businessId&&e.roundId===roundId))throw Error('Dividend round already settled');
 if((w.businessCapital??[]).some(e=>e.businessId===businessId&&e.minute===now)||(w.businessShareTrades??[]).some(e=>e.businessId===businessId&&e.minute===now))throw Error('Close capital or share round before distribution');
 const owners=dividendAllocation(w,businessId,now,amountOre);
 if(JSON.stringify([...acceptedActorIds].sort(cmp))!==JSON.stringify(owners.map(x=>x.actorId)))throw Error('Dividend requires all capital participants to consent');
 if(businessWindDownAt(w,h.businessId))throw Error('Business is winding down');
 const before=businessState(w,h,next.businessStartedMinute);
 if(amountOre>(before.distributableOre??0))throw Error('Insufficient distributable surplus');
 if(recoveryPolicyAt(w,businessId)&&emergencyDiscretionaryBlock(next,businessId,amountOre))throw Error('Business recovery protects liquidity from distributions');
 const records=owners.filter(x=>x.amountOre>0).map(x=>({synthetic:true,ref:JSON.stringify(['9d50-dividend',businessId,roundId,x.actorId]),businessId,roundId,actorId:x.actorId,amountOre:x.amountOre,minute:now}));
 for(const e of records){
  const a=w.agents[e.actorId],l=next.economy.accounts[e.actorId];
  if(!l||!reconcileEconomy(next,e.actorId)?.ok||!int(a.balanceOre+e.amountOre))throw Error('Invalid dividend recipient');
 }
 w.businessDividends=[...rows,...records];
 for(const e of records){
  w.agents[e.actorId].balanceOre+=e.amountOre;
  next.economy.accounts[e.actorId].entries.push({kind:'business-dividend-received',ref:e.ref,businessId,amountOre:e.amountOre,minute:now});
 }
 validateBusinessDividends(next,next.businessContracts);
 const after=businessState(w,h,next.businessStartedMinute);
 if(after.dividendsPaidOre-(before.dividendsPaidOre??0)!==amountOre||before.balanceOre-after.balanceOre!==amountOre)throw Error('Unbalanced dividend settlement');
 return next;
}
export function businessDividendReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const h=(s.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);if(!h)return null;
 const cash=businessState(s.calendar,h,s.businessStartedMinute),records=(s.calendar.businessDividends??[]).filter(e=>e.businessId===businessId),paidOre=records.reduce((n,e)=>n+e.amountOre,0);
 return {synthetic:true,businessId,distributableOre:cash.distributableOre??0,paidOre,records:records.map(e=>({...e})),ok:paidOre===(cash.dividendsPaidOre??0),scope:'Conservative distribution from realized trading surplus, after preserving principal and commitments'};
}

// 9D-50N: one ownership unit per ore of original paid-in capital. The units
// are conserved through secondary trades; the agreed price is independent.
function equityAt(w,businessId,minute,inclusive=true){
 const owners=new Map(),events=[];
 for(const e of w.businessCapital??[])if(e.businessId===businessId&&(inclusive?e.minute<=minute:e.minute<minute))events.push({kind:'capital',e});
 for(const e of w.businessShareTrades??[])if(e.businessId===businessId&&(inclusive?e.minute<=minute:e.minute<minute))events.push({kind:'trade',e});
 events.sort((a,b)=>a.e.minute-b.e.minute||cmp(a.kind,b.kind));
 for(const {kind,e} of events){
  if(kind==='capital'){
   const n=(owners.get(e.actorId)??0)+e.amountOre;if(!int(n))throw Error('Unsafe ownership units');owners.set(e.actorId,n);
  }else{
   const held=owners.get(e.sellerId)??0,bought=(owners.get(e.buyerId)??0)+e.units;
   if(!int(held)||held<e.units||!int(bought))throw Error('Oversold ownership units');
   owners.set(e.sellerId,held-e.units);owners.set(e.buyerId,bought);
  }
 }
 return new Map([...owners].filter(([,n])=>n>0));
}
function validateBusinessShareTrades(s,contracts){
 const w=s.calendar,rows=w.businessShareTrades??[],refs=new Set(),minutes=new Set(),actors=new Set(),businesses=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore share trade history');
 for(const e of rows){
  const key=JSON.stringify([e.businessId,e.minute]);
  if(e?.synthetic!==true||typeof e.tradeId!=='string'||!e.tradeId.trim()||e.ref!==JSON.stringify(['9d50-share',e.businessId,e.tradeId])||refs.has(e.ref)||minutes.has(key)||e.buyerId===e.sellerId||!contracts.some(h=>h.businessId===e.businessId&&h.operations)||![e.buyerId,e.sellerId].every(id=>own(s.economy.accounts,id)&&w.agents[id]?.kind==='npc')||!int(e.units)||!e.units||!int(e.priceOre)||!e.priceOre||!int(e.minute)||e.minute<s.businessStartedMinute||e.minute>w.minute)throw Error('Invalid share trade evidence');
  if((w.businessCapital??[]).some(x=>x.businessId===e.businessId&&x.minute===e.minute)||(w.businessDividends??[]).some(x=>x.businessId===e.businessId&&x.minute===e.minute))throw Error('Overlapping ownership decision minute');
  refs.add(e.ref);minutes.add(key);actors.add(e.buyerId);actors.add(e.sellerId);businesses.add(e.businessId);
 }
 for(const [id,l] of Object.entries(s.economy.accounts))if(l.entries.some(e=>['business-share-purchase','business-share-sale'].includes(e.kind)))actors.add(id);
 for(const id of actors)if(!reconcileEconomy(s,id)?.ok)throw Error('Unreconciled share payment');
 for(const id of businesses){
  const total=[...equityAt(w,id,w.minute).values()].reduce((n,x)=>n+x,0),issued=(w.businessCapital??[]).filter(x=>x.businessId===id).reduce((n,x)=>n+x.amountOre,0);
  if(!int(total)||total!==issued)throw Error('Unbalanced ownership units');
 }
}
export function settleBusinessShareTrade(s,{synthetic,businessId,tradeId,buyerId,sellerId,units,priceOre,buyerAccepted,sellerAccepted}={}){
 validate(s);
 if(synthetic!==true||buyerAccepted!==true||sellerAccepted!==true||typeof tradeId!=='string'||!tradeId.trim()||buyerId===sellerId||!int(units)||!units||!int(priceOre)||!priceOre||s.calendar.archive)throw Error('Invalid accepted share trade');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,now=w.minute,h=(next.businessContracts??[]).find(x=>x.businessId===businessId&&x.operations);
 if(!h)throw Error('Missing authored operating business');
 if(businessWindDownAt(w,h.businessId))throw Error('Business is winding down');
 const rows=w.businessShareTrades??[],ref=JSON.stringify(['9d50-share',businessId,tradeId]);
 if(rows.some(e=>e.ref===ref||e.businessId===businessId&&e.minute===now)||(w.businessCapital??[]).some(e=>e.businessId===businessId&&e.minute===now)||(w.businessDividends??[]).some(e=>e.businessId===businessId&&e.minute===now))throw Error('Duplicate trade or ownership decision minute');
 if((equityAt(w,businessId,now,false).get(sellerId)??0)<units)throw Error('Insufficient seller units');
 const buyer=w.agents[buyerId],seller=w.agents[sellerId],l=next.economy.accounts[buyerId],p=next.profiles[buyerId]?.economyPolicy;
 if(buyer?.kind!=='npc'||seller?.kind!=='npc'||!l||!p||!reconcileEconomy(next,buyerId)?.ok||!reconcileEconomy(next,sellerId)?.ok)throw Error('Invalid share counterparties');
 const pending=w.legs.filter(q=>q.actorId===buyerId&&q.status==='pending').reduce((n,q)=>n+q.priceOre,0);
 const gifts=l.entries.filter(e=>e.kind==='family-gift-received'&&e.minute>=Math.floor(now/1440)*1440).reduce((n,e)=>n+e.amountOre,0);
 const protectedOre=pending+gifts+p.foodReserveOre+p.rentOre+p.fixedOre+l.arrearsOre;
 if(!int(protectedOre)||priceOre>buyer.balanceOre-protectedOre||!int(seller.balanceOre+priceOre))throw Error('Insufficient buyer surplus');
 const before=businessState(w,h,next.businessStartedMinute);
 w.businessShareTrades=[...rows,{synthetic:true,ref,businessId,tradeId,buyerId,sellerId,units,priceOre,minute:now}];
 buyer.balanceOre-=priceOre;seller.balanceOre+=priceOre;
 for(const [id,partnerId,kind] of [[buyerId,sellerId,'business-share-purchase'],[sellerId,buyerId,'business-share-sale']])next.economy.accounts[id].entries.push({kind,ref,businessId,partnerId,units,amountOre:priceOre,minute:now});
 validateBusinessShareTrades(next,next.businessContracts);validateBusinessDividends(next,next.businessContracts);
 const after=businessState(w,h,next.businessStartedMinute);
 if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Secondary sale changed company account');
 return next;
}
export function businessOwnershipReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const h=(s.businessContracts??[]).find(x=>x.businessId===businessId&&x.operations);if(!h)return null;
 const units=equityAt(s.calendar,businessId,s.calendar.minute),totalUnits=[...units.values()].reduce((n,x)=>n+x,0);
 const trades=(s.calendar.businessShareTrades??[]).filter(x=>x.businessId===businessId),last=trades.at(-1);
 const impliedValueOre=last?Number(BigInt(last.priceOre)*BigInt(totalUnits)/BigInt(last.units)):null;
 return {synthetic:true,businessId,totalUnits,owners:[...units].sort(([a],[b])=>cmp(a,b)).map(([actorId,units])=>({actorId,units,shareNumerator:units,shareDenominator:totalUnits})),trades:trades.map(x=>({...x})),lastTradeImpliedValueOre:Number.isSafeInteger(impliedValueOre)?impliedValueOre:null,ok:totalUnits===(businessState(s.calendar,h,s.businessStartedMinute).contributedCapitalOre??0),scope:'Transferable paid-in-capital units only; last trade price extrapolation is not a full asset valuation'};
}

// 9D-50T: Bank-funded business working capital, not revenue. Loans require
// an observed profitable accounting period, explicit consent and cash backing.
// No equipment purchase, collateral, credit-loss recognition or refinancing.
function validateBusinessLoanAccounts(s,contracts){
 const rows=(s.calendar.savingsBankEvents??[]).filter(e=>['business-loan-open','business-loan-payment'].includes(e.kind));
 if(!rows.length)return;
 validateBankBusinessJournal(s);
 for(const h of contracts){
  if(!rows.some(e=>e.businessId===h.businessId))continue;
  const cash=businessState(s.calendar,h,s.businessStartedMinute);
  const outstanding=savingsBankReview(s).loans.filter(q=>q.businessId===h.businessId).reduce((n,q)=>n+q.outstandingPrincipalOre,0);
  if(!int(outstanding)||cash.financing?.loanPrincipalOre!==outstanding)throw Error('Unreconciled business loan account');
 }
}
export function settleBusinessBankLoan(s,terms){
 validate(s);
 if(terms?.synthetic!==true||terms.businessAccepted!==true||terms.bankAccepted!==true||!int(terms.maxDebtServiceBps)||terms.maxDebtServiceBps>10000||s.calendar.archive)throw Error('Invalid accepted business loan');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===terms.businessId&&h.operations);
 if(!h)throw Error('Missing operating business');
 const before=businessState(w,h,next.businessStartedMinute),now=w.minute;
 if(businessWindDownAt(w,h.businessId))throw Error('Business is winding down');
 const banking=savingsBankReview(next),active=banking.loans.filter(q=>q.businessId===h.businessId&&q.outstandingPrincipalOre>0);
 const periods=Math.floor(now/10080)-Math.floor(businessOrigin(w,h.businessId,next.businessStartedMinute)/10080);
 if(periods<1||before.operations.arrearsOre>0||before.operations.netTradingLessAssessedOre<=0||active.some(q=>q.status==='overdue'||q.restructure))throw Error('Insufficient observed business repayment capacity');
 if((w.businessDividends??[]).some(e=>e.businessId===h.businessId&&e.minute===now))throw Error('Loan and dividend require separate decision minutes');
 const q={synthetic:true,kind:'business-loan-open',bankId:terms.bankId,loanId:terms.loanId,businessId:h.businessId,principalOre:terms.principalOre,weeks:terms.weeks,weeklyRateBps:terms.weeklyRateBps,minute:now};
 (w.savingsBankEvents??=[]).push(q);validateBankBusinessJournal(next);
 const created=savingsBankReview(next).loans.find(x=>x.bankId===q.bankId&&x.loanId===q.loanId);
 const capacity=Number(BigInt(before.operations.netTradingLessAssessedOre)*BigInt(terms.maxDebtServiceBps)/(BigInt(periods)*10000n));
 const burden=active.reduce((n,x)=>n+Math.max(...x.installments.filter(t=>t.paidMinute===null).map(t=>t.amountOre)),0)+Math.max(...created.installments.map(t=>t.amountOre));
 if(!int(burden)||burden>capacity)throw Error('Business loan exceeds repayment capacity');
 validateBusinessLoanAccounts(next,next.businessContracts);
 const after=businessState(w,h,next.businessStartedMinute);
 // Existing arrears are already prohibited; disbursement adds only cash/debt.
 if(after.balanceOre-before.balanceOre!==q.principalOre||after.receiptsOre!==before.receiptsOre||after.financing.loanPrincipalOre-(before.financing?.loanPrincipalOre??0)!==q.principalOre)throw Error('Unbalanced business loan');
 return next;
}
function payDueBusinessLoans(s){
 const w=s.calendar,due=[],blocked=new Set();
 for(const q of savingsBankReview(s).loans.filter(q=>q.kind==='business-loan-open'&&q.status!=='liquidated'))for(const t of q.installments)if(t.paidMinute===null&&t.dueMinute<=w.minute)due.push({q,t});
 due.sort((a,b)=>a.t.dueMinute-b.t.dueMinute||cmp(a.q.bankId,b.q.bankId)||cmp(a.q.loanId,b.q.loanId)||a.t.installment-b.t.installment);
 for(const {q,t} of due){
  const key=JSON.stringify([q.bankId,q.loanId]);
  if(blocked.has(key))continue;
  const h=s.businessContracts.find(h=>h.businessId===q.businessId&&h.operations),cash=businessState(w,h,s.businessStartedMinute);
  if(t.amountOre>cash.availableOre){blocked.add(key);continue;}
  (w.savingsBankEvents??=[]).push({synthetic:true,kind:'business-loan-payment',bankId:q.bankId,loanId:q.loanId,businessId:q.businessId,installment:t.installment,minute:w.minute,principalOre:t.principalOre,interestOre:t.interestOre,amountOre:t.amountOre});
  validateBankBusinessJournal(s);
  const after=businessState(w,h,s.businessStartedMinute);
  if(cash.balanceOre-after.balanceOre!==t.amountOre||cash.financing.loanPrincipalOre-after.financing.loanPrincipalOre!==t.principalOre)throw Error('Unbalanced business repayment');
 }
 validateBusinessLoanAccounts(s,s.businessContracts??[]);
}
export function businessCreditReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const h=(s.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);if(!h)return null;
 const cash=businessState(s.calendar,h,s.businessStartedMinute),loans=savingsBankReview(s).loans.filter(q=>q.businessId===businessId);
 return {synthetic:true,businessId,loans,principalOutstandingOre:cash.financing?.loanPrincipalOre??0,interestPaidOre:cash.financing?.loanInterestPaidOre??0,principalPaidOre:cash.financing?.loanPrincipalPaidOre??0,overdueOre:loans.reduce((n,q)=>n+q.dueOre,0),ok:true};
}

// 9D-50V: controlled wind-down, not legal liquidation. All authored contracts
// and accrued liabilities remain in place; new trade and work stop. Career
// employees exit only after their already committed calendar legs settle.
function businessWindDownAt(w,id){
 return (w.businessWindDowns??[]).find(e=>e.businessId===id&&e.minute<=w.minute)??null;
}
function validateBusinessWindDown(s,contracts){
 const w=s.calendar,rows=w.businessWindDowns??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore wind-down history');
 for(const e of rows){
  if(e?.synthetic!==true||e.accepted!==true||typeof e.decisionId!=='string'||!e.decisionId.trim()||seen.has(e.businessId)||!contracts.some(h=>h.businessId===e.businessId&&h.operations)||!int(e.minute)||e.minute<s.businessStartedMinute||e.minute>w.minute||!['persistent-arrears','nonperforming-credit'].includes(e.reason))throw Error('Invalid wind-down evidence');
  seen.add(e.businessId);
 }
}
export function beginBusinessWindDown(s,{synthetic,businessId,decisionId,accepted}={}){
 validate(s);
 if(synthetic!==true||accepted!==true||typeof decisionId!=='string'||!decisionId.trim()||s.calendar.archive)throw Error('Invalid wind-down consent');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);
 if(!h||businessWindDownAt(w,businessId))throw Error('Missing active business');
 const cash=businessState(w,h,next.businessStartedMinute),banking=savingsBankReview(next);
 const badCredit=banking.banks.some(b=>b.creditRisk.some(q=>q.businessId===businessId&&q.riskClass==='nonperforming'));
 // Two assessed operating cycles plus a negative trading result and arrears
 // are conservative warning criteria, not a statutory insolvency finding.
 const arrears=cash.operations.cycles>=2&&cash.operations.arrearsOre>0&&cash.operations.netTradingLessAssessedOre<0;
 if(!arrears&&!badCredit)throw Error('No verified financial distress');
 (w.businessWindDowns??=[]).push({synthetic:true,businessId,decisionId,accepted:true,minute:w.minute,reason:badCredit?'nonperforming-credit':'persistent-arrears'});
 validateBusinessWindDown(next,next.businessContracts);
 settleWindDownEmployment(next);
 return next;
}
function settleWindDownEmployment(s){
 if(!s.businessCareer)return;
 const c=s.career,w=s.calendar,now=w.minute,day=Math.floor(now/1440);
 const jobs=new Map(s.businessCareer.jobs.map(j=>[j.id,w.catalog[j.eventId].businessEmployment.businessId]));
 for(const id of Object.keys(c.actors).sort(cmp)){
  const a=c.actors[id],jobId=a.jobId,businessId=jobs.get(jobId);
  if(!businessId||!businessWindDownAt(w,businessId)||w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status)))continue;
  a.jobId=null;s.profiles[id].economyPolicy.work=null;
  (c.losses??=[]).push({actorId:id,jobId,day,reason:'business-wind-down'});
  w.agents[id].memory.push({eventId:JSON.stringify(['9d50-wind-down',businessId,id,now]),minute:now,kind:'job-loss',jobId,outcome:'completed'});
 }
}
export function businessWindDownReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const h=(s.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);if(!h)return null;
 const w=s.calendar,cash=businessState(w,h,s.businessStartedMinute),decision=businessWindDownAt(w,businessId);
 const loans=savingsBankReview(s).loans.filter(q=>q.businessId===businessId);
 const principalOre=loans.reduce((n,q)=>n+q.outstandingPrincipalOre,0);
 const roles=businessCareerJobs(s,businessId),workforce=Object.entries(s.career.actors).filter(([,a])=>roles.some(j=>j.id===a.jobId)).map(([id])=>id).sort(cmp);
 const fixedEmployees=(s.businessEmployees??[]).filter(e=>e.businessId===businessId).map(e=>e.actorId).sort(cmp);
 const claimOre=cash.operations.arrearsOre+(cash.payroll?.reservedWageOre??0)+cash.reservedPayoutOre+(cash.materials?.reservedOre??0)+(cash.freight?.reservedOre??0)+principalOre+loans.reduce((n,q)=>n+q.dueInterestOre,0);
 if(!int(claimOre))throw Error('Unsafe creditor claims');
 return {synthetic:true,businessId,minute:w.minute,status:cash.liquidation?'liquidated':decision?'winding-down':'operating',decision:decision?{...decision}:null,cashOre:cash.balanceOre,knownClaimsOre:claimOre,uncoveredClaimsOre:Math.max(0,claimOre-cash.balanceOre),remainingCareerEmployees:workforce,fixedEmployees,employmentLosses:(s.career.losses??[]).filter(e=>e.reason==='business-wind-down'&&roles.some(j=>j.id===e.jobId)).map(e=>({...e})),principalOre,liquidationComplete:!!cash.liquidation,...(cash.liquidation?{liquidation:cash.liquidation}:{}),scope:cash.liquidation?'Consensual estate settlement after available goods are resolved; no statutory priority claim':'Controlled admission freeze; existing obligations and operating costs remain; not statutory bankruptcy or creditor priority settlement'};
}

// 9D-50W: cash-only estate closure. Requires all physical stock and work
// commitments already resolved. All known creditors explicitly consent;
// residual-owner payouts and asset sales are intentionally not inferred.
function validateBusinessLiquidations(s,contracts){
 const w=s.calendar,rows=w.businessLiquidations??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore liquidation history');
 for(const e of rows){
  const h=contracts.find(h=>h.businessId===e?.businessId&&h.operations),wind=businessWindDownAt(w,e?.businessId);
  if(e?.synthetic!==true||e.creditorsAccepted!==true||!h||!wind||seen.has(e.businessId)||typeof e.decisionId!=='string'||!e.decisionId.trim()||!int(e.minute)||e.minute<wind.minute||e.minute>w.minute||!int(e.billsWrittenOffOre)||!Array.isArray(e.bankClaims))throw Error('Invalid liquidation evidence');
  seen.add(e.businessId);
  const bankEvents=(w.savingsBankEvents??[]).filter(x=>x.kind==='business-loan-close'&&x.businessId===e.businessId);
  if(bankEvents.length!==e.bankClaims.length||e.bankClaims.some(q=>bankEvents.filter(x=>x.bankId===q.bankId&&x.loanId===q.loanId&&x.decisionId===e.decisionId&&x.minute===e.minute&&['recoveryOre','writeOffOre','interestWaivedOre'].every(k=>x[k]===q[k])).length!==1))throw Error('Unpaired liquidation claims');
  const cash=businessState(w,h,s.businessStartedMinute);
  if(!cash.liquidation||cash.balanceOre||cash.financing?.loanPrincipalOre>0||cash.operations.arrearsOre||cash.production?.some(p=>p.available||p.reserved||p.wholesaleReserved))throw Error('Unclosed estate');
 }
}
export function settleBusinessLiquidation(s,{synthetic,businessId,decisionId,creditorsAccepted}={}){
 validate(s);
 if(synthetic!==true||creditorsAccepted!==true||typeof decisionId!=='string'||!decisionId.trim()||s.calendar.archive)throw Error('Invalid creditor settlement consent');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);
 if(!h||!businessWindDownAt(w,businessId)||(w.businessLiquidations??[]).some(e=>e.businessId===businessId)||w.freight)throw Error('Missing eligible cash-only estate');
 const cash=businessEconomyReview(next,businessId),wind=businessWindDownReview(next,businessId);
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 if(!cash.ok||cash.equipmentBookValueOre>0||wind.remainingCareerEmployees.length||cash.inventory.available||cash.inventory.reserved||cash.production?.some(p=>p.available||p.reserved||p.wholesaleReserved)||cash.payroll?.reservedWageOre||cash.reservedPayoutOre||cash.materials?.reservedOre||w.legs.some(l=>{
  if(!['active','pending'].includes(l.status))return false;
  const e=w.catalog[bookings.get(l.bookingId)?.eventId];
  return e?.businessEmployment?.businessId===businessId||e?.businessProduct?.businessId===businessId||h.listingIds.includes(e?.id)||h.listingIds.includes(e?.outfitSale?.listingId)||h.listingIds.includes(e?.outfitDonation?.listingId)||materialTerms(w,e,e?.businessEmployment?.production?.input?materialWorkRef(l):w.minute,l.bookingId)?.supplierId===businessId;
 }))throw Error('Estate still has inventory or commitments');
 const banking=savingsBankReview(next),loans=banking.loans.filter(q=>q.businessId===businessId&&q.outstandingPrincipalOre>0).sort((a,b)=>cmp(a.bankId,b.bankId)||cmp(a.loanId,b.loanId));
 const total=loans.reduce((n,q)=>n+q.outstandingPrincipalOre,0);
 if(!int(total)||cash.balanceOre>total)throw Error('Residual assets require separate settlement');
 const allocations=loans.map(q=>{
  const n=BigInt(cash.balanceOre)*BigInt(q.outstandingPrincipalOre),d=BigInt(total);
  return {q,recoveryOre:Number(n/d),remainder:n%d};
 });
 let left=cash.balanceOre-allocations.reduce((n,x)=>n+x.recoveryOre,0);
 allocations.sort((a,b)=>a.remainder>b.remainder?-1:a.remainder<b.remainder?1:cmp(a.q.bankId,b.q.bankId)||cmp(a.q.loanId,b.q.loanId));
 for(const x of allocations)if(left>0){x.recoveryOre++;left--;}
 const bankClaims=allocations.map(({q,recoveryOre})=>({bankId:q.bankId,loanId:q.loanId,recoveryOre,writeOffOre:q.outstandingPrincipalOre-recoveryOre,interestWaivedOre:q.dueInterestOre}));
 const record={synthetic:true,businessId,decisionId,creditorsAccepted:true,minute:w.minute,billsWrittenOffOre:cash.operations.arrearsOre,bankClaims};
 (w.businessLiquidations??=[]).push(record);
 for(const q of bankClaims)(w.savingsBankEvents??=[]).push({synthetic:true,kind:'business-loan-close',businessId,decisionId,minute:w.minute,...q});
 validateBankBusinessJournal(next);validateBusinessLoanAccounts(next,next.businessContracts);validateBusinessLiquidations(next,next.businessContracts);
 return next;
}

// 9D-50X: physical handover of already produced, uncommitted inventory.
// Explicit price is a negotiated estate price, not ordinary sales revenue.
// No transport is inferred: buyer must be present at the authored venue.
function validateBusinessEstateSales(s,contracts){
 const w=s.calendar,rows=w.businessEstateSales??[],seen=new Set(),actors=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore estate inventory history');
 for(const e of rows){
  const h=contracts.find(h=>h.businessId===e?.businessId&&h.operations),wind=businessWindDownAt(w,e?.businessId),closed=(w.businessLiquidations??[]).find(x=>x.businessId===e?.businessId);
  if(e?.synthetic!==true||e.buyerAccepted!==true||e.estateAccepted!==true||typeof e.saleId!=='string'||!e.saleId.trim()||e.ref!==JSON.stringify(['9d50-estate-stock',e.businessId,e.saleId])||seen.has(e.ref)||!h||!wind||!h.products?.some(p=>p.eventId===e.productId)||e.placeId!==h.placeId||!own(s.economy.accounts,e.buyerId)||w.agents[e.buyerId]?.kind!=='npc'||!int(e.minute)||e.minute<wind.minute||e.minute>w.minute||closed&&e.minute>closed.minute||!int(e.units)||!e.units||!int(e.amountOre)||!e.amountOre)throw Error('Invalid estate sale evidence');
  seen.add(e.ref);actors.add(e.buyerId);
 }
 for(const [id,l] of Object.entries(s.economy.accounts))if(l.entries.some(e=>e.kind==='estate-stock-purchase'))actors.add(id);
 for(const id of actors)if(!reconcileEconomy(s,id)?.ok)throw Error('Unreconciled estate purchase');
 for(const h of contracts)if(rows.some(e=>e.businessId===h.businessId)){
  const cash=businessState(w,h,s.businessStartedMinute),proceeds=rows.filter(e=>e.businessId===h.businessId).reduce((n,e)=>n+e.amountOre,0);
  if(!int(proceeds)||cash.estateReceiptsOre!==proceeds||cash.production.reduce((n,p)=>n+(p.estateReceiptsOre??0),0)!==proceeds)throw Error('Unbalanced estate proceeds');
 }
}
export function settleEstateStockSale(s,{synthetic,businessId,saleId,productId,buyerId,units,amountOre,buyerAccepted,estateAccepted}={}){
 validate(s);
 if(synthetic!==true||buyerAccepted!==true||estateAccepted!==true||typeof saleId!=='string'||!saleId.trim()||!int(units)||!units||!int(amountOre)||!amountOre||s.calendar.archive)throw Error('Invalid accepted estate sale');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations),a=w.agents[buyerId],p=h?.products?.find(x=>x.eventId===productId);
 if(!p||!businessWindDownAt(w,businessId)||(w.businessLiquidations??[]).some(e=>e.businessId===businessId)||a?.kind!=='npc'||a.placeId!==h.placeId||w.legs.some(l=>l.actorId===buyerId&&['active','pending'].includes(l.status)))throw Error('Missing settled buyer at estate venue');
 const before=businessState(w,h,next.businessStartedMinute);
 if(productState(w,h,p).available<units||amountOre>estatePurchaseHeadroom(next,buyerId))throw Error('Insufficient available goods or buyer surplus');
 const ref=JSON.stringify(['9d50-estate-stock',businessId,saleId]);
 if((w.businessEstateSales??[]).some(e=>e.ref===ref))throw Error('Duplicate estate sale');
 const e={synthetic:true,buyerAccepted:true,estateAccepted:true,ref,saleId,businessId,productId,buyerId,placeId:h.placeId,units,amountOre,minute:w.minute};
 (w.businessEstateSales??=[]).push(e);
 a.balanceOre-=amountOre;
 next.economy.accounts[buyerId].entries.push({kind:'estate-stock-purchase',ref,businessId,productId,units,amountOre,minute:w.minute,placeId:h.placeId});
 validateBusinessEstateSales(next,next.businessContracts);
 const after=businessState(w,h,next.businessStartedMinute);
 if(after.receiptsOre!==before.receiptsOre||after.balanceOre-before.balanceOre+after.operations.paidOre-before.operations.paidOre!==amountOre)throw Error('Unbalanced estate stock settlement');
 return next;
}
export function estateStockReview(s,businessId){
 validate(s);initializeBusinesses(s);
 const h=(s.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);if(!h)return null;
 const sales=(s.calendar.businessEstateSales??[]).filter(e=>e.businessId===businessId),cash=businessState(s.calendar,h,s.businessStartedMinute);
 return {synthetic:true,businessId,availableProducts:(cash.production??[]).map(p=>({productId:p.eventId,units:p.available})),sales:sales.map(e=>({...e})),proceedsOre:cash.estateReceiptsOre??0,ok:true,scope:'Produced stock transferred to consenting buyers at the estate venue; no equipment, freight inventory or secondhand garment liquidation'};
}

// 9D-50Y: funded multi-employer labor market; keep historical contracts
// and paydays independent of current job affiliation.
function businessCareerJobs(s,businessId){
 return (s.businessCareer?.jobs??[]).filter(j=>s.calendar.catalog[j.eventId]?.businessEmployment?.businessId===businessId);
}
export function businessRecoveryReview(s){
 validate(s);initializeBusinesses(s);
 const c=s.career,w=s.calendar,rows=[];
 const employer=jobId=>w.catalog[c.catalog.jobs.find(j=>j.id===jobId)?.eventId]?.businessEmployment?.businessId??null;
 for(const id of Object.keys(c.actors).sort(cmp)){
  const loss=c.losses.filter(x=>x.actorId===id&&x.reason==='business-wind-down').at(-1);if(!loss)continue;
  const oldBusinessId=employer(loss.jobId),a=c.actors[id],businessId=employer(a.jobId);
  const hire=c.hires.filter(x=>x.actorId===id&&x.day>=loss.day&&x.jobId!==loss.jobId&&x.jobId===a.jobId).at(-1);
  const wages=s.economy.accounts[id].entries.filter(e=>e.kind==='wage-earned'&&hire&&e.minute>=hire.day*1440&&w.bookings.some(b=>b.id===e.ref&&b.eventId===c.catalog.jobs.find(j=>j.id===hire.jobId)?.eventId));
  const recoveryEarnedOre=wages.reduce((n,e)=>n+e.amountOre,0),recoveryPaidOre=wages.filter(e=>Math.ceil(e.minute/10080)*10080<=w.minute).reduce((n,e)=>n+e.amountOre,0);
  if(!int(recoveryEarnedOre)||!int(recoveryPaidOre))throw Error('Unsafe recovery wages');
  rows.push({actorId:id,oldBusinessId,businessId,jobId:a.jobId,lossDay:loss.day,hireDay:hire?.day??null,daysToReemployment:hire?hire.day-loss.day:null,certificates:a.certificates.map(x=>x.certificate),status:hire?'reemployed':'seeking-work',recoveryEarnedOre,recoveryPaidOre});
 }
 return {synthetic:true,minute:w.minute,affected:rows.length,reemployed:rows.filter(r=>r.status==='reemployed').length,seekingWork:rows.filter(r=>r.status==='seeking-work').length,rows,scope:'Authored multi-employer market; no automatic reopening, unverified vacancies or new company creation'};
}

// 9D-50Z: explicit funded establishment on an unused authored venue.
// The enterprise planner supplies consent, demand and affordability gates.
// No automatic incorporation, equipment inventory or new geographic assets.
function businessOrigin(w,id,origin){return (w.businessFormations??[]).find(e=>e.businessId===id)?.minute??origin;}
function businessCareerContract(s,ids){
 return ids.length?{...(ids.length===1?{businessId:ids[0]}:{businessIds:ids}),jobs:structuredClone(s.career.catalog.jobs),marketChanges:structuredClone(s.career.catalog.marketChanges??[]),actorIds:Object.keys(s.career.actors).sort(cmp)}:null;
}
function validateBusinessFormations(s,contracts){
 const w=s.calendar,rows=w.businessFormations??[],ids=new Set(),places=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore formation history');
 for(const e of rows){
  const h=contracts.find(x=>x.businessId===e?.businessId);
  if(e?.synthetic!==true||e.accepted!==true||!h?.operations||h.openingCashOre!==0||h.placeId!==e.placeId||ids.has(e.businessId)||places.has(e.placeId)||contracts.some(x=>x.businessId!==e.businessId&&x.placeId===e.placeId)||!int(e.minute)||e.minute<s.businessStartedMinute||e.minute>w.minute||!int(e.openingCostOre)||!e.openingCostOre||!int(e.capitalOre)||e.capitalOre<=e.openingCostOre||!Array.isArray(e.founders)||!e.founders.length||!Array.isArray(e.events)||e.events.length!==3||e.events.some(x=>JSON.stringify(w.catalog[x.id])!==JSON.stringify(x))||JSON.stringify(s.career.catalog.jobs.find(j=>j.id===e.job.id))!==JSON.stringify(e.job))throw Error('Invalid formation evidence');
  ids.add(e.businessId);places.add(e.placeId);
  const capital=(w.businessCapital??[]).filter(x=>x.businessId===e.businessId&&x.roundId==='formation');
  if(capital.length!==e.founders.length||capital.some(x=>x.minute!==e.minute)||e.founders.some(f=>capital.filter(x=>x.actorId===f.actorId&&x.amountOre===f.contributionOre).length!==1)||capital.reduce((n,x)=>n+x.amountOre,0)!==e.capitalOre)throw Error('Unfunded formation evidence');
  if((w.businessCapital??[]).some(x=>x.businessId===e.businessId&&x.minute<e.minute))throw Error('Capital before formation');
  const cash=businessState(w,h,s.businessStartedMinute);
  if(cash.formationCostOre!==e.openingCostOre)throw Error('Unreconciled formation expense');
 }
}
export function establishEnterprise(s,{synthetic,accepted,plan,listing,workEvent,productEvent,job,customers=[]}={}){
 validate(s);
 if(synthetic!==true||accepted!==true||s.calendar.archive||s.calendar.freight||!Array.isArray(customers)||!Object.keys(s.career.actors).length)throw Error('Invalid accepted enterprise establishment');
 const next=structuredClone(s);initializeBusinesses(next);
 next.businessContracts??=[];
 const w=next.calendar,now=w.minute,review=enterpriseFormationReview(next,[plan]).plans[0];
 if(!review.eligible)throw Error('Enterprise formation constraints failed');
 const id=plan.businessId,events=[listing,workEvent,productEvent];
 if(events.some(e=>!e||typeof e.id!=='string'||!e.id.trim()||own(w.catalog,e.id)||e.placeId!==plan.placeId)||new Set(events.map(e=>e.id)).size!==3)throw Error('Invalid new enterprise events');
 const q=listing.outfitPurchase?.secondhand,b=q?.business;
 if(b?.id!==id||b.openingCashOre!==0||q.stock!==0||!merchantListing(listing)||!b.operations||workEvent.businessEmployment?.businessId!==id||workEvent.businessEmployment?.production?.eventId!==productEvent.id||workEvent.businessEmployment?.production?.input||workEvent.businessEmployment?.production?.freightInputs||productEvent.businessProduct?.businessId!==id||job?.eventId!==workEvent.id||!int(job.opensDay)||job.opensDay<=Math.floor(now/1440))throw Error('Invalid authored enterprise operation');
 if(!int(job.positions)||!job.positions||!int(workEvent.businessEmployment.wageOrePerHour)||job.wageOrePerHour!==workEvent.businessEmployment.wageOrePerHour||!int(workEvent.durationMinutes)||!int(plan.firstPayrollOre)||job.positions*Math.floor(job.wageOrePerHour*workEvent.durationMinutes/60)>plan.firstPayrollOre||b.operations.rentOre+b.operations.utilitiesOre+b.operations.otherOre>plan.firstFixedOre||plan.workingCapitalOre<plan.firstPayrollOre+plan.firstFixedOre+b.operations.cashReserveOre)throw Error('Formation working capital insufficient for authored jobs');
 if(job.positions*workEvent.businessEmployment.production.units!==plan.outputCapacityUnits||plan.firstMaterialOre!==0)throw Error('Unsupported formation production capacity or inputs');
 // New jobs are explicitly authored and all linked roles stay in the
 // same career market; no existing job or business contract is replaced.
 for(const e of events)Object.defineProperty(w.catalog,e.id,{value:structuredClone(e),enumerable:true,writable:true,configurable:true});
 next.career.catalog.jobs.push(structuredClone(job));validateCareerCatalog(w,next.career.catalog);
 const prior=next.businessContracts,contracts=businessContracts(w);
 if(contracts.length!==prior.length+1||prior.some(h=>JSON.stringify(contracts.find(x=>x.businessId===h.businessId))!==JSON.stringify(h)))throw Error('Existing business changed');
 next.businessContracts=contracts;
 const linked=next.career.catalog.jobs.filter(j=>w.catalog[j.eventId]?.businessEmployment);
 if(linked.length!==next.career.catalog.jobs.length)throw Error('Mixed funded and unfunded career market');
 next.businessCareer=businessCareerContract(next,[...new Set(linked.map(j=>w.catalog[j.eventId].businessEmployment.businessId))].sort(cmp));
 if(next.businessStartedMinute===undefined){next.businessStartedMinute=now;w.businessStartedMinute=now;}
 const seen=new Set();
 for(const f of customers){
  if(f?.accepted!==true||!own(next.economy.accounts,f.actorId)||seen.has(f.actorId)||next.profiles[f.actorId].businessDemand!==undefined||f.policy?.synthetic!==true||JSON.stringify(f.policy.eventIds)!==JSON.stringify([productEvent.id]))throw Error('Invalid accepted new customer policy');
  seen.add(f.actorId);next.profiles[f.actorId].businessDemand=structuredClone(f.policy);
 }
 next.businessCustomers=Object.entries(next.profiles).filter(([,p])=>p.businessDemand!==undefined).map(([actorId,p])=>({actorId,policy:structuredClone(p.businessDemand)})).sort((a,b)=>cmp(a.actorId,b.actorId));
 // Transfer paid-in capital exactly once, using the existing reconciled
 // household entries and ownership units. Start with no fictional cash.
 const founders=plan.founders.map(f=>({actorId:f.actorId,contributionOre:f.contributionOre})).sort((a,b)=>cmp(a.actorId,b.actorId));
 for(const f of founders){
  if(f.contributionOre>estatePurchaseHeadroom(next,f.actorId))throw Error('Founder surplus changed');
  const ref=JSON.stringify(['9d50-capital',id,'formation',f.actorId]);
  (w.businessCapital??=[]).push({synthetic:true,ref,businessId:id,roundId:'formation',actorId:f.actorId,amountOre:f.contributionOre,minute:now});
  w.agents[f.actorId].balanceOre-=f.contributionOre;
  next.economy.accounts[f.actorId].entries.push({kind:'business-capital-contribution',ref,businessId:id,amountOre:f.contributionOre,minute:now});
 }
 (w.businessFormations??=[]).push({synthetic:true,accepted:true,businessId:id,placeId:plan.placeId,minute:now,openingCostOre:review.openingCostOre,capitalOre:review.capitalOre,founders,events:structuredClone(events),job:structuredClone(job),observedDemandUnits:plan.observedDemandUnits,minimumDemandUnits:plan.minimumDemandUnits,customers:structuredClone(customers)});
 initializeBusinesses(next);
 const cash=businessState(w,contracts.find(h=>h.businessId===id),next.businessStartedMinute);
 if(cash.balanceOre!==review.openingCashProposalOre||cash.receiptsOre!==0)throw Error('Unbalanced new enterprise');
 return next;
}
export function enterpriseEstablishmentReview(s){
 validate(s);initializeBusinesses(s);
 return {synthetic:true,minute:s.calendar.minute,enterprises:(s.calendar.businessFormations??[]).map(e=>{
  const cash=businessState(s.calendar,s.businessContracts.find(h=>h.businessId===e.businessId),s.businessStartedMinute);
  return {businessId:e.businessId,placeId:e.placeId,establishedMinute:e.minute,capitalOre:e.capitalOre,openingCostOre:e.openingCostOre,cashOre:cash.balanceOre,receiptsOre:cash.receiptsOre,observedDemandUnits:e.observedDemandUnits,jobId:e.job.id,employed:Object.values(s.career.actors).filter(a=>a.jobId===e.job.id).length};
 }),scope:'Accepted authored formation plans; demand input is supplied by the plan, not discovered automatically; equipment and setup are cash expenses, not tracked physical assets'};
}

// 9D-51C: opted-in production admission responds to observed commercial
// demand and uncommitted inventory. It does not cancel work, dismiss people,
// alter wages, set prices, or bypass ordinary cash/material/location checks.
function validateProductionResponsePolicies(s,contracts){
 const w=s.calendar,rows=w.productionResponsePolicies??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore production response history');
 for(const p of rows){
  const h=contracts.find(x=>x.businessId===p?.businessId),key=JSON.stringify([p?.businessId,p?.productId]);
  if(p?.synthetic!==true||p.accepted!==true||!h?.operations||!h.products?.some(x=>x.eventId===p.productId)||seen.has(key)||!int(p.minute)||p.minute<businessOrigin(w,h.businessId,s.businessStartedMinute)||p.minute>w.minute||!int(p.periodDays)||p.periodDays<1||p.periodDays>90||!int(p.coverPeriods)||p.coverPeriods<1||p.coverPeriods>12||!int(p.bootstrapUnits)||!int(p.minimumStockUnits)||!int(p.maximumStockUnits)||p.maximumStockUnits<1||p.minimumStockUnits>p.maximumStockUnits||p.bootstrapUnits>p.maximumStockUnits||!int(p.maximumProductionUnits)||p.maximumProductionUnits<1||!int(p.maximumStockUnits+p.maximumProductionUnits))throw Error('Invalid production response policy');
  seen.add(key);
 }
}
export function enableProductionResponse(s,terms){
 validate(s);
 if(terms?.synthetic!==true||terms.accepted!==true||s.calendar.archive)throw Error('Accepted synthetic production policy required');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar;
 if(businessWindDownAt(w,terms.businessId))throw Error('Business winding down');
 const p={synthetic:true,accepted:true,businessId:terms.businessId,productId:terms.productId,minute:w.minute,periodDays:terms.periodDays,coverPeriods:terms.coverPeriods,bootstrapUnits:terms.bootstrapUnits,minimumStockUnits:terms.minimumStockUnits,maximumStockUnits:terms.maximumStockUnits,maximumProductionUnits:terms.maximumProductionUnits};
 (w.productionResponsePolicies??=[]).push(p);
 validateProductionResponsePolicies(next,next.businessContracts??[]);
 return next;
}
function productionResponseRow(s,h,p,nextUnits){
 const w=s.calendar,now=w.minute,origin=businessOrigin(w,h.businessId,s.businessStartedMinute),period=p.periodDays*1440;
 const elapsedPeriods=Math.floor((now-origin)/period),periodStart=origin+elapsedPeriods*period,priorStart=periodStart-period;
 const product=h.products.find(x=>x.eventId===p.productId),stock=productState(w,h,product),bookings=new Map(w.bookings.map(b=>[b.id,b])),jobs=new Map(h.employmentEvents.filter(j=>j.production?.eventId===p.productId).map(j=>[j.eventId,j.production.units]));
 let priorRetailUnits=0,priorWholesaleUnits=0,committedProductionUnits=0,pendingProductionUnits=0;
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const eventId=bookings.get(l.bookingId)?.eventId;
  if(l.status==='completed'&&elapsedPeriods>0&&l.end>priorStart&&l.end<=periodStart){
   if(eventId===p.productId&&l.bookingId.startsWith('["9d48-product",'))priorRetailUnits+=product.units;
   const e=w.catalog[eventId],input=materialTerms(w,e,e?.businessEmployment?.production?.input?materialWorkRef(l):w.minute,l.bookingId);if(input?.productId===p.productId)priorWholesaleUnits+=input.units;
  }
  if(jobs.has(eventId)&&l.bookingId.startsWith('["work8g",')){
   const decision=materialWorkRef(l),units=productionUnitsAt(w,eventId,l.actorId,decision,jobs.get(eventId));
   if(!int(decision)||decision>now)throw Error('Invalid production decision history');
   if(decision>=Math.max(periodStart,p.minute))committedProductionUnits+=units;
   if(['pending','active'].includes(l.status))pendingProductionUnits+=units;
  }
 }
 const observed=elapsedPeriods>0,priorSalesUnits=priorRetailUnits+priorWholesaleUnits;
 const requested=observed?Math.max(p.minimumStockUnits,priorSalesUnits*p.coverPeriods):Math.max(p.minimumStockUnits,p.bootstrapUnits);
 const targetStockUnits=Math.min(p.maximumStockUnits,requested),projectedStockUnits=stock.available+pendingProductionUnits;
 if(![priorRetailUnits,priorWholesaleUnits,priorSalesUnits,requested,committedProductionUnits,pendingProductionUnits,projectedStockUnits,projectedStockUnits+nextUnits,committedProductionUnits+nextUnits].every(int))throw Error('Unsafe production response quantities');
 const reason=businessWindDownAt(w,h.businessId)?'winding-down':committedProductionUnits+nextUnits>p.maximumProductionUnits?'period-capacity':projectedStockUnits>=targetStockUnits?'stock-target-met':projectedStockUnits+nextUnits>p.maximumStockUnits?'stock-capacity':'within-target';
 return {businessId:h.businessId,productId:p.productId,minute:now,periodStart,periodEnd:periodStart+period,observed,priorRetailUnits,priorWholesaleUnits,priorSalesUnits,targetStockUnits,availableUnits:stock.available,pendingProductionUnits,projectedStockUnits,committedProductionUnits,maximumProductionUnits:p.maximumProductionUnits,nextUnits,allowNextBlock:reason==='within-target',reason};
}
export function productionResponseReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const h=(next.businessContracts??[]).find(x=>x.businessId===businessId);if(!h)return null;
 const policies=(next.calendar.productionResponsePolicies??[]).filter(p=>p.businessId===businessId);
 return {synthetic:true,businessId,minute:next.calendar.minute,products:policies.map(p=>productionResponseRow(next,h,p,Math.min(...h.employmentEvents.filter(j=>j.production?.eventId===p.productId).map(j=>j.production.units)))),scope:'Prior complete commercial sales and stock-based admission of new work; no cancellation, wage changes or automatic hiring decisions'};
}

 // Explicitly accepted publication from an existing production policy.
 // Wholesale contracts keep their authored base price.
 export function publishRetailPrice(s,terms){
  validate(s);
  if(terms?.synthetic!==true||terms.accepted!==true||s.calendar.archive)throw Error('Accepted synthetic retail price required');
  const next=structuredClone(s);initializeBusinesses(next);
  const w=next.calendar,h=(next.businessContracts??[]).find(x=>x.businessId===terms.businessId),p=(w.productionResponsePolicies??[]).find(x=>x.businessId===terms.businessId&&x.productId===terms.productId);
  if(!h||!p||businessWindDownAt(w,h.businessId))throw Error('Missing active production policy');
  const product=h.products.find(x=>x.eventId===p.productId),e=productionResponseRow(next,h,p,0);
  const previousPriceOre=retailPriceAt(w,p.productId,w.minute);
  const q=reviewMarketPrice({...e,synthetic:true},{...terms,currentPriceOre:previousPriceOre,unitsPerPack:product.units});
  // A cheaper stocked competitor can justify a bounded price reduction, never a sale below the authored cost floor.
  if(terms.competitorProductIds!==undefined){
   if(!Array.isArray(terms.competitorProductIds)||terms.competitorProductIds.includes(p.productId))throw Error('Invalid competitor list');
   const rivals=comparableRetailProducts(next,[p.productId,...terms.competitorProductIds]).filter(r=>r.productId!==p.productId&&r.available);
   const cheapest=Math.min(...rivals.map(r=>r.priceOre));
   if(q.proposedPriceOre!==null&&cheapest<q.proposedPriceOre){
    const lower=Math.max(terms.minPriceOre,q.costFloorOre,previousPriceOre-Math.floor(previousPriceOre*terms.stepBps/10000));
    q.proposedPriceOre=Math.max(lower,cheapest);
   }
  }
  if(!e.observed||q.proposedPriceOre===null)throw Error('No observed feasible retail price');
  const prior=(w.retailPriceHistory??[]).filter(x=>x.productId===p.productId).at(-1);
  if(prior&&(prior.periodStart>=e.periodStart||prior.effectiveMinute>w.minute))throw Error('Retail price already published for period');
  (w.retailPriceHistory??=[]).push({synthetic:true,businessId:h.businessId,productId:p.productId,publishedMinute:w.minute,effectiveMinute:w.minute+1,periodStart:e.periodStart,previousPriceOre,priceOre:q.proposedPriceOre});
  validateRetailPrices(w);return next;
 }


// 9D-51D3: explicit equal-pack substitute groups; no inferred equivalence.
// The same retail price, stock and route data are used by the purchase planner.
function comparableRetailProducts(s,ids){
 const w=s.calendar;
 if(!Array.isArray(ids)||ids.length<2||ids.length>40||new Set(ids).size!==ids.length||w.archive)throw Error('Invalid substitute group');
 const rows=ids.map(id=>{
  const h=(s.businessContracts??[]).find(h=>h.products?.some(p=>p.eventId===id)),p=h?.products.find(p=>p.eventId===id);
  if(!p)throw Error('Unknown substitute product');
  const stock=productState(w,h,p);
  return {productId:id,businessId:h.businessId,placeId:h.placeId,unitsPerPack:p.units,priceOre:retailPriceAt(w,id,w.minute),availableUnits:stock.available,available:stock.available>=p.units&&!businessWindDownAt(w,h.businessId)};
 });
 if(new Set(rows.map(r=>r.businessId)).size!==rows.length||rows.some(r=>r.unitsPerPack!==rows[0].unitsPerPack))throw Error('Substitutes require independent firms and equal packs');
 return rows;
}
export function retailCompetitionReview(s,{synthetic,productIds,windowDays=7,actorId=null}={}){
 validate(s);if(synthetic!==true||!int(windowDays)||windowDays<1||windowDays>90)throw Error('Invalid retail competition review');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,rows=comparableRetailProducts(next,productIds),since=Math.max(0,w.minute-windowDays*1440),bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const a=actorId===null?null:w.agents[actorId],q=actorId===null?null:next.profiles[actorId]?.businessDemand;
 if(actorId!==null&&(!a||!q))throw Error('Missing retail customer');
 for(const r of rows){
  const sales=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&l.end>since&&l.end<=w.minute&&l.bookingId.startsWith('["9d48-product",')&&bookings.get(l.bookingId)?.eventId===r.productId);
  r.soldUnits=sales.length*r.unitsPerPack;r.salesOre=sales.reduce((n,l)=>n+l.priceOre,0);
  if(!int(r.soldUnits)||!int(r.salesOre))throw Error('Unsafe retail sales');
  if(a){
   const out=route(w,a,a.homeId,r.placeId),back=route(w,a,r.placeId,a.homeId);
   r.tripOre=out&&back?out.costOre+back.costOre:null;
   r.deliveredPriceOre=r.tripOre===null?null:r.tripOre+r.priceOre;
   if(r.deliveredPriceOre!==null&&!int(r.deliveredPriceOre))throw Error('Unsafe delivered price');
   const used=productPurchaseLegs(w,actorId,Math.floor(w.minute/10080)).reduce((n,l)=>n+l.priceOre,0);
   r.withinBudget=r.available&&q.eventIds.includes(r.productId)&&r.deliveredPriceOre!==null&&r.deliveredPriceOre<=q.maxTripOre&&r.deliveredPriceOre<=q.weeklyBudgetOre-used&&canSpendDiscretionary(next,actorId,r.deliveredPriceOre);
   if(q.choicePolicy&&q.eventIds.includes(r.productId)&&r.deliveredPriceOre!==null){
    const preference=retailChoiceScore(w,actorId,q,r.productId,r.businessId,r.deliveredPriceOre,out.minutes+back.minutes);
    r.preferenceScore=preference.score;r.withinWillingness=preference.willing;r.loyalty=preference.loyalty;
   }
  }
 }
 const totalUnits=rows.reduce((n,r)=>n+r.soldUnits,0),totalSalesOre=rows.reduce((n,r)=>n+r.salesOre,0);
 if(!int(totalUnits)||!int(totalSalesOre))throw Error('Unsafe retail market totals');
 for(const r of rows)r.unitShareBps=totalUnits?Number(BigInt(r.soldUnits)*10000n/BigInt(totalUnits)):null;
 const options=rows.filter(r=>a?r.withinBudget:r.available).sort((a,b)=>(a.deliveredPriceOre??a.priceOre)-(b.deliveredPriceOre??b.priceOre)||cmp(a.productId,b.productId));
 const preferred=options.filter(r=>r.withinWillingness!==false).sort((a,b)=>(a.preferenceScore??a.deliveredPriceOre??a.priceOre)-(b.preferenceScore??b.deliveredPriceOre??b.priceOre)||(a.deliveredPriceOre??a.priceOre)-(b.deliveredPriceOre??b.priceOre)||cmp(a.productId,b.productId));
 return {synthetic:true,authority:'review-only',minute:w.minute,sinceMinute:since,actorId,totalUnits,totalSalesOre,products:rows.sort((a,b)=>cmp(a.productId,b.productId)),lowestPriceProductId:options[0]?.productId??null,...(q?.choicePolicy?{preferredProductId:preferred[0]?.productId??null}:{}),scope:'Authored equal-pack substitutes; completed retail sales only; affordability is not a calendar reservation'};
}


// 9D-51D4: authored preference weights, distinct from money or actual quality.
// A bounded loyalty credit comes only from a completed purchase in the last 28 days.
// Lower score is preferred; all budget, stock and calendar guards still apply.
function validateRetailChoice(q,contracts){
 const p=q.choicePolicy;if(p===undefined)return;
 if(p?.synthetic!==true||!int(p.priceSensitivityBps)||p.priceSensitivityBps<1000||p.priceSensitivityBps>20000||!int(p.qualityPremiumOre)||p.qualityPremiumOre>10000000||!int(p.loyaltyPremiumOre)||p.loyaltyPremiumOre>10000000||!int(p.travelMinuteOre)||p.travelMinuteOre>100000||!Array.isArray(p.products)||p.products.length!==q.eventIds.length||new Set(p.products.map(x=>x?.productId)).size!==p.products.length||p.products.some(x=>!q.eventIds.includes(x?.productId)||!int(x.quality)||x.quality>100||!int(x.willingnessOre)||x.willingnessOre<1||x.willingnessOre>100000000))throw Error('Invalid retail choice policy');
 const packs=q.eventIds.map(id=>contracts.flatMap(h=>h.products??[]).find(x=>x.eventId===id)?.units);
 if(packs.some(n=>!int(n)||n!==packs[0]))throw Error('Retail preferences require equal pack sizes');
}
function retailChoiceScore(w,id,q,productId,businessId,total,travelMinutes){
 const p=q.choicePolicy;
 if(!p)return {willing:true,score:total,loyalty:false};
 const x=p.products.find(x=>x.productId===productId);
 if(!x||!int(total)||!int(travelMinutes)||w.archive)throw Error('Invalid retail preference evidence');
 const since=Math.max(0,w.minute-28*1440),bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const loyal=w.legs.some(l=>l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end>since&&l.end<=w.minute&&l.bookingId.startsWith('["9d48-product",')&&w.catalog[bookings.get(l.bookingId)?.eventId]?.businessProduct?.businessId===businessId);
 const score=Number(BigInt(total)*BigInt(p.priceSensitivityBps)/10000n)+travelMinutes*p.travelMinuteOre-Math.floor(x.quality*p.qualityPremiumOre/100)-(loyal?p.loyaltyPremiumOre:0);
 if(!Number.isSafeInteger(score))throw Error('Unsafe retail preference score');
 return {willing:total<=x.willingnessOre,score,loyalty:loyal};
}


// 9D-51E1: bounded, read-only wage negotiation for existing certified roles.
// Offers are not employment contracts; historical rates remain untouched.
export function businessWageNegotiationReview(s,{synthetic,businessId,jobId,minimumWageOrePerHour,maximumWageOrePerHour,stepBps,priceIndexBps,reservationWageOrePerHour}={}){
 validate(s);
 if(synthetic!==true||!int(minimumWageOrePerHour)||minimumWageOrePerHour<1||!int(maximumWageOrePerHour)||maximumWageOrePerHour<minimumWageOrePerHour||!int(stepBps)||stepBps<1||stepBps>2000||!int(priceIndexBps)||priceIndexBps<5000||priceIndexBps>20000||!int(reservationWageOrePerHour)||reservationWageOrePerHour<1||s.calendar.archive)throw Error('Invalid synthetic wage negotiation');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId),job=businessCareerJobs(next,businessId).find(j=>j.id===jobId);
 if(!h||!job||businessWindDownAt(w,businessId))throw Error('Missing active employer role');
 const current=job.wageOrePerHour,day=Math.floor(w.minute/1440),duration=w.catalog[job.eventId].durationMinutes,ceil=(a,b)=>Number((BigInt(a)+BigInt(b)-1n)/BigInt(b)),safe=n=>{if(!int(n))throw Error('Unsafe wage negotiation amount');return n};
 if(current<minimumWageOrePerHour||current>maximumWageOrePerHour)throw Error('Existing wage outside negotiation bounds');
 const step=Number(BigInt(current)*BigInt(stepBps)/10000n),lower=Math.max(minimumWageOrePerHour,current-step),upper=Math.min(maximumWageOrePerHour,safe(current+step));
 const purchasingPowerTargetOrePerHour=ceil(BigInt(current)*BigInt(priceIndexBps),10000);
 const qualified=[],incumbents=[],rivals=[];
 for(const [actorId,a] of Object.entries(next.career.actors)){
  const p=next.profiles[actorId],eligible=job.requires.every(cert=>a.certificates.some(x=>x.certificate===cert))&&effectiveInterests(p).includes(job.topicId);
  if(a.jobId===jobId)incumbents.push(actorId);
  else if(eligible&&job.opensDay<=day&&!w.legs.some(l=>l.actorId===actorId&&['pending','active'].includes(l.status)))qualified.push(actorId);
 }
 for(const j of next.career.catalog.jobs){
  const e=w.catalog[j.eventId],owner=e?.businessEmployment?.businessId;
  if(!owner||owner===businessId||businessWindDownAt(w,owner)||j.opensDay>day||j.topicId!==job.topicId||JSON.stringify([...j.requires].sort())!==JSON.stringify([...job.requires].sort()))continue;
  const other=(next.businessContracts??[]).find(x=>x.businessId===owner);
  const vacant=Math.max(0,jobCapacityForNegotiation(next,j,day)-Object.values(next.career.actors).filter(a=>a.jobId===j.id).length);
  if(!vacant||!other)continue;
  const block=safe(Math.floor(j.wageOrePerHour*e.durationMinutes/60)+(materialTerms(w,e)?.costOre??0));
  const available=businessState(w,other,next.businessStartedMinute).availableOre,existing=negotiationExistingBlockCost(next,other,null);
  if(block>0&&available-existing>=block)rivals.push({jobId:j.id,businessId:owner,wageOrePerHour:j.wageOrePerHour});
 }
 const competitorWageOrePerHour=rivals.length?Math.max(...rivals.map(x=>x.wageOrePerHour)):null;
 const requestedWageOrePerHour=Math.max(reservationWageOrePerHour,purchasingPowerTargetOrePerHour,competitorWageOrePerHour??0);
 const availableOre=businessState(w,h,next.businessStartedMinute).availableOre,otherBlockCostOre=negotiationExistingBlockCost(next,h,job.id);
 const capacity=jobCapacityForNegotiation(next,job,day),openPositions=Math.max(0,capacity-incumbents.length);
 const candidateCount=qualified.filter(id=>{const old=next.career.catalog.jobs.find(j=>j.id===next.career.actors[id].jobId);return !old||old.wageOrePerHour<requestedWageOrePerHour;}).length;
 const plannedPositions=incumbents.length+Math.min(openPositions,candidateCount),materialPerBlock=materialTerms(w,w.catalog[job.eventId])?.costOre??0;
 const wageFundsOre=Math.max(0,availableOre-otherBlockCostOre-safe(plannedPositions*materialPerBlock));
 const maxFundedWageOrePerHour=plannedPositions?Number((BigInt(Math.floor(wageFundsOre/plannedPositions)+1)*60n-1n)/BigInt(duration)):null;
 const candidate=Math.min(upper,requestedWageOrePerHour,maxFundedWageOrePerHour??upper);
 const proposedWageOrePerHour=plannedPositions&&capacity>0&&candidate>=lower&&candidate>=reservationWageOrePerHour?Math.max(lower,candidate):null;
 return {synthetic:true,authority:'proposal-only',minute:w.minute,businessId,jobId,currentWageOrePerHour:current,purchasingPowerTargetOrePerHour,requestedWageOrePerHour,competitorWageOrePerHour,qualifiedApplicants:qualified.sort(cmp),incumbents:incumbents.sort(cmp),rivals,capacity,openPositions,plannedPositions,availableOre,otherBlockCostOre,maxFundedWageOrePerHour,proposedWageOrePerHour,workerTargetMet:proposedWageOrePerHour!==null&&proposedWageOrePerHour>=requestedWageOrePerHour,changesExistingContracts:false,scope:'Explicit price-index and reservation-wage scenario; one-block financing, no binding offer or wage change'};
}
function jobCapacityForNegotiation(s,j,day){
 if(day<j.opensDay)return 0;
 return (s.career.catalog.marketChanges??[]).filter(x=>x.jobId===j.id&&x.day<=day).sort((a,b)=>a.day-b.day).at(-1)?.positions??j.positions;
}
function negotiationExistingBlockCost(s,h,excludedJob){
 const w=s.calendar,block=(j,id)=>Math.floor(employmentWageAt(w,j.eventId,id,w.minute,j.wageOrePerHour)*w.catalog[j.eventId].durationMinutes/60)+(materialTerms(w,w.catalog[j.eventId])?.costOre??0);
 let cost=0;
 for(const [id,a] of Object.entries(s.career.actors)){
  const j=s.career.catalog.jobs.find(j=>j.id===a.jobId);
  if(j&&j.id!==excludedJob&&w.catalog[j.eventId].businessEmployment?.businessId===h.businessId)cost+=block(j,id);
 }
 for(const a of s.businessEmployees??[])if(a.businessId===h.businessId)cost+=block(a.work,a.actorId);
 if(!int(cost))throw Error('Unsafe existing wage commitments');return cost;
}


// 9D-51E2: one individually accepted standing supplement per actor/role.
// No changes to base role, certification, advertised wage or past reservations.
// Production roles are excluded until their separate capacity cost model
// can consume individual wage agreements.
function validateBusinessWageAgreements(s,contracts){
 const w=s.calendar,rows=w.businessWageAgreements??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore wage agreement history');
 if(!rows.length)return;
 for(const q of rows){
  const h=contracts.find(h=>h.businessId===q?.businessId),e=h?.employmentEvents?.find(e=>e.eventId===q.eventId),j=s.career.catalog.jobs.find(j=>j.id===q?.jobId),a=s.career.actors[q?.actorId],key=JSON.stringify([q?.actorId,q?.eventId]);
  if(q?.synthetic!==true||q.employerAccepted!==true||q.workerAccepted!==true||!e||e.production!==undefined||!j||j.eventId!==e.eventId||!a||!s.economy.accounts[q.actorId]||seen.has(key)||!int(q.publishedMinute)||q.publishedMinute<s.businessStartedMinute||q.publishedMinute>w.minute||!int(q.effectiveMinute)||q.effectiveMinute!==q.publishedMinute+(q.offerId?0:1)||q.baseWageOrePerHour!==j.wageOrePerHour||!int(q.wageOrePerHour)||q.wageOrePerHour<=q.baseWageOrePerHour||q.wageOrePerHour>Math.floor(q.baseWageOrePerHour*1.2)||!int(q.wageOrePerHour*e.durationMinutes)||!int(q.hireDay)||q.hireDay>Math.floor(q.publishedMinute/1440)||!s.career.hires.some(x=>x.actorId===q.actorId&&x.jobId===q.jobId&&x.day===q.hireDay))throw Error('Invalid business wage agreement');
  if(q.offerId&&!((w.businessWageOffers??[]).some(o=>o.offerId===q.offerId&&o.jobId===q.jobId&&o.wageOrePerHour===q.wageOrePerHour&&o.effectiveMinute<=q.publishedMinute&&q.publishedMinute<o.expiresMinute&&q.hireDay*1440===q.publishedMinute)))throw Error('Invalid accepted advertised wage');
  seen.add(key);
 }
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const e=w.catalog[bookings.get(l.bookingId)?.eventId];
  if(!e?.businessEmployment||!seen.has(JSON.stringify([l.actorId,e.id])))continue;
  const ref=JSON.parse(l.bookingId),rate=employmentWageAt(w,e.id,l.actorId,ref[2],e.businessEmployment.wageOrePerHour),amount=Math.floor(rate*e.durationMinutes/60);
  const reservations=s.economy.accounts[l.actorId]?.reservations.filter(r=>r.bookingId===l.bookingId)??[];
  if(ref[0]!=='work8g'||ref[1]!==l.actorId||ref[2]>l.start||reservations.length!==1||reservations[0].eventId!==e.id||reservations[0].minutes!==e.durationMinutes||reservations[0].wageOre!==amount)throw Error('Changed agreed wage reservation');
 }
}
export function settleBusinessWageAgreements(s,{synthetic,employerAccepted,acceptedActorIds,terms}={}){
 validate(s);
 if(synthetic!==true||employerAccepted!==true||!Array.isArray(acceptedActorIds)||!acceptedActorIds.length||new Set(acceptedActorIds).size!==acceptedActorIds.length||s.calendar.archive)throw Error('Explicit individual wage consent required');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,r=businessWageNegotiationReview(next,terms),h=next.businessContracts.find(h=>h.businessId===r.businessId),j=next.career.catalog.jobs.find(j=>j.id===r.jobId),e=w.catalog[j.eventId];
 if(e.businessEmployment.production!==undefined||r.proposedWageOrePerHour===null||r.proposedWageOrePerHour<=r.currentWageOrePerHour||acceptedActorIds.some(id=>!r.incumbents.includes(id)||(w.businessWageAgreements??[]).some(q=>q.actorId===id&&q.eventId===e.id)))throw Error('Missing eligible new wage agreement');
 // Independently fund all current incumbents using the already agreed
 // rate (including a same-minute prospective agreement) or the new rate.
 const all=w.businessWageAgreements??[],selected=new Set(acceptedActorIds),rate=r.proposedWageOrePerHour;
 const blockCost=r.incumbents.reduce((n,id)=>n+Math.floor((selected.has(id)?rate:all.find(q=>q.actorId===id&&q.eventId===e.id)?.wageOrePerHour??j.wageOrePerHour)*e.durationMinutes/60),r.otherBlockCostOre);
 if(!int(blockCost)||blockCost>r.availableOre)throw Error('Insufficient funds for agreed wage blocks');
 for(const actorId of [...acceptedActorIds].sort(cmp)){
  const hire=next.career.hires.filter(x=>x.actorId===actorId&&x.jobId===j.id).at(-1);
  if(!hire)throw Error('Missing employment evidence');
  (w.businessWageAgreements??=[]).push({synthetic:true,employerAccepted:true,workerAccepted:true,actorId,businessId:h.businessId,jobId:j.id,eventId:e.id,hireDay:hire.day,publishedMinute:w.minute,effectiveMinute:w.minute+1,baseWageOrePerHour:j.wageOrePerHour,wageOrePerHour:rate});
 }
 validateBusinessWageAgreements(next,next.businessContracts);return next;
}


// 9D-51E3: finite-lived employer offers, accepted only at a funded hire.
// Advertised rates do not alter incumbents' contracts or base catalogs.
function validateBusinessWageOffers(s,contracts){
 const w=s.calendar,rows=w.businessWageOffers??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore wage offer history');
 for(const p of Object.values(s.profiles)){
  const n=p.careerPolicy?.reservationWageOrePerHour;
  if(n!==undefined&&(!int(n)||n<1||n>100000000))throw Error('Invalid worker reservation wage');
 }
 for(const q of rows){
  const h=contracts.find(h=>h.businessId===q?.businessId),j=s.career.catalog.jobs.find(j=>j.id===q?.jobId),e=h?.employmentEvents?.find(e=>e.eventId===j?.eventId);
  if(q?.synthetic!==true||q.employerAccepted!==true||typeof q.offerId!=='string'||!q.offerId.length||seen.has(q.offerId)||!e||e.production!==undefined||!int(q.publishedMinute)||q.publishedMinute<s.businessStartedMinute||q.publishedMinute>w.minute||q.effectiveMinute!==q.publishedMinute+1||!int(q.expiresMinute)||q.expiresMinute<=q.effectiveMinute||q.expiresMinute-q.effectiveMinute>30*1440||!int(q.wageOrePerHour)||q.wageOrePerHour<=j.wageOrePerHour||q.wageOrePerHour>Math.floor(j.wageOrePerHour*1.2)||!int(q.wageOrePerHour*e.durationMinutes))throw Error('Invalid advertised wage');
  if(rows.some(o=>o!==q&&o.jobId===q.jobId&&o.effectiveMinute<q.expiresMinute&&q.effectiveMinute<o.expiresMinute))throw Error('Overlapping advertised wages');
  seen.add(q.offerId);
 }
}
function activeBusinessWageOffer(s,j){
 return (s.calendar.businessWageOffers??[]).find(o=>o.jobId===j.id&&o.effectiveMinute<=s.calendar.minute&&s.calendar.minute<o.expiresMinute);
}
function advertisedBusinessWage(s,j){return activeBusinessWageOffer(s,j)?.wageOrePerHour??j.wageOrePerHour;}
function mayApplyForBusinessWage(s,j,id){
 // Rehiring into a previously supplemented role needs explicit new terms.
 return !s.profiles[id].freightEmployment&&!(s.calendar.businessWageAgreements??[]).some(q=>q.actorId===id&&q.eventId===j.eventId);
}
function acceptAdvertisedWage(s,j,id,offered){
 const o=activeBusinessWageOffer(s,j);
 if(!o)return;
 const rows=s.calendar.businessWageAgreements??[],prior=rows.find(q=>q.actorId===id&&q.eventId===j.eventId);
 // First-generation standing supplements cannot be replaced implicitly.
 if(prior)throw Error('Existing standing wage requires separate rehire negotiation');
 if(offered!==o.wageOrePerHour)throw Error('Changed advertised wage at hire');
 (s.calendar.businessWageAgreements??=[]).push({synthetic:true,employerAccepted:true,workerAccepted:true,actorId:id,businessId:o.businessId,jobId:j.id,eventId:j.eventId,hireDay:Math.floor(s.calendar.minute/1440),publishedMinute:s.calendar.minute,effectiveMinute:s.calendar.minute,baseWageOrePerHour:j.wageOrePerHour,wageOrePerHour:offered,offerId:o.offerId});
}
export function publishBusinessWageOffer(s,{synthetic,employerAccepted,offerId,validDays=7,terms}={}){
 validate(s);
 if(synthetic!==true||employerAccepted!==true||typeof offerId!=='string'||!offerId.length||!int(validDays)||validDays<1||validDays>30||s.calendar.archive)throw Error('Invalid wage offer consent');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,r=businessWageNegotiationReview(next,terms),j=next.career.catalog.jobs.find(j=>j.id===r.jobId),e=w.catalog[j.eventId],rate=r.proposedWageOrePerHour;
 if(e.businessEmployment.production!==undefined||!r.openPositions||rate===null||rate<=j.wageOrePerHour)throw Error('No funded higher vacancy offer');
 const existing=negotiationExistingBlockCost(next,next.businessContracts.find(h=>h.businessId===r.businessId),null);
 if(r.availableOre-existing<Math.floor(rate*e.durationMinutes/60))throw Error('No funded vacancy at offered wage');
 (w.businessWageOffers??=[]).push({synthetic:true,employerAccepted:true,offerId,businessId:r.businessId,jobId:r.jobId,publishedMinute:w.minute,effectiveMinute:w.minute+1,expiresMinute:w.minute+1+validDays*1440,wageOrePerHour:rate});
 validateBusinessWageOffers(next,next.businessContracts);return next;
}


// 9D-51E4: prospective, bounded learning-by-doing on input-free roles.
// Output is derived at the work reservation minute from prior completed
// blocks, never the worker's later experience or a mutable skill counter.
function productionUnitsAt(w,eventId,actorId,minute,baseUnits){
 const p=(w.productivityPolicies??[]).find(q=>q.eventId===eventId&&q.effectiveMinute<=minute);
 const specialization=(w.specializationPolicies??[]).find(q=>q.eventId===eventId&&q.effectiveMinute<=minute);
 const equipmentBonus=equipmentBonusAt(w,eventId,actorId,minute);
 if(!p&&!specialization)return baseUnits+equipmentBonus;
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const prior=p?w.legs.filter(l=>l.type==='event'&&l.actorId===actorId&&l.status==='completed'&&l.end<=minute&&l.bookingId.startsWith('["work8g",')&&bookings.get(l.bookingId)?.eventId===eventId).length:0;
 const certified=specialization&&w.agents[actorId]?.memory.some(m=>m.kind==='certificate'&&m.outcome==='completed'&&m.certificate===specialization.certificate&&m.minute<=minute);
 const units=baseUnits+(p?Math.min(p.maximumExtraUnits,Math.floor(prior/p.blocksPerExtraUnit)):0)+(certified?specialization.extraUnits:0)+equipmentBonus;
 if(!int(units)||units>100)throw Error('Unsafe productivity output');return units;
}
function validateProductivityPolicies(s,contracts){
 const w=s.calendar,rows=w.productivityPolicies??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore productivity history');
 for(const p of rows){
  const h=contracts.find(h=>h.businessId===p?.businessId),j=h?.employmentEvents?.find(j=>j.eventId===p.eventId),q=j?.production;
  if(p?.synthetic!==true||p.accepted!==true||!q||q.input!==undefined||q.freightInputs!==undefined||seen.has(p.eventId)||!int(p.publishedMinute)||p.publishedMinute<businessOrigin(w,h.businessId,s.businessStartedMinute)||p.publishedMinute>w.minute||!int(p.effectiveMinute)||p.effectiveMinute!==p.publishedMinute+1||!int(p.blocksPerExtraUnit)||p.blocksPerExtraUnit<1||p.blocksPerExtraUnit>1000||!int(p.maximumExtraUnits)||p.maximumExtraUnits<1||p.maximumExtraUnits>q.units||q.units+p.maximumExtraUnits>100)throw Error('Invalid input-free productivity policy');
  seen.add(p.eventId);
 }
}
export function enableBusinessProductivity(s,terms){
 validate(s);if(terms?.synthetic!==true||terms.accepted!==true||s.calendar.archive)throw Error('Accepted synthetic productivity policy required');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar;
 if(businessWindDownAt(w,terms.businessId))throw Error('Business winding down');
 (w.productivityPolicies??=[]).push({synthetic:true,accepted:true,businessId:terms.businessId,eventId:terms.eventId,publishedMinute:w.minute,effectiveMinute:w.minute+1,blocksPerExtraUnit:terms.blocksPerExtraUnit,maximumExtraUnits:terms.maximumExtraUnits});
 validateProductivityPolicies(next,next.businessContracts??[]);validateSpecializationPolicies(next,next.businessContracts??[]);validateEquipmentAssignments(next,next.businessContracts??[]);return next;
}
export function businessProductivityReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId);
 if(!h)return null;
 const cash=businessEconomyReview(next,businessId),bookings=new Map(w.bookings.map(b=>[b.id,b])),rows=[];
 for(const j of h.employmentEvents??[]){
  if(!j.production)continue;
  const completed=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&l.bookingId.startsWith('["work8g",')&&bookings.get(l.bookingId)?.eventId===j.eventId);
  const actors=new Set([...completed.map(l=>l.actorId),...(next.businessEmployees??[]).filter(x=>x.work.eventId===j.eventId).map(x=>x.actorId),...Object.entries(next.career.actors).filter(([,a])=>next.career.catalog.jobs.find(k=>k.id===a.jobId)?.eventId===j.eventId).map(([id])=>id)]);
  for(const actorId of [...actors].sort(cmp)){
   const work=completed.filter(l=>l.actorId===actorId),units=work.reduce((n,l)=>n+productionUnitsAt(w,j.eventId,actorId,materialWorkRef(l),j.production.units),0),minutes=work.reduce((n,l)=>n+l.end-l.start,0),wagesOre=work.reduce((n,l)=>n+Math.floor(employmentWageAt(w,j.eventId,actorId,materialWorkRef(l),j.wageOrePerHour)*(l.end-l.start)/60),0);
   if(![units,minutes,wagesOre].every(int))throw Error('Unsafe productivity totals');
   rows.push({actorId,eventId:j.eventId,productId:j.production.eventId,certificates:(next.career.actors[actorId]?.certificates??[]).map(x=>x.certificate).sort(cmp),completedBlocks:work.length,minutes,units,wagesOre,unitsPerHour:minutes?units*60/minutes:null,wageCostPerUnitOre:units?wagesOre/units:null,nextBlockUnits:productionUnitsAt(w,j.eventId,actorId,w.minute,j.production.units)});
  }
 }
 for(const p of cash.production??[])if(rows.filter(r=>r.productId===p.eventId).reduce((n,r)=>n+r.units,0)!==p.produced)throw Error('Unreconciled productivity output');
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,rows,totalUnits:rows.reduce((n,r)=>n+r.units,0),totalWorkMinutes:rows.reduce((n,r)=>n+r.minutes,0),totalProductionWagesOre:rows.reduce((n,r)=>n+r.wagesOre,0),scope:'Completed production work, wage cost per unit only; experience bonus only for explicitly enabled input-free roles; explicit specialization and equipment assignments grant bounded bonuses from verified certification and funded assets'};
}


// 9D-51E5: role-specific certificate bonuses, effective prospectively.
// The calendar's certificate memories are the time-indexed production
// evidence; verify them against actual study bookings and exam results.
function validateSpecializationPolicies(s,contracts){
 const w=s.calendar,rows=w.specializationPolicies??[],seen=new Set(),certificates=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore specialization history');
 for(const p of rows){
  const h=contracts.find(h=>h.businessId===p?.businessId),j=h?.employmentEvents?.find(j=>j.eventId===p.eventId),q=j?.production,course=s.career.catalog.courses.find(c=>c.certificate===p?.certificate),experience=(w.productivityPolicies??[]).find(x=>x.eventId===p?.eventId);
  if(p?.synthetic!==true||p.accepted!==true||!q||q.input!==undefined||q.freightInputs!==undefined||!course||!s.career.catalog.jobs.some(k=>k.eventId===p.eventId)||seen.has(p.eventId)||!int(p.publishedMinute)||p.publishedMinute<businessOrigin(w,h.businessId,s.businessStartedMinute)||p.publishedMinute>w.minute||p.effectiveMinute!==p.publishedMinute+1||!int(p.extraUnits)||p.extraUnits<1||p.extraUnits+(experience?.maximumExtraUnits??0)>q.units||q.units+p.extraUnits+(experience?.maximumExtraUnits??0)>100)throw Error('Invalid certificate specialization policy');
  seen.add(p.eventId);certificates.add(p.certificate);
 }
 if(!rows.length)return;
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 for(const [id,agent] of Object.entries(w.agents)){
  const a=s.career.actors[id];
  for(const certificate of certificates){
   const records=(a?.certificates??[]).filter(x=>x.certificate===certificate),memories=agent.memory.filter(x=>x.kind==='certificate'&&x.certificate===certificate);
   if(records.length!==memories.length||records.length>1)throw Error('Changed specialization certificate evidence');
   if(!records.length)continue;
   const r=records[0],m=memories[0],course=s.career.catalog.courses.find(c=>c.id===r.courseId&&c.certificate===certificate);
   if(!course||!int(r.minute)||r.minute>w.minute||m.minute!==r.minute||m.outcome!=='completed')throw Error('Invalid specialization certificate chronology');
   const attempts=a.attempts.filter(x=>x.courseId===course.id&&x.attempt===r.attempt&&x.minute===r.minute),attempt=attempts[0];
   if(attempts.length!==1||attempt.passed!==true||!int(attempt.minutes)||attempt.minutes<course.requiredMinutes||!gradeExam(course,attempt.answers).passed)throw Error('Unverified specialization exam');
   const key=JSON.parse(m.eventId),b=bookings.get(key[0]);
   if(key[1]!=='certificate'||b?.eventId!==course.eventId||b.members.length!==1||b.members[0]!==id||!w.legs.some(l=>l.bookingId===b.id&&l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end===r.minute))throw Error('Missing specialization study evidence');
   const studied=w.legs.filter(l=>l.actorId===id&&l.type==='event'&&l.status==='completed'&&l.end<=r.minute&&l.bookingId.startsWith('["study8g",')&&JSON.parse(l.bookingId)[3]===course.id&&bookings.get(l.bookingId)?.eventId===course.eventId).reduce((n,l)=>n+l.end-l.start,0);
   if(studied!==attempt.minutes)throw Error('Changed specialization study duration');
  }
 }
}
export function enableBusinessSpecialization(s,terms){
 validate(s);if(terms?.synthetic!==true||terms.accepted!==true||s.calendar.archive)throw Error('Accepted synthetic specialization required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,terms.businessId))throw Error('Business winding down');
 (w.specializationPolicies??=[]).push({synthetic:true,accepted:true,businessId:terms.businessId,eventId:terms.eventId,certificate:terms.certificate,extraUnits:terms.extraUnits,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateSpecializationPolicies(next,next.businessContracts??[]);validateEquipmentAssignments(next,next.businessContracts??[]);return next;
}


// 9D-51E6: explicitly accepted, prepaid external tuition. The education
// provider is outside the synthetic economy, so no household receives a
// fictitious transfer. Study and exam requirements remain unchanged.
function validateTrainingSponsorships(s,contracts){
 const w=s.calendar,rows=w.businessTrainingSponsorships??[],refs=new Set(),pairs=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore training sponsorship history');
 for(const r of rows){
  const h=contracts.find(x=>x.businessId===r?.businessId),j=s.career.catalog.jobs.find(x=>x.id===r?.jobId),course=s.career.catalog.courses.find(x=>x.id===r?.courseId),a=s.career.actors[r?.actorId],key=JSON.stringify([r?.actorId,r?.courseId]);
  if(r?.synthetic!==true||r.employerAccepted!==true||r.workerAccepted!==true||!h?.operations||!h.employmentEvents?.some(e=>e.eventId===j?.eventId)||!course||!a||!s.economy.accounts[r.actorId]||typeof r.ref!=='string'||!r.ref.length||refs.has(r.ref)||pairs.has(key)||!int(r.minute)||r.minute<businessOrigin(w,h.businessId,s.businessStartedMinute)||r.minute>w.minute||!int(r.tuitionOre)||!r.tuitionOre||r.tuitionOre>100000000||!s.career.hires.some(x=>x.actorId===r.actorId&&x.jobId===r.jobId&&x.day===r.hireDay&&x.day*1440<=r.minute)||a.certificates.some(x=>x.certificate===course.certificate&&x.minute<=r.minute)||!course.prerequisites.every(c=>a.certificates.some(x=>x.certificate===c&&x.minute<=r.minute)))throw Error('Invalid training sponsorship');
  refs.add(r.ref);pairs.add(key);
 }
}
export function sponsorBusinessTraining(s,{synthetic,employerAccepted,workerAccepted,businessId,actorId,courseId,ref,tuitionOre}={}){
 validate(s);
 if(synthetic!==true||employerAccepted!==true||workerAccepted!==true||s.calendar.archive)throw Error('Explicit training consent required');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=next.businessContracts?.find(h=>h.businessId===businessId),a=next.career.actors[actorId],j=next.career.catalog.jobs.find(j=>j.id===a?.jobId),course=next.career.catalog.courses.find(c=>c.id===courseId);
 if(!h?.operations||!j||!h.employmentEvents?.some(e=>e.eventId===j.eventId)||!course||businessWindDownAt(w,businessId))throw Error('Training requires active employee and authored course');
 const hire=next.career.hires.filter(x=>x.actorId===actorId&&x.jobId===j.id).at(-1),cash=businessState(w,h,next.businessStartedMinute),committed=negotiationExistingBlockCost(next,h,null);
 if(!hire||!int(tuitionOre)||!tuitionOre||tuitionOre>cash.availableOre-committed)throw Error('Training exceeds protected payroll headroom');
 (w.businessTrainingSponsorships??=[]).push({synthetic:true,employerAccepted:true,workerAccepted:true,businessId,actorId,courseId,jobId:j.id,hireDay:hire.day,ref,tuitionOre,minute:w.minute});
 validateTrainingSponsorships(next,next.businessContracts);businessState(w,h,next.businessStartedMinute);return next;
}
export function businessTrainingReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const cash=businessEconomyReview(next,businessId);if(!cash)return null;
 const w=next.calendar,rows=(w.businessTrainingSponsorships??[]).filter(x=>x.businessId===businessId).map(r=>{
  const course=next.career.catalog.courses.find(c=>c.id===r.courseId),a=next.career.actors[r.actorId],cert=a.certificates.find(x=>x.certificate===course.certificate&&x.minute>r.minute);
  return {...r,certificate:course.certificate,completedStudyMinutes:a.progress[course.id]??0,certifiedMinute:cert?.minute??null,status:cert?'certified':'funded'};
 });
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,tuitionOre:cash.trainingExpenseOre??0,certified:rows.filter(x=>x.status==='certified').length,rows,scope:'Prepaid external tuition; no guaranteed exam pass, wage increase or monetary return'};
}


// 9D-51E7: observed competence investment evaluation. Attribute retail
// receipts conservatively by consuming all non-sponsored units first at
// each completed sale, then sponsored units in production order. This is
// an explicit accounting scenario, not physical lot tracking or causal ROI.
export function businessTrainingReturnReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(x=>x.businessId===businessId);
 if(!h)return null;
 const training=businessTrainingReview(next,businessId),cash=businessEconomyReview(next,businessId);
 if(!cash.ok)throw Error('Unreconciled training return accounts');
 const safe=n=>{if(!int(n))throw Error('Unsafe training return amount');return n;};
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),rows=training.rows.map(r=>({...r,extraUnits:0,attributedSoldUnits:0,attributedGrossReceiptsOre:0,attributedUnsoldUnits:0,firstAllocatedSaleMinute:null,paybackMinute:null}));
 const products=[];
 for(const p of cash.production??[]){
  const jobMap=new Map((h.employmentEvents??[]).filter(j=>j.production?.eventId===p.eventId).map(j=>[j.eventId,j]));
  const product=h.products.find(x=>x.eventId===p.eventId),events=[];
  const supported=!(p.wholesaleSold||p.estateSold);
  for(const l of w.legs){
   if(l.type!=='event'||l.status!=='completed')continue;
   const eventId=bookings.get(l.bookingId)?.eventId,j=jobMap.get(eventId);
   if(j&&l.bookingId.startsWith('["work8g",')){
    const minute=materialWorkRef(l),units=productionUnitsAt(w,eventId,l.actorId,minute,j.production.units);
    const policy=(w.specializationPolicies??[]).find(q=>q.eventId===eventId&&q.effectiveMinute<=minute);
    const sponsor=policy&&rows.find(r=>r.actorId===l.actorId&&r.certificate===policy.certificate&&r.certifiedMinute!==null&&r.certifiedMinute>r.minute&&r.certifiedMinute<=minute);
    const extra=sponsor?policy.extraUnits:0;
    if(extra>units)throw Error('Invalid attributed training units');
    events.push({minute:l.end,order:0,ref:l.id,units,extra,sponsor});
   }else if(eventId===p.eventId&&l.bookingId.startsWith('["9d48-product",')){
    events.push({minute:l.end,order:1,ref:l.id,units:product.units,amountOre:l.priceOre});
   }
  }
  events.sort((a,b)=>a.minute-b.minute||a.order-b.order||cmp(a.ref,b.ref));
  let ordinary=0,totalProduced=0,totalSold=0,allocated=0,allocatedOre=0;const lots=[];
  for(const e of events){
   if(e.order===0){
    totalProduced=safe(totalProduced+e.units);ordinary=safe(ordinary+e.units-e.extra);
    if(e.extra){e.sponsor.extraUnits=safe(e.sponsor.extraUnits+e.extra);lots.push({row:e.sponsor,remaining:e.extra});}
    continue;
   }
   totalSold=safe(totalSold+e.units);
   if(!supported)continue;
   let needed=e.units,used=Math.min(needed,ordinary);ordinary-=used;needed-=used;
   for(const lot of lots){
    if(!needed)break;
    const units=Math.min(needed,lot.remaining);if(!units)continue;
    // Floor fractional pack receipts, so allocation cannot exceed receipts.
    const amount=Number(BigInt(e.amountOre)*BigInt(units)/BigInt(e.units)),r=lot.row;
    r.attributedSoldUnits=safe(r.attributedSoldUnits+units);r.attributedGrossReceiptsOre=safe(r.attributedGrossReceiptsOre+amount);
    if(r.firstAllocatedSaleMinute===null)r.firstAllocatedSaleMinute=e.minute;
    if(r.paybackMinute===null&&r.attributedGrossReceiptsOre>=r.tuitionOre)r.paybackMinute=e.minute;
    allocated=safe(allocated+units);allocatedOre=safe(allocatedOre+amount);lot.remaining-=units;needed-=units;
   }
   if(needed)throw Error('Training return exceeds produced inventory');
  }
  if(totalProduced!==p.produced||totalSold!==p.sold||allocatedOre>p.receiptsOre)throw Error('Unreconciled training return inventory');
  if(!supported)for(const lot of lots)lot.row.allocationUnavailable=true;
  products.push({productId:p.eventId,produced:totalProduced,retailSold:totalSold,retailReceiptsOre:p.receiptsOre,allocationSupported:supported,attributedSoldUnits:supported?allocated:null,attributedGrossReceiptsOre:supported?allocatedOre:null});
 }
 for(const r of rows){
  if(r.allocationUnavailable){r.attributedSoldUnits=null;r.attributedGrossReceiptsOre=null;r.attributedUnsoldUnits=null;r.firstAllocatedSaleMinute=null;r.paybackMinute=null;r.grossTuitionCoverage=null;}
  else {r.attributedUnsoldUnits=safe(r.extraUnits-r.attributedSoldUnits);r.grossTuitionCoverage=r.attributedGrossReceiptsOre/r.tuitionOre;}
  r.netReturnOre=null; // No counterfactual demand, full unit costs or profit attribution.
 }
 const complete=rows.every(r=>!r.allocationUnavailable),sum=(f)=>rows.reduce((n,r)=>safe(n+f(r)),0);
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,tuitionOre:training.tuitionOre,certified:training.certified,extraUnits:sum(r=>r.extraUnits),attributedSoldUnits:complete?sum(r=>r.attributedSoldUnits):null,attributedGrossReceiptsOre:complete?sum(r=>r.attributedGrossReceiptsOre):null,netReturnOre:null,rows,products,scope:'Conservative baseline-first retail receipt allocation, not causal profit or actual lot tracking. No monetary estimate for products with completed wholesale or estate sales; no valuation of unsold output.'};
}


// 9D-51E8: demand-backed comparison of one additional work block after
// training versus hiring. No bookings, contracts or funds are changed.
// This is a capacity scenario, not a dated production or profit forecast.
export function businessCompetencePlan(s,{synthetic,businessId,eventId,tuitionOre,maxAdditionalSpendOre}={}){
 validate(s);
 if(synthetic!==true||!int(tuitionOre)||!tuitionOre||tuitionOre>100000000||!int(maxAdditionalSpendOre)||s.calendar.archive)throw Error('Invalid competence planning terms');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId),job=businessCareerJobs(next,businessId).find(j=>j.eventId===eventId),e=w.catalog[eventId],recipe=e?.businessEmployment?.production;
 const spec=(w.specializationPolicies??[]).find(x=>x.eventId===eventId&&x.effectiveMinute<=w.minute),policy=(w.productionResponsePolicies??[]).find(x=>x.businessId===businessId&&x.productId===recipe?.eventId);
 if(!h?.operations||!job||!recipe||recipe.input!==undefined||recipe.freightInputs!==undefined||!spec||!policy||businessWindDownAt(w,businessId))throw Error('Active specialized input-free production role and demand policy required');
 const product=h.products.find(p=>p.eventId===recipe.eventId),course=next.career.catalog.courses.find(c=>c.certificate===spec.certificate),day=Math.floor(w.minute/1440),d=productionResponseRow(next,h,policy,recipe.units),cash=businessEconomyReview(next,businessId);
 if(!cash.ok)throw Error('Unreconciled competence planning accounts');
 const safe=n=>{if(!int(n))throw Error('Unsafe competence plan amount');return n;},sum=(xs,f)=>xs.reduce((n,x)=>safe(n+f(x)),0);
 const incumbentCostOre=negotiationExistingBlockCost(next,h,null),budgetOre=Math.min(maxAdditionalSpendOre,Math.max(0,cash.availableOre-incumbentCostOre));
 const incumbents=Object.entries(next.career.actors).filter(([,a])=>a.jobId===job.id).map(([id])=>id).sort(cmp);
 // Include all existing roles producing this same product, not just the
 // role considered for training. Assume one additional block per worker.
 const pending=id=>w.legs.some(l=>l.actorId===id&&['pending','active'].includes(l.status));
 const existing=[];
 for(const [id,a] of Object.entries(next.career.actors)){
  const j=next.career.catalog.jobs.find(j=>j.id===a.jobId);
  if(j&&w.catalog[j.eventId]?.businessEmployment?.production?.eventId===product.eventId&&!pending(id))existing.push({id,eventId:j.eventId});
 }
 for(const a of next.businessEmployees??[])if(a.businessId===businessId&&w.catalog[a.work.eventId]?.businessEmployment?.production?.eventId===product.eventId&&!pending(a.actorId))existing.push({id:a.actorId,eventId:a.work.eventId});
 const existingBlockUnits=sum(existing,a=>productionUnitsAt(w,a.eventId,a.id,w.minute,w.catalog[a.eventId].businessEmployment.production.units));
 const capacity=jobCapacityForNegotiation(next,job,day),openPositions=Math.max(0,capacity-incumbents.length),stockGapUnits=Math.max(0,d.targetStockUnits-d.projectedStockUnits),periodHeadroomUnits=Math.max(0,d.maximumProductionUnits-d.committedProductionUnits);
 const additionalUnitsNeeded=Math.max(0,Math.min(stockGapUnits,periodHeadroomUnits)-existingBlockUnits);
 const observed=d.observed&&d.priorSalesUnits>0,has=(a,cert)=>a.certificates.some(c=>c.certificate===cert&&c.minute<=w.minute);
 const choices=[];
 const add=(row)=>{
  const reasons=[];
  if(!observed)reasons.push('no-completed-demand');
  if(row.extraUnits>additionalUnitsNeeded)reasons.push('capacity-already-covered-or-bounded');
  if(row.costOre>budgetOre)reasons.push('budget');
  if(row.costOre>Math.floor(retailPriceAt(w,product.eventId,w.minute)*row.extraUnits/product.units))reasons.push('first-block-gross-value-below-cost');
  choices.push({...row,eligible:reasons.length===0,reasons});
 };
 for(const id of incumbents){
  const a=next.career.actors[id];
  if(pending(id)||has(a,spec.certificate)||!course.prerequisites.every(c=>has(a,c))||(w.businessTrainingSponsorships??[]).some(r=>r.actorId===id&&r.courseId===course.id))continue;
  add({kind:'training',actorId:id,courseId:course.id,extraUnits:spec.extraUnits,costOre:tuitionOre,requiresCertification:true});
 }
 if(openPositions>0){
  const rate=advertisedBusinessWage(next,job),costOre=safe(Math.floor(rate*e.durationMinutes/60));
  for(const [id,a] of Object.entries(next.career.actors)){
   const p=next.profiles[id];
   if(a.jobId!==null||pending(id)||!job.requires.every(c=>has(a,c))||!effectiveInterests(p).includes(job.topicId)||rate<(p.careerPolicy.reservationWageOrePerHour??0)||!mayApplyForBusinessWage(next,job,id))continue;
   const extraUnits=productionUnitsAt(w,eventId,id,w.minute,recipe.units);
   add({kind:'hire',actorId:id,jobId:job.id,extraUnits,costOre,requiresCertification:false});
  }
 }
 choices.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.costOre/a.extraUnits-b.costOre/b.extraUnits||cmp(a.kind,b.kind)||cmp(a.actorId,b.actorId));
 return {synthetic:true,authority:'proposal-only',businessId,eventId,minute:w.minute,productId:product.eventId,observedPriorSalesUnits:d.priorSalesUnits,observedDemand:observed,projectedStockUnits:d.projectedStockUnits,targetStockUnits:d.targetStockUnits,existingBlockUnits,additionalUnitsNeeded,openPositions,budgetOre,choices,recommended:choices.find(x=>x.eligible)??null,scope:'One hypothetical future work block per worker; training requires later certification, hiring requires later funded admission. Gross quoted value is only a screening ceiling, not expected revenue. No funds or contracts changed.'};
}


// 9D-51E9: explicitly authorized, bounded autonomous training investments.
// One daily review, one policy per business, no automatic job creation.
// An earlier automatic investment must cover its tuition in the
// conservative observed gross-receipt allocation before another is made.
const autoTrainingRef=(businessId,actorId,courseId,minute)=>JSON.stringify(['9d51e9-training',businessId,actorId,courseId,minute]);
function validateAutonomousTrainingPolicies(s,contracts){
 const w=s.calendar,rows=w.autonomousTrainingPolicies??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore autonomous training history');
 for(const p of rows){
  const h=contracts.find(h=>h.businessId===p?.businessId),j=h?.employmentEvents?.find(j=>j.eventId===p?.eventId),spec=(w.specializationPolicies??[]).find(x=>x.eventId===p?.eventId),course=s.career.catalog.courses.find(c=>c.certificate===spec?.certificate);
  if(p?.synthetic!==true||p.employerAccepted!==true||!h?.operations||!j?.production||j.production.input!==undefined||j.production.freightInputs!==undefined||!course||!s.career.catalog.jobs.some(k=>k.eventId===p.eventId)||!(w.productionResponsePolicies??[]).some(x=>x.businessId===p.businessId&&x.productId===j.production.eventId)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute<businessOrigin(w,h.businessId,s.businessStartedMinute)||p.publishedMinute>w.minute||!int(p.effectiveMinute)||p.effectiveMinute!==p.publishedMinute+1||!int(p.tuitionOre)||!p.tuitionOre||p.tuitionOre>100000000||!int(p.lifetimeBudgetOre)||p.lifetimeBudgetOre<p.tuitionOre||p.lifetimeBudgetOre>1000000000||!int(p.cooldownDays)||p.cooldownDays<1||p.cooldownDays>90||!Array.isArray(p.approvedActorIds)||!p.approvedActorIds.length||new Set(p.approvedActorIds).size!==p.approvedActorIds.length||p.approvedActorIds.some(id=>!own(s.career.actors,id)))throw Error('Invalid autonomous training authorization');
  const entries=(w.businessTrainingSponsorships??[]).filter(r=>r.businessId===p.businessId&&r.ref.startsWith('["9d51e9-training",')).sort((a,b)=>a.minute-b.minute);
  let total=0,previous=null;
  for(const r of entries){
   if(r.ref!==autoTrainingRef(r.businessId,r.actorId,r.courseId,r.minute)||r.courseId!==course.id||!p.approvedActorIds.includes(r.actorId)||r.tuitionOre!==p.tuitionOre||r.minute<p.effectiveMinute||r.minute%1440!==0||previous!==null&&r.minute-previous<p.cooldownDays*1440)throw Error('Invalid autonomous training transaction');
   total+=r.tuitionOre;previous=r.minute;
  }
  if(!int(total)||total>p.lifetimeBudgetOre)throw Error('Autonomous training budget exceeded');
  seen.add(p.businessId);
 }
 if((w.businessTrainingSponsorships??[]).some(r=>r.ref.startsWith('["9d51e9-training",')&&!seen.has(r.businessId)))throw Error('Missing autonomous training authorization');
}
export function enableAutonomousBusinessTraining(s,terms){
 validate(s);
 if(terms?.synthetic!==true||terms.employerAccepted!==true||s.calendar.archive)throw Error('Explicit employer and worker authorization required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,terms.businessId))throw Error('Business winding down');
 (w.autonomousTrainingPolicies??=[]).push({synthetic:true,employerAccepted:true,businessId:terms.businessId,eventId:terms.eventId,approvedActorIds:structuredClone(terms.approvedActorIds),tuitionOre:terms.tuitionOre,lifetimeBudgetOre:terms.lifetimeBudgetOre,cooldownDays:terms.cooldownDays,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateAutonomousTrainingPolicies(next,next.businessContracts??[]);return next;
}
function autonomousTrainingDecision(s,p){
 const w=s.calendar,previous=(w.businessTrainingSponsorships??[]).filter(r=>r.businessId===p.businessId&&r.ref.startsWith('["9d51e9-training",')).sort((a,b)=>a.minute-b.minute);
 const spentOre=previous.reduce((n,r)=>n+r.tuitionOre,0),remainingBudgetOre=p.lifetimeBudgetOre-spentOre;
 let reason=null,proposal=null;
 if(w.minute<p.effectiveMinute)reason='not-effective';
 else if(businessWindDownAt(w,p.businessId))reason='winding-down';
 else if(emergencyDiscretionaryBlock(s,p.businessId,p.tuitionOre))reason=emergencyDiscretionaryBlock(s,p.businessId,p.tuitionOre);
 else if(remainingBudgetOre<p.tuitionOre)reason='lifetime-budget';
 else if(previous.length&&w.minute-previous.at(-1).minute<p.cooldownDays*1440)reason='cooldown';
 else if(previous.length){
  const returns=businessTrainingReturnReview(s,p.businessId);
  if(previous.some(r=>!returns.rows.some(x=>x.ref===r.ref&&x.status==='certified'&&x.attributedGrossReceiptsOre!==null&&x.attributedGrossReceiptsOre>=r.tuitionOre)))reason='previous-investment-uncovered';
 }
 if(!reason){
  const review=businessCompetencePlan(s,{synthetic:true,businessId:p.businessId,eventId:p.eventId,tuitionOre:p.tuitionOre,maxAdditionalSpendOre:remainingBudgetOre});
  proposal=review.choices.find(r=>r.eligible&&(r.kind==='hire'||p.approvedActorIds.includes(r.actorId)))??null;
  if(!proposal)reason='no-authorized-economic-training';
  else if(proposal.kind!=='training')reason='hiring-preferred';
 }
 return {businessId:p.businessId,minute:w.minute,spentOre,remainingBudgetOre,previousInvestments:previous.length,proposal,ready:reason===null,reason:reason??'eligible-training'};
}
function planAutonomousTraining(s){
 if(s.calendar.minute%1440!==0)return;
 for(const p of s.calendar.autonomousTrainingPolicies??[]){
  const d=autonomousTrainingDecision(s,p);
  if(!d.ready)continue;
  const r=d.proposal,ref=autoTrainingRef(p.businessId,r.actorId,r.courseId,s.calendar.minute);
  const next=sponsorBusinessTraining(s,{synthetic:true,employerAccepted:true,workerAccepted:true,businessId:p.businessId,actorId:r.actorId,courseId:r.courseId,ref,tuitionOre:p.tuitionOre});
  validateAutonomousTrainingPolicies(next,next.businessContracts??[]);
  s.calendar=next.calendar;
 }
}
export function autonomousBusinessTrainingReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const p=(next.calendar.autonomousTrainingPolicies??[]).find(p=>p.businessId===businessId);
 if(!p)return null;
 return {synthetic:true,authority:'read-only',...autonomousTrainingDecision(next,p),scope:'Daily authorized training only. Earlier autonomous investments must cover tuition in observed allocated gross receipts; no automatic hiring or guarantee of net profit.'};
}


// 9D-51F1: external equipment acquisition, straight-line depreciation
// in complete 24-hour intervals, zero residual book value. No supplier,
// resale, maintenance or productivity effect yet.
function validateBusinessEquipment(s,contracts){
 const w=s.calendar,rows=w.businessEquipment??[],ids=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore equipment history');
 for(const a of rows){
  const h=contracts.find(h=>h.businessId===a?.businessId),wind=businessWindDownAt(w,a?.businessId);
  if(a?.synthetic!==true||a.accepted!==true||!h?.operations||typeof a.assetId!=='string'||!a.assetId.trim()||ids.has(a.assetId)||typeof a.name!=='string'||!a.name.trim()||a.name.length>120||!int(a.minute)||a.minute<businessOrigin(w,h.businessId,s.businessStartedMinute)||a.minute>w.minute||wind&&a.minute>=wind.minute||!int(a.costOre)||!a.costOre||a.costOre>1000000000||!int(a.usefulLifeDays)||a.usefulLifeDays<1||a.usefulLifeDays>3650||!int(a.minute+a.usefulLifeDays*1440))throw Error('Invalid business equipment');
  ids.add(a.assetId);
 }
}
export function acquireBusinessEquipment(s,{synthetic,accepted,businessId,assetId,name,costOre,usefulLifeDays}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Accepted synthetic equipment purchase required');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations);
 if(!h||businessWindDownAt(w,businessId))throw Error('Missing active business');
 const cash=businessState(w,h,next.businessStartedMinute),protectedOre=negotiationExistingBlockCost(next,h,null);
 if(!int(costOre)||!costOre||costOre>cash.availableOre-protectedOre)throw Error('Equipment exceeds protected payroll headroom');
 (w.businessEquipment??=[]).push({synthetic:true,accepted:true,businessId,assetId,name,costOre,usefulLifeDays,minute:w.minute});
 validateBusinessEquipment(next,next.businessContracts);businessState(w,h,next.businessStartedMinute);return next;
}
export function businessEquipmentReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const cash=businessEconomyReview(next,businessId);if(!cash)return null;
 const w=next.calendar,rows=(w.businessEquipment??[]).filter(a=>a.businessId===businessId).map(a=>{
  const elapsedDays=Math.min(a.usefulLifeDays,Math.floor((w.minute-a.minute)/1440)),depreciationOre=Number(BigInt(a.costOre)*BigInt(elapsedDays)/BigInt(a.usefulLifeDays)),bookValueOre=a.costOre-depreciationOre;
  return {...a,elapsedDays,depreciationOre,bookValueOre,remainingLifeDays:a.usefulLifeDays-elapsedDays,status:(w.equipmentReplacements??[]).some(r=>r.oldAssetId===a.assetId)?'retired':bookValueOre?'in-service':'fully-depreciated'};
 });
 const investmentOre=cash.equipmentInvestmentOre??0,depreciationOre=cash.depreciationOre??0,bookValueOre=cash.equipmentBookValueOre??0;
 if(rows.reduce((n,a)=>n+a.costOre,0)!==investmentOre||rows.reduce((n,a)=>n+a.depreciationOre,0)!==depreciationOre||rows.reduce((n,a)=>n+a.bookValueOre,0)!==bookValueOre||investmentOre!==depreciationOre+bookValueOre)throw Error('Unreconciled equipment register');
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,investmentOre,depreciationOre,bookValueOre,rows,scope:'External cash purchase; straight-line complete-day depreciation, zero residual book value. No market valuation, resale or maintenance; productivity requires separate equipment assignment.'};
}


// 9D-51F2: dedicated productive equipment. One asset is assigned to one
// actor and role; no shared-machine scheduling, transfers or raw recipes.
// The reservation minute fixes the output. Require remaining service life
// for the whole decision horizon, including possible travel and return.
function equipmentAssignmentAt(w,eventId,actorId,minute){
 return (w.equipmentAssignments??[]).filter(x=>x.eventId===eventId&&x.actorId===actorId&&x.effectiveMinute<=minute).sort((a,b)=>b.effectiveMinute-a.effectiveMinute)[0];
}
function equipmentBonusAt(w,eventId,actorId,minute){
 const p=equipmentAssignmentAt(w,eventId,actorId,minute);
 if(!p)return 0;
 const a=(w.businessEquipment??[]).find(a=>a.assetId===p.assetId);
 if(!a)throw Error('Missing productive equipment');
 if(minute+STEP>a.minute+a.usefulLifeDays*1440)return 0;
 const condition=equipmentConditionAt(w,p,minute);
 return condition&&condition.status!=='ready'?0:p.extraUnits;
}
function validateEquipmentAssignments(s,contracts){
 const w=s.calendar,rows=w.equipmentAssignments??[],assets=new Set(),pairs=new Map();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore equipment assignment history');
 for(const p of [...rows].sort((a,b)=>a.effectiveMinute-b.effectiveMinute)){
  const a=(w.businessEquipment??[]).find(a=>a.assetId===p?.assetId),h=contracts.find(h=>h.businessId===p?.businessId),j=h?.employmentEvents?.find(j=>j.eventId===p.eventId),q=j?.production,key=JSON.stringify([p?.eventId,p?.actorId]);
  const exp=(w.productivityPolicies??[]).find(x=>x.eventId===p?.eventId),spec=(w.specializationPolicies??[]).find(x=>x.eventId===p?.eventId);
  const fixed=(s.businessEmployees??[]).some(x=>x.actorId===p?.actorId&&x.businessId===p?.businessId&&x.work.eventId===p?.eventId);
  const careerJob=s.career.catalog.jobs.find(x=>x.eventId===p?.eventId),hired=careerJob&&s.career.hires.some(x=>x.actorId===p?.actorId&&x.jobId===careerJob.id&&x.day*1440<=p.publishedMinute);
  const prior=pairs.get(key),replacement=(w.equipmentReplacements??[]).find(r=>r.newAssetId===p.assetId);
  if(p?.synthetic!==true||p.accepted!==true||!a||a.businessId!==p.businessId||!q||q.input!==undefined||q.freightInputs!==undefined||!s.economy.accounts[p.actorId]||!(fixed||hired)||assets.has(p.assetId)||(prior?replacement?.oldAssetId!==prior.assetId:!!replacement)||!int(p.publishedMinute)||p.publishedMinute<a.minute||p.publishedMinute>w.minute||!int(p.effectiveMinute)||p.effectiveMinute!==(replacement?.readyMinute??p.publishedMinute+1)||p.effectiveMinute+STEP>a.minute+a.usefulLifeDays*1440||!int(p.extraUnits)||p.extraUnits<1||p.extraUnits+(exp?.maximumExtraUnits??0)+(spec?.extraUnits??0)>q.units||q.units+p.extraUnits+(exp?.maximumExtraUnits??0)+(spec?.extraUnits??0)>100)throw Error('Invalid dedicated equipment assignment');
  assets.add(p.assetId);pairs.set(key,p);
 }
}
export function assignBusinessEquipment(s,{synthetic,accepted,businessId,assetId,eventId,actorId,extraUnits}={}){
 validate(s);
 if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Accepted synthetic equipment assignment required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 const fixed=(next.businessEmployees??[]).some(x=>x.actorId===actorId&&x.businessId===businessId&&x.work.eventId===eventId);
 const job=next.career.catalog.jobs.find(j=>j.id===next.career.actors[actorId]?.jobId);
 if(!fixed&&job?.eventId!==eventId)throw Error('Equipment requires currently assigned worker');
 (w.equipmentAssignments??=[]).push({synthetic:true,accepted:true,businessId,assetId,eventId,actorId,extraUnits,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateEquipmentAssignments(next,next.businessContracts??[]);return next;
}
export function businessTechnologyReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 const equipment=businessEquipmentReview(next,businessId);if(!equipment)return null;
 const cash=businessEconomyReview(next,businessId),bookings=new Map(w.bookings.map(b=>[b.id,b])),rows=[];
 for(const p of (w.equipmentAssignments??[]).filter(p=>p.businessId===businessId)){
  const asset=equipment.rows.find(a=>a.assetId===p.assetId),e=w.catalog[p.eventId],completed=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&l.actorId===p.actorId&&l.bookingId.startsWith('["work8g",')&&bookings.get(l.bookingId)?.eventId===p.eventId&&equipmentAssignmentAt(w,p.eventId,p.actorId,materialWorkRef(l))?.assetId===p.assetId&&equipmentBonusAt(w,p.eventId,p.actorId,materialWorkRef(l))>0);
  const extraUnits=completed.reduce((n,l)=>n+equipmentBonusAt(w,p.eventId,p.actorId,materialWorkRef(l)),0);
  if(!int(extraUnits))throw Error('Unsafe technology output');
  rows.push({...p,productId:e.businessEmployment.production.eventId,completedAssistedBlocks:completed.length,extraProducedUnits:extraUnits,bookValueOre:asset.bookValueOre,nextBlockExtraUnits:equipmentAssignmentAt(w,p.eventId,p.actorId,w.minute)?.assetId===p.assetId?equipmentBonusAt(w,p.eventId,p.actorId,w.minute):0,...(equipmentConditionAt(w,p,w.minute)?{condition:equipmentConditionAt(w,p,w.minute)}:{})});
 }
 for(const product of cash.production??[])if(rows.filter(r=>r.productId===product.eventId).reduce((n,r)=>n+r.extraProducedUnits,0)>product.produced)throw Error('Technology exceeds recorded production');
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,investmentOre:equipment.investmentOre,bookValueOre:equipment.bookValueOre,extraProducedUnits:rows.reduce((n,r)=>n+r.extraProducedUnits,0),rows,scope:'Dedicated input-free production equipment; bounded bonus after assignment, expires at modeled useful life. No sale attribution or causal net return.'};
}


// 9D-51F3: finite use between services. All wear is reconstructed from
// completed work bookings; prepaid external maintenance suspends only the
// equipment bonus until a fixed service interval ends, not ordinary work.
function equipmentConditionAt(w,p,minute){
 const policy=(w.equipmentWearPolicies??[]).find(x=>x.assetId===p.assetId&&x.effectiveMinute<=minute);
 if(!policy)return null;
 const a=(w.businessEquipment??[]).find(x=>x.assetId===p.assetId),services=(w.equipmentMaintenance??[]).filter(x=>x.assetId===p.assetId&&x.minute<=minute);
 const active=services.find(x=>minute<x.completedMinute),last=services.filter(x=>x.completedMinute<=minute).sort((a,b)=>b.completedMinute-a.completedMinute)[0];
 const since=Math.max(policy.effectiveMinute,p.effectiveMinute,last?.completedMinute??0),bookings=new Map(w.bookings.map(b=>[b.id,b]));
 const uses=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&l.actorId===p.actorId&&l.end<=minute&&l.bookingId.startsWith('["work8g",')&&bookings.get(l.bookingId)?.eventId===p.eventId&&materialWorkRef(l)>=since&&materialWorkRef(l)+STEP<=a.minute+a.usefulLifeDays*1440).length;
 const remainingBlocks=Math.max(0,policy.blocksBetweenServices-uses);
 return {status:minute+STEP>a.minute+a.usefulLifeDays*1440?'expired':active?'in-service-maintenance':remainingBlocks?'ready':'maintenance-due',blocksSinceService:Math.min(uses,policy.blocksBetweenServices),remainingBlocks,serviceCompleteMinute:active?.completedMinute??null};
}
function validateEquipmentMaintenance(s,contracts){
 const w=s.calendar,policies=w.equipmentWearPolicies??[],rows=w.equipmentMaintenance??[],seen=new Set(),refs=new Set();
 if(!Array.isArray(policies)||!Array.isArray(rows)||(policies.length||rows.length)&&w.archive)throw Error('Restore equipment maintenance history');
 for(const p of policies){
  const a=(w.businessEquipment??[]).find(x=>x.assetId===p?.assetId),assignment=(w.equipmentAssignments??[]).find(x=>x.assetId===p?.assetId);
  if(p?.synthetic!==true||p.accepted!==true||!a||!assignment||a.businessId!==p.businessId||seen.has(p.assetId)||!int(p.publishedMinute)||p.publishedMinute<assignment.publishedMinute||p.publishedMinute>w.minute||p.effectiveMinute!==p.publishedMinute+1||!int(p.blocksBetweenServices)||p.blocksBetweenServices<1||p.blocksBetweenServices>10000||!int(p.serviceCostOre)||!p.serviceCostOre||p.serviceCostOre>a.costOre||!int(p.serviceMinutes)||p.serviceMinutes<STEP||p.serviceMinutes>10080)throw Error('Invalid equipment wear policy');
  seen.add(p.assetId);
 }
 // Validate each service against earlier history only. This also prevents
 // multiple maintenance charges at the same time or before wear is due.
 const past=[];
 for(const r of [...rows].sort((a,b)=>a.minute-b.minute||cmp(a.ref,b.ref))){
  const policy=policies.find(p=>p.assetId===r?.assetId),a=(w.businessEquipment??[]).find(x=>x.assetId===r?.assetId),p=(w.equipmentAssignments??[]).find(x=>x.assetId===r?.assetId),wind=businessWindDownAt(w,r?.businessId);
  if(r?.synthetic!==true||r.accepted!==true||!policy||!a||!p||r.businessId!==a.businessId||typeof r.ref!=='string'||!r.ref.trim()||refs.has(r.ref)||!int(r.minute)||r.minute<policy.effectiveMinute||r.minute>w.minute||wind&&r.minute>=wind.minute||r.costOre!==policy.serviceCostOre||r.completedMinute!==r.minute+policy.serviceMinutes||r.completedMinute+STEP>a.minute+a.usefulLifeDays*1440||equipmentConditionAt({...w,equipmentMaintenance:past},p,r.minute)?.status!=='maintenance-due')throw Error('Invalid equipment maintenance settlement');
  const bookings=new Map(w.bookings.map(b=>[b.id,b]));
  if(w.legs.some(l=>l.type==='event'&&l.status!=='cancelled'&&l.actorId===p.actorId&&l.bookingId.startsWith('["work8g",')&&bookings.get(l.bookingId)?.eventId===p.eventId&&materialWorkRef(l)<=r.minute&&l.end>r.minute))throw Error('Equipment has committed work');
  refs.add(r.ref);past.push(r);
 }
}
export function enableEquipmentWear(s,{synthetic,accepted,businessId,assetId,blocksBetweenServices,serviceCostOre,serviceMinutes}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Accepted equipment wear policy required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.equipmentWearPolicies??=[]).push({synthetic:true,accepted:true,businessId,assetId,blocksBetweenServices,serviceCostOre,serviceMinutes,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateEquipmentMaintenance(next,next.businessContracts??[]);return next;
}
export function serviceBusinessEquipment(s,{synthetic,accepted,businessId,assetId,ref}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Accepted equipment maintenance required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,h=(next.businessContracts??[]).find(h=>h.businessId===businessId&&h.operations),policy=(w.equipmentWearPolicies??[]).find(p=>p.assetId===assetId&&p.businessId===businessId);
 if(!h||!policy||businessWindDownAt(w,businessId))throw Error('Missing active equipment maintenance policy');
 const cash=businessState(w,h,next.businessStartedMinute),protectedOre=negotiationExistingBlockCost(next,h,null);
 if(policy.serviceCostOre>cash.availableOre-protectedOre)throw Error('Maintenance exceeds protected payroll headroom');
 (w.equipmentMaintenance??=[]).push({synthetic:true,accepted:true,businessId,assetId,ref,costOre:policy.serviceCostOre,minute:w.minute,completedMinute:w.minute+policy.serviceMinutes});
 validateEquipmentMaintenance(next,next.businessContracts);businessState(w,h,next.businessStartedMinute);return next;
}
export function businessMaintenanceReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,cash=businessEconomyReview(next,businessId);
 if(!cash)return null;
 const services=(w.equipmentMaintenance??[]).filter(x=>x.businessId===businessId).map(x=>({...x,status:x.completedMinute<=w.minute?'completed':'pending'}));
 const rows=(w.equipmentAssignments??[]).filter(x=>x.businessId===businessId).map(p=>({assetId:p.assetId,condition:equipmentConditionAt(w,p,w.minute)})).filter(x=>x.condition);
 const expenseOre=services.reduce((n,r)=>n+r.costOre,0);
 if(!int(expenseOre)||expenseOre!==(cash.maintenanceExpenseOre??0))throw Error('Unreconciled maintenance expenses');
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,expenseOre,services,rows,scope:'Prepaid external service; deterministic downtime, no service provider or useful-life extension. Ordinary work continues at base capacity.'};
}


// 9D-51F4: compare one service or one replacement against ordinary work.
// Replay the preceding observed block pattern as a bounded scenario;
// do not infer future customers, salvage proceeds or actual bookings.
export function businessEquipmentDecisionReview(s,{synthetic,businessId,assetId,horizonDays,replacementCostOre,replacementLifeDays,installationMinutes,maxSpendOre}={}){
 validate(s);
 if(synthetic!==true||s.calendar.archive||!int(horizonDays)||horizonDays<1||horizonDays>90||!int(replacementCostOre)||!replacementCostOre||replacementCostOre>1000000000||!int(replacementLifeDays)||replacementLifeDays<1||replacementLifeDays>3650||!int(installationMinutes)||installationMinutes<STEP||installationMinutes>10080||!int(maxSpendOre))throw Error('Invalid equipment decision terms');
 const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(x=>x.businessId===businessId),a=(w.businessEquipment??[]).find(x=>x.assetId===assetId&&x.businessId===businessId),p=(w.equipmentAssignments??[]).find(x=>x.assetId===assetId&&x.businessId===businessId),wear=(w.equipmentWearPolicies??[]).find(x=>x.assetId===assetId&&x.effectiveMinute<=w.minute);
 if(!h?.operations||!a||!p||!wear||businessWindDownAt(w,businessId))throw Error('Active equipment and wear policy required');
 const cash=businessEconomyReview(next,businessId);if(!cash.ok)throw Error('Unreconciled equipment decision accounts');
 const now=w.minute,span=horizonDays*1440,start=now-span,end=now+span,origin=businessOrigin(w,businessId,next.businessStartedMinute),condition=equipmentConditionAt(w,p,now);
 const job=h.employmentEvents.find(x=>x.eventId===p.eventId),product=h.products.find(x=>x.eventId===job.production.eventId),stock=cash.production.find(x=>x.eventId===product.eventId),jobs=new Map(h.employmentEvents.filter(x=>x.production?.eventId===product.eventId).map(x=>[x.eventId,x]));
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),safe=n=>{if(!int(n))throw Error('Unsafe equipment scenario amount');return n;};
 let sold=0,ordinary=0,pending=0;const slots=[];
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const eventId=bookings.get(l.bookingId)?.eventId,j=jobs.get(eventId);
  if(l.status==='completed'&&l.end>start&&l.end<=now){
   if(eventId===product.eventId&&l.bookingId.startsWith('["9d48-product",'))sold=safe(sold+product.units);
   if(j&&l.bookingId.startsWith('["work8g",')){
    const minute=materialWorkRef(l),target=eventId===p.eventId&&l.actorId===p.actorId,units=productionUnitsAt(w,eventId,l.actorId,minute,j.production.units);
    ordinary=safe(ordinary+units-(target?equipmentBonusAt(w,eventId,l.actorId,minute):0));
    if(target&&minute+span>=now&&minute+span+STEP<=end)slots.push(minute+span);
   }
  }
  if(j&&['pending','active'].includes(l.status)&&l.bookingId.startsWith('["work8g",'))pending=safe(pending+productionUnitsAt(w,eventId,l.actorId,materialWorkRef(l),j.production.units));
 }
 const observed=start>=origin&&sold>0,headroom=Math.max(0,sold-stock.available-stock.reserved-pending-ordinary);
 const budgetOre=Math.min(maxSpendOre,Math.max(0,cash.availableOre-negotiationExistingBlockCost(next,h,null)));
 const booked=w.legs.some(l=>l.type==='event'&&['active','pending'].includes(l.status)&&l.actorId===p.actorId&&bookings.get(l.bookingId)?.eventId===p.eventId);
 const currentJob=next.career.catalog.jobs.find(j=>j.id===next.career.actors[p.actorId]?.jobId),employed=currentJob?.eventId===p.eventId||(next.businessEmployees??[]).some(x=>x.actorId===p.actorId&&x.businessId===businessId&&x.work.eventId===p.eventId);
 const oldExpiry=a.minute+a.usefulLifeDays*1440;
 const options=[{kind:'ordinary-work',costOre:0,extraUnits:0,saleSupportedUnits:0,grossValueCeilingOre:0,grossLessUpfrontOre:0,eligible:true,reasons:[]}];
 const add=(kind,costOre,readyMinute,expiry,uses,reasons)=>{
  const blocks=Math.min(uses,slots.filter(m=>m>=readyMinute&&m+STEP<=expiry).length),extraUnits=safe(blocks*p.extraUnits),saleSupportedUnits=Math.min(headroom,extraUnits);
  const grossValueCeilingOre=safe(Number(BigInt(retailPriceAt(w,product.eventId,now))*BigInt(saleSupportedUnits)/BigInt(product.units)));
  if(!observed)reasons.push('no-complete-observed-sales-window');
  if(!employed)reasons.push('worker-no-longer-assigned');
  if(booked)reasons.push('committed-work');
  if(!saleSupportedUnits)reasons.push('no-uncovered-observed-demand');
  if(costOre>budgetOre)reasons.push('budget');
  if(grossValueCeilingOre<=costOre)reasons.push('gross-ceiling-not-above-cost');
  options.push({kind,costOre,readyMinute,extraUnits,saleSupportedUnits,grossValueCeilingOre,grossLessUpfrontOre:grossValueCeilingOre-costOre,eligible:!reasons.length,reasons});
 };
 if(condition.status==='ready'||condition.status==='in-service-maintenance'){
  add('continue-existing',0,condition.serviceCompleteMinute??now,oldExpiry,condition.status==='ready'?condition.remainingBlocks:wear.blocksBetweenServices,[]);
 }
 add('maintenance',wear.serviceCostOre,now+wear.serviceMinutes,oldExpiry,wear.blocksBetweenServices,condition.status==='maintenance-due'?[]:['maintenance-not-due']);
 add('replacement',replacementCostOre,now+installationMinutes,now+replacementLifeDays*1440,wear.blocksBetweenServices,['maintenance-due','expired'].includes(condition.status)?[]:['existing-equipment-not-due']);
 const recommended=options.filter(x=>x.eligible).sort((a,b)=>b.grossLessUpfrontOre-a.grossLessUpfrontOre||a.costOre-b.costOre||cmp(a.kind,b.kind))[0];
 return {synthetic:true,authority:'proposal-only',businessId,assetId,minute:now,horizonDays,condition:condition.status,observedRetailSalesUnits:sold,observedWindowComplete:start>=origin,ordinaryScenarioUnits:ordinary,availableStockUnits:stock.available,reservedStockUnits:stock.reserved,pendingProductionUnits:pending,uncoveredDemandUnits:headroom,projectedWorkBlocks:slots.length,budgetOre,options,recommended,scope:'Repeat the preceding block pattern once; compare one service or replacement with the same assigned worker and bonus. Retail demand and price are historical/current evidence, not forecasts; no actual replacement, resale, future maintenance or net profit is assumed.'};
}


// 9D-51F5a: authorized daily service, without automatically buying
// replacement assets. All charges go through the existing service ledger.
const autonomousServiceRef=(assetId,minute)=>JSON.stringify(['9d51f5-service',assetId,minute]);
function validateAutonomousMaintenance(s,contracts){
 const w=s.calendar,rows=w.autonomousMaintenancePolicies??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore autonomous maintenance history');
 for(const p of rows){
  const wear=(w.equipmentWearPolicies??[]).find(x=>x.assetId===p?.assetId&&x.businessId===p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!wear||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.assetId)||!int(p.publishedMinute)||p.publishedMinute<wear.publishedMinute||p.publishedMinute>w.minute||p.effectiveMinute!==p.publishedMinute+1||!int(p.horizonDays)||p.horizonDays<1||p.horizonDays>90||!int(p.replacementCostOre)||!p.replacementCostOre||p.replacementCostOre>1000000000||!int(p.replacementLifeDays)||p.replacementLifeDays<1||p.replacementLifeDays>3650||!int(p.installationMinutes)||p.installationMinutes<STEP||p.installationMinutes>10080||!int(p.lifetimeBudgetOre)||p.lifetimeBudgetOre<wear.serviceCostOre||p.lifetimeBudgetOre>1000000000||!int(p.cooldownDays)||p.cooldownDays<1||p.cooldownDays>90)throw Error('Invalid autonomous maintenance policy');
  const entries=(w.equipmentMaintenance??[]).filter(x=>x.assetId===p.assetId&&x.ref.startsWith('["9d51f5-service",')).sort((a,b)=>a.minute-b.minute);
  let spent=0,previous=null;
  for(const r of entries){
   if(r.ref!==autonomousServiceRef(r.assetId,r.minute)||r.businessId!==p.businessId||r.minute<p.effectiveMinute||r.minute%1440!==0||previous!==null&&r.minute-previous<p.cooldownDays*1440)throw Error('Invalid autonomous maintenance transaction');
   spent+=r.costOre;previous=r.minute;
  }
  if(!int(spent)||spent>p.lifetimeBudgetOre)throw Error('Autonomous maintenance budget exceeded');
  seen.add(p.assetId);
 }
 if((w.equipmentMaintenance??[]).some(r=>r.ref.startsWith('["9d51f5-service",')&&!seen.has(r.assetId)))throw Error('Missing autonomous maintenance authorization');
}
export function enableAutonomousMaintenance(s,terms){
 validate(s);
 if(terms?.synthetic!==true||terms.accepted!==true||s.calendar.archive)throw Error('Explicit autonomous maintenance authorization required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,terms.businessId))throw Error('Business winding down');
 const {businessId,assetId,horizonDays,replacementCostOre,replacementLifeDays,installationMinutes,lifetimeBudgetOre,cooldownDays}=terms;
 (w.autonomousMaintenancePolicies??=[]).push({synthetic:true,accepted:true,businessId,assetId,horizonDays,replacementCostOre,replacementLifeDays,installationMinutes,lifetimeBudgetOre,cooldownDays,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateAutonomousMaintenance(next,next.businessContracts??[]);return next;
}
function autonomousMaintenanceDecision(s,p){
 const w=s.calendar,wear=w.equipmentWearPolicies.find(x=>x.assetId===p.assetId),assignment=w.equipmentAssignments.find(x=>x.assetId===p.assetId);
 const previous=(w.equipmentMaintenance??[]).filter(x=>x.assetId===p.assetId&&x.ref.startsWith('["9d51f5-service",')).sort((a,b)=>a.minute-b.minute);
 const spentOre=previous.reduce((n,x)=>n+x.costOre,0),remainingBudgetOre=p.lifetimeBudgetOre-spentOre,condition=equipmentConditionAt(w,assignment,w.minute);
 let reason=null,proposal=null;
 if(w.minute<p.effectiveMinute)reason='not-effective';
 else if(businessWindDownAt(w,p.businessId))reason='winding-down';
 else if(condition?.status!=='maintenance-due')reason=condition?.status??'not-due';
 else if(remainingBudgetOre<wear.serviceCostOre)reason='lifetime-budget';
 else if(previous.length&&w.minute-previous.at(-1).minute<p.cooldownDays*1440)reason='cooldown';
 else if(w.minute+wear.serviceMinutes+STEP>(w.businessEquipment.find(x=>x.assetId===p.assetId).minute+w.businessEquipment.find(x=>x.assetId===p.assetId).usefulLifeDays*1440))reason='insufficient-service-life';
 else {
  // Compare replacement at the full protected cash headroom, even if
  // the authorized service budget alone could not buy it.
  const d=businessEquipmentDecisionReview(s,{...p,maxSpendOre:1000000000});
  proposal=d.recommended;
  if(proposal.kind!=='maintenance')reason=proposal.kind==='replacement'?'replacement-preferred':'no-economic-service';
 }
 return {businessId:p.businessId,assetId:p.assetId,minute:w.minute,spentOre,remainingBudgetOre,services:previous.length,condition:condition?.status??null,proposal,ready:reason===null,reason:reason??'eligible-maintenance'};
}
function planAutonomousMaintenance(s){
 if(s.calendar.minute%1440!==0)return;
 for(const p of s.calendar.autonomousMaintenancePolicies??[]){
  const d=autonomousMaintenanceDecision(s,p);if(!d.ready)continue;
  const next=serviceBusinessEquipment(s,{synthetic:true,accepted:true,businessId:p.businessId,assetId:p.assetId,ref:autonomousServiceRef(p.assetId,s.calendar.minute)});
  validateAutonomousMaintenance(next,next.businessContracts??[]);s.calendar=next.calendar;
 }
}
export function autonomousMaintenanceReview(s,assetId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const p=(next.calendar.autonomousMaintenancePolicies??[]).find(x=>x.assetId===assetId);
 return p?{synthetic:true,authority:'read-only',...autonomousMaintenanceDecision(next,p),scope:'Daily maintenance only under explicit lifetime budget; replacement recommendations require a separate decision. No automatic replacement or guaranteed return.'}:null;
}

// 9D-51F5b: explicit replacement of fully depreciated equipment.
// No disposal proceeds or premature write-off. Existing cash replay
// retains both purchases and their straight-line depreciation.
function validateEquipmentReplacements(s,contracts){
 const w=s.calendar,rows=w.equipmentReplacements??[],oldIds=new Set(),newIds=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore equipment replacement history');
 for(const r of [...rows].sort((a,b)=>a.minute-b.minute)){
  const old=(w.businessEquipment??[]).find(a=>a.assetId===r?.oldAssetId),fresh=(w.businessEquipment??[]).find(a=>a.assetId===r?.newAssetId);
  const prior=(w.equipmentAssignments??[]).find(p=>p.assetId===r?.oldAssetId),next=(w.equipmentAssignments??[]).find(p=>p.assetId===r?.newAssetId),wind=businessWindDownAt(w,r?.businessId);
  if(r?.synthetic!==true||r.accepted!==true||!old||!fresh||!prior||!next||old===fresh||oldIds.has(old.assetId)||newIds.has(fresh.assetId)||!contracts.some(h=>h.businessId===r.businessId&&h.operations)||old.businessId!==r.businessId||fresh.businessId!==r.businessId||prior.businessId!==r.businessId||next.businessId!==r.businessId||prior.eventId!==next.eventId||prior.actorId!==next.actorId||prior.extraUnits!==next.extraUnits||!int(r.minute)||r.minute<old.minute+old.usefulLifeDays*1440||r.minute>w.minute||wind&&r.minute>=wind.minute||fresh.minute!==r.minute||next.publishedMinute!==r.minute||!int(r.installationMinutes)||r.installationMinutes<STEP||r.installationMinutes>10080||r.readyMinute!==r.minute+r.installationMinutes||next.effectiveMinute!==r.readyMinute||r.readyMinute+STEP>fresh.minute+fresh.usefulLifeDays*1440||r.costOre!==fresh.costOre||r.retiredBookValueOre!==0)throw Error('Invalid equipment replacement');
  oldIds.add(old.assetId);newIds.add(fresh.assetId);
 }
}
export function replaceFullyDepreciatedEquipment(s,{synthetic,accepted,businessId,assetId,newAssetId,name,costOre,usefulLifeDays,installationMinutes}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit equipment replacement acceptance required');
 const base=structuredClone(s);initializeBusinesses(base);const w=base.calendar;
 const old=(w.businessEquipment??[]).find(a=>a.assetId===assetId&&a.businessId===businessId),prior=(w.equipmentAssignments??[]).find(p=>p.assetId===assetId&&p.businessId===businessId);
 if(!old||!prior||w.minute<old.minute+old.usefulLifeDays*1440||(w.equipmentReplacements??[]).some(r=>r.oldAssetId===assetId)||!int(installationMinutes)||installationMinutes<STEP||installationMinutes>10080||!int(usefulLifeDays)||installationMinutes+STEP>usefulLifeDays*1440)throw Error('Replacement requires fully depreciated assigned equipment and valid installation');
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 if(w.legs.some(l=>l.type==='event'&&['active','pending'].includes(l.status)&&l.actorId===prior.actorId&&bookings.get(l.bookingId)?.eventId===prior.eventId))throw Error('Equipment has committed work');
 const fixed=(base.businessEmployees??[]).some(x=>x.actorId===prior.actorId&&x.businessId===businessId&&x.work.eventId===prior.eventId);
 const job=base.career.catalog.jobs.find(j=>j.id===base.career.actors[prior.actorId]?.jobId);
 if(!fixed&&job?.eventId!==prior.eventId)throw Error('Replacement requires currently assigned worker');
 const result=acquireBusinessEquipment(base,{synthetic,accepted,businessId,assetId:newAssetId,name,costOre,usefulLifeDays}),c=result.calendar;
 const readyMinute=c.minute+installationMinutes;
 (c.equipmentReplacements??=[]).push({synthetic:true,accepted:true,businessId,oldAssetId:assetId,newAssetId,minute:c.minute,readyMinute,installationMinutes,costOre,retiredBookValueOre:0});
 (c.equipmentAssignments??=[]).push({...prior,assetId:newAssetId,publishedMinute:c.minute,effectiveMinute:readyMinute});
 initializeBusinesses(result);
 return result;
}
export function businessEquipmentReplacementReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,rows:(w.equipmentReplacements??[]).filter(r=>r.businessId===businessId).map(r=>({...r,status:w.minute>=r.readyMinute?'installed':'installing'})),scope:'Explicit fully depreciated replacement only. Purchase starts accounting life; productive assignment begins after installation. No resale, early write-off or automatic renewal of maintenance authorization.'};
}


// 9D-51F5c: one explicitly budgeted, daily replacement per authorized asset.
// Observed sales are a gross ceiling, not a forecast of profit.
function validateAutonomousReinvestment(s,contracts){
 const w=s.calendar,policies=w.autonomousReinvestmentPolicies??[],oldIds=new Set(),newIds=new Set();
 if(!Array.isArray(policies)||policies.length&&w.archive)throw Error('Restore reinvestment history');
 for(const p of policies){
  const a=(w.businessEquipment??[]).find(x=>x.assetId===p?.assetId&&x.businessId===p?.businessId),wear=(w.equipmentWearPolicies??[]).find(x=>x.assetId===p?.assetId);
  if(p?.synthetic!==true||p.accepted!==true||!a||!wear||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||oldIds.has(p.assetId)||newIds.has(p.newAssetId)||typeof p.newAssetId!=='string'||!p.newAssetId.trim()||p.newAssetId===p.assetId||typeof p.name!=='string'||!p.name.trim()||p.name.length>120||!int(p.publishedMinute)||p.publishedMinute<wear.publishedMinute||p.publishedMinute>w.minute||p.effectiveMinute!==p.publishedMinute+1||!int(p.horizonDays)||p.horizonDays<1||p.horizonDays>90||!int(p.replacementCostOre)||!p.replacementCostOre||p.replacementCostOre>1000000000||!int(p.investmentBudgetOre)||p.investmentBudgetOre<p.replacementCostOre||p.investmentBudgetOre>1000000000||!int(p.replacementLifeDays)||p.replacementLifeDays<1||p.replacementLifeDays>3650||!int(p.installationMinutes)||p.installationMinutes<STEP||p.installationMinutes>10080||p.installationMinutes+STEP>p.replacementLifeDays*1440||!int(p.newServiceCostOre)||!p.newServiceCostOre||p.newServiceCostOre>p.replacementCostOre)throw Error('Invalid autonomous reinvestment policy');
  oldIds.add(p.assetId);newIds.add(p.newAssetId);
 }
 for(const row of w.equipmentReplacements??[]){
  if(row.autonomousReinvestment!==true)continue;
  const p=policies.find(x=>x.assetId===row.oldAssetId&&x.newAssetId===row.newAssetId&&x.businessId===row.businessId),a=(w.businessEquipment??[]).find(x=>x.assetId===row.newAssetId),wear=(w.equipmentWearPolicies??[]).find(x=>x.assetId===row.newAssetId),oldWear=(w.equipmentWearPolicies??[]).find(x=>x.assetId===row.oldAssetId);
  if(!p||!a||!wear||!oldWear||row.minute<p.effectiveMinute||row.minute%1440!==0||row.costOre!==p.replacementCostOre||row.costOre>p.investmentBudgetOre||row.installationMinutes!==p.installationMinutes||a.name!==p.name||a.usefulLifeDays!==p.replacementLifeDays||wear.publishedMinute!==row.minute||wear.blocksBetweenServices!==oldWear.blocksBetweenServices||wear.serviceMinutes!==oldWear.serviceMinutes||wear.serviceCostOre!==p.newServiceCostOre)throw Error('Invalid autonomous reinvestment settlement');
 }
}
export function enableAutonomousReinvestment(s,terms){
 validate(s);if(terms?.synthetic!==true||terms.accepted!==true||s.calendar.archive)throw Error('Explicit reinvestment authorization required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,terms.businessId)||(w.businessEquipment??[]).some(a=>a.assetId===terms.newAssetId)||(w.equipmentReplacements??[]).some(r=>r.oldAssetId===terms.assetId))throw Error('Unavailable reinvestment target');
 const {businessId,assetId,newAssetId,name,horizonDays,replacementCostOre,replacementLifeDays,installationMinutes,investmentBudgetOre,newServiceCostOre}=terms;
 (w.autonomousReinvestmentPolicies??=[]).push({synthetic:true,accepted:true,businessId,assetId,newAssetId,name,horizonDays,replacementCostOre,replacementLifeDays,installationMinutes,investmentBudgetOre,newServiceCostOre,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateAutonomousReinvestment(next,next.businessContracts??[]);return next;
}
function reinvestmentDecision(s,p){
 const w=s.calendar,a=w.businessEquipment.find(x=>x.assetId===p.assetId),prior=(w.equipmentReplacements??[]).find(x=>x.oldAssetId===p.assetId);
 let reason=null,proposal=null;
 if(prior)reason='already-replaced';
 else if(w.minute<p.effectiveMinute)reason='not-effective';
 else if(businessWindDownAt(w,p.businessId))reason='winding-down';
 else if(w.minute<a.minute+a.usefulLifeDays*1440)reason='not-fully-depreciated';
 else if((w.businessEquipment??[]).some(x=>x.assetId===p.newAssetId))reason='target-id-unavailable';
 else if(emergencyDiscretionaryBlock(s,p.businessId,p.replacementCostOre+p.newServiceCostOre))reason=emergencyDiscretionaryBlock(s,p.businessId,p.replacementCostOre+p.newServiceCostOre);
 else {
  const budget=reinvestmentBudgetAt(w,p.businessId,w.minute);
  if(budget&&budget.remainingOre<p.replacementCostOre)reason='business-investment-budget';
  else {
   const review=businessEquipmentDecisionReview(s,{...p,maxSpendOre:Math.min(p.investmentBudgetOre,budget?.remainingOre??p.investmentBudgetOre)});
   proposal=review.recommended;
   if(proposal.kind!=='replacement')reason='no-economic-replacement';
  }
 }
 const spentOre=prior?.autonomousReinvestment===true?prior.costOre:0;
 return {businessId:p.businessId,assetId:p.assetId,newAssetId:p.newAssetId,minute:w.minute,spentOre,remainingBudgetOre:p.investmentBudgetOre-spentOre,proposal,ready:reason===null,reason:reason??'eligible-replacement'};
}
function planAutonomousReinvestment(s){
 if(s.calendar.minute%1440!==0)return;
 // Re-rank after every settlement: a shared budget and cash balance can change.
 // At most one renewal per product per day, so the same observed sales gap
 // cannot authorize multiple replacements in the same allocation round.
 const considered=new Set();
 while(true){
  const candidates=capitalAllocationCandidates(s).filter(d=>d.ready&&!considered.has(d.assetId));
  if(!candidates.length)break;
  const d=candidates[0],p=s.calendar.autonomousReinvestmentPolicies.find(x=>x.assetId===d.assetId);
  considered.add(p.assetId);
  const wear=s.calendar.equipmentWearPolicies.find(x=>x.assetId===p.assetId);
  let next=replaceFullyDepreciatedEquipment(s,{synthetic:true,accepted:true,businessId:p.businessId,assetId:p.assetId,newAssetId:p.newAssetId,name:p.name,costOre:p.replacementCostOre,usefulLifeDays:p.replacementLifeDays,installationMinutes:p.installationMinutes});
  next=enableEquipmentWear(next,{synthetic:true,accepted:true,businessId:p.businessId,assetId:p.newAssetId,blocksBetweenServices:wear.blocksBetweenServices,serviceMinutes:wear.serviceMinutes,serviceCostOre:p.newServiceCostOre});
  const settlement=next.calendar.equipmentReplacements.find(x=>x.oldAssetId===p.assetId);
  settlement.autonomousReinvestment=true;
  settlement.capitalForecast=capitalForecastSnapshot(p,d,s.calendar.minute);
  if(d.risk)settlement.capitalRisk=structuredClone(d.risk);
  validateAutonomousReinvestment(next,next.businessContracts??[]);validateReinvestmentBudgets(next,next.businessContracts??[]);validateCapitalForecasts(next);validateCapitalRisk(next,next.businessContracts??[]);s.calendar=next.calendar;
 }
}
export function autonomousReinvestmentReview(s,assetId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const p=(next.calendar.autonomousReinvestmentPolicies??[]).find(x=>x.assetId===assetId);
 return p?{synthetic:true,authority:'read-only',...reinvestmentDecision(next,p),scope:'One budgeted replacement at a daily decision boundary after full depreciation, conditional on observed demand and protected cash. New wear terms are explicit; no renewed authorization, premature disposal or guaranteed profit.'}:null;
}


// 9D-51F5d: optional shared periodic ceiling, layered over one-shot asset
// authority. No new cash account; only settled autonomous replacements count.
function reinvestmentBudgetAt(w,businessId,minute){
 const p=(w.reinvestmentBudgets??[]).find(x=>x.businessId===businessId);
 if(!p||minute<p.effectiveMinute)return null;
 const span=p.periodDays*1440,index=Math.floor((minute-p.effectiveMinute)/span),startMinute=p.effectiveMinute+index*span,endMinute=startMinute+span;
 const spentOre=(w.equipmentReplacements??[]).filter(x=>x.autonomousReinvestment===true&&x.businessId===businessId&&x.minute>=startMinute&&x.minute<endMinute&&x.minute<=minute).reduce((n,x)=>n+x.costOre,0);
 return {businessId,index,startMinute,endMinute,limitOre:p.limitOre,spentOre,remainingOre:p.limitOre-spentOre};
}
function validateReinvestmentBudgets(s,contracts){
 const w=s.calendar,rows=w.reinvestmentBudgets??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore reinvestment budget history');
 for(const p of rows){
  const wind=businessWindDownAt(w,p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute>w.minute||wind&&p.publishedMinute>=wind.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440||!int(p.periodDays)||p.periodDays<1||p.periodDays>365||!int(p.limitOre)||p.limitOre>1000000000)throw Error('Invalid shared reinvestment budget');
  seen.add(p.businessId);
  const periods=new Map(),span=p.periodDays*1440;
  for(const x of w.equipmentReplacements??[]){
   if(x.autonomousReinvestment!==true||x.businessId!==p.businessId||x.minute<p.effectiveMinute)continue;
   const index=Math.floor((x.minute-p.effectiveMinute)/span),spent=(periods.get(index)??0)+x.costOre;
   if(!int(spent)||spent>p.limitOre)throw Error('Shared reinvestment budget exceeded');
   periods.set(index,spent);
  }
 }
}
export function enableBusinessReinvestmentBudget(s,{synthetic,accepted,businessId,periodDays,limitOre}={}){
 validate(s);
 if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit shared reinvestment budget required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.reinvestmentBudgets??=[]).push({synthetic:true,accepted:true,businessId,periodDays,limitOre,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateReinvestmentBudgets(next,next.businessContracts??[]);return next;
}
export function businessReinvestmentBudgetReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 const policy=(w.reinvestmentBudgets??[]).find(x=>x.businessId===businessId);
 if(!policy)return null;
 return {synthetic:true,authority:'read-only',minute:w.minute,policy:{...policy},period:reinvestmentBudgetAt(w,businessId,w.minute),scope:'Fixed periods beginning at the next midnight, no rollover. Counts autonomous replacements only; no new cash, no renewed asset authorization.'};
}


// 9D-51F6: deterministic marginal allocation. Gross receipts less purchase
// price are an upper bound, not net profit; no claim of portfolio optimality.
function capitalAllocationCandidates(s){
 const w=s.calendar,rows=[],history=new Map(),forecasts=new Map();
 for(const p of w.autonomousReinvestmentPolicies??[]){
  const d=reinvestmentDecision(s,p);
  const assignment=(w.equipmentAssignments??[]).find(x=>x.assetId===p.assetId);
  const productId=w.catalog[assignment?.eventId]?.businessEmployment?.production?.eventId;
  const start=Math.floor(w.minute/1440)*1440;
  const already=(w.equipmentReplacements??[]).some(x=>x.autonomousReinvestment===true&&x.businessId===p.businessId&&x.minute>=start&&x.minute<=w.minute&&(w.catalog[(w.equipmentAssignments??[]).find(a=>a.assetId===x.oldAssetId)?.eventId]?.businessEmployment?.production?.eventId===productId));
  const blocked=d.ready&&(!productId||already);
  const strategy=(w.capitalStrategyPolicies??[]).find(x=>x.businessId===p.businessId&&x.effectiveMinute<=w.minute);
  let learning=null;
  if(strategy&&d.ready&&!blocked){
   if(!history.has(p.businessId))history.set(p.businessId,businessEquipmentReturnReview(s,p.businessId));
   learning=capitalExperienceAssessment(history.get(p.businessId),p,d.proposal,productId,strategy);
  }
  const calibrationPolicy=(w.capitalCalibrationPolicies??[]).find(x=>x.businessId===p.businessId&&x.effectiveMinute<=w.minute);
  let calibration=null;
  if(calibrationPolicy&&d.ready&&!blocked&&learning?.approved!==false){
   if(!forecasts.has(p.businessId))forecasts.set(p.businessId,businessCapitalForecastReview(s,p.businessId));
   calibration=capitalCalibrationAssessment(forecasts.get(p.businessId),calibrationPolicy,{productId,horizonDays:p.horizonDays,baselineGrossOre:learning?.cappedGrossOre??d.proposal.grossValueCeilingOre,purchaseOre:p.replacementCostOre,serviceReserveOre:p.newServiceCostOre,minimumCoverageBps:strategy?.minimumCoverageBps??10000});
  }
  const riskPolicy=(w.capitalRiskPolicies??[]).find(x=>x.businessId===p.businessId&&x.effectiveMinute<=w.minute);
  let risk=null;
  if(riskPolicy&&d.ready&&!blocked&&learning?.approved!==false&&calibration?.approved!==false){
   const h=(s.businessContracts??[]).find(x=>x.businessId===p.businessId),cash=businessEconomyReview(s,p.businessId);
   if(!cash.ok)throw Error('Unreconciled capital risk accounts');
   const freeCashOre=Math.max(0,cash.availableOre-negotiationExistingBlockCost(s,h,null));
   risk=capitalRiskAssessment(riskPolicy,{baseGrossOre:calibration?.adjustedGrossOre??learning?.cappedGrossOre??d.proposal.grossValueCeilingOre,ceilingGrossOre:d.proposal.grossValueCeilingOre,purchaseOre:p.replacementCostOre,serviceReserveOre:p.newServiceCostOre,freeCashOre});
  }
  const ready=d.ready&&!blocked&&learning?.approved!==false&&calibration?.approved!==false&&risk?.approved!==false;
  rows.push({...d,productId:productId??null,ready,reason:blocked?(already?'product-demand-already-allocated':'missing-product'):learning?.approved===false?learning.reason:calibration?.approved===false?calibration.reason:risk?.approved===false?risk.reason:d.reason,learning,calibration,risk,
   grossLessUpfrontOre:d.ready?d.proposal.grossLessUpfrontOre:0,
   saleSupportedUnits:d.ready?d.proposal.saleSupportedUnits:0,
   costOre:p.replacementCostOre});
 }
 return rows.sort((a,b)=>cmp(a.businessId,b.businessId)||Number(b.ready)-Number(a.ready)||(b.risk?.base.capitalSurplusOre??b.calibration?.adjustedSurplusOre??b.learning?.adjustedSurplusOre??b.grossLessUpfrontOre)-(a.risk?.base.capitalSurplusOre??a.calibration?.adjustedSurplusOre??a.learning?.adjustedSurplusOre??a.grossLessUpfrontOre)||b.saleSupportedUnits-a.saleSupportedUnits||a.costOre-b.costOre||cmp(a.assetId,b.assetId));
}
export function businessCapitalAllocationReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const rows=capitalAllocationCandidates(next).filter(x=>x.businessId===businessId);
 return {synthetic:true,authority:'read-only',businessId,minute:next.calendar.minute,budget:reinvestmentBudgetAt(next.calendar,businessId,next.calendar.minute),rows,preferredAssetId:rows.find(x=>x.ready)?.assetId??null,scope:'Rank individually eligible renewals by historical gross value less purchase price, supported units, lower cost and stable asset ID. Re-evaluate after each purchase; at most one automatic replacement per product per simulation day. No net profit forecast or globally optimal portfolio.'};
}


// 9D-51F7: retrospective capital return using ordinary-first retail
// allocation. No changes to sales, payroll, cash or depreciation journals.
export function businessEquipmentReturnReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,h=(next.businessContracts??[]).find(x=>x.businessId===businessId);
 if(!h)return null;
 const capital=businessEquipmentReview(next,businessId),technology=businessTechnologyReview(next,businessId),maintenance=businessMaintenanceReview(next,businessId),cash=businessEconomyReview(next,businessId);
 if(!cash.ok)throw Error('Unreconciled capital return accounts');
 const safe=n=>{if(!Number.isSafeInteger(n)||n<0)throw Error('Unsafe capital return amount');return n;};
 const rows=capital.rows.map(a=>{
  const t=technology.rows.find(x=>x.assetId===a.assetId),services=maintenance.services.filter(x=>x.assetId===a.assetId);
  return {...a,productId:t?.productId??null,extraProducedUnits:0,attributedSoldUnits:0,attributedGrossReceiptsOre:0,maintenanceExpenseOre:safe(services.reduce((n,x)=>n+x.costOre,0)),firstAllocatedSaleMinute:null,paybackMinute:null,allocationSupported:true,services,saleAllocations:[]};
 });
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),products=[];
 for(const p of cash.production??[]){
  const jobs=new Map(h.employmentEvents.filter(j=>j.production?.eventId===p.eventId).map(j=>[j.eventId,j]));
  const product=h.products.find(x=>x.eventId===p.eventId),events=[];
  // Do not invent attribution for wholesale, freight or estate outflows,
  // or compete for units already attributed by the specialization model.
  const supported=!(p.wholesaleSold||p.estateSold||p.freightSold||p.freightReserved||(w.specializationPolicies??[]).some(x=>jobs.has(x.eventId)));
  for(const l of w.legs){
   if(l.type!=='event'||l.status!=='completed')continue;
   const eventId=bookings.get(l.bookingId)?.eventId,j=jobs.get(eventId);
   if(j&&l.bookingId.startsWith('["work8g",')){
    const minute=materialWorkRef(l),units=productionUnitsAt(w,eventId,l.actorId,minute,j.production.units),assignment=equipmentAssignmentAt(w,eventId,l.actorId,minute),extra=equipmentBonusAt(w,eventId,l.actorId,minute);
    const row=extra?rows.find(a=>a.assetId===assignment?.assetId):null;
    if(extra>units||extra&&!row)throw Error('Invalid equipment return units');
    events.push({minute:l.end,order:0,ref:l.id,units,extra,row});
   }else if(eventId===p.eventId&&l.bookingId.startsWith('["9d48-product",'))events.push({minute:l.end,order:1,ref:l.id,units:product.units,amountOre:l.priceOre});
  }
  events.sort((a,b)=>a.minute-b.minute||a.order-b.order||cmp(a.ref,b.ref));
  let ordinary=0,produced=0,sold=0,allocated=0,receipts=0;const lots=[];
  for(const e of events){
   if(e.order===0){
    produced=safe(produced+e.units);ordinary=safe(ordinary+e.units-e.extra);
    if(e.extra){e.row.extraProducedUnits=safe(e.row.extraProducedUnits+e.extra);lots.push({row:e.row,remaining:e.extra});}
    continue;
   }
   sold=safe(sold+e.units);
   if(!supported)continue;
   let needed=e.units,used=Math.min(ordinary,needed);ordinary-=used;needed-=used;
   for(const lot of lots){
    if(!needed)break;
    const units=Math.min(needed,lot.remaining);if(!units)continue;
    const amount=Number(BigInt(e.amountOre)*BigInt(units)/BigInt(e.units)),row=lot.row;
    row.attributedSoldUnits=safe(row.attributedSoldUnits+units);row.attributedGrossReceiptsOre=safe(row.attributedGrossReceiptsOre+amount);
    row.saleAllocations.push({minute:e.minute,units,amountOre:amount});
    if(row.firstAllocatedSaleMinute===null)row.firstAllocatedSaleMinute=e.minute;
    const costToDate=row.costOre+row.services.filter(x=>x.minute<=e.minute).reduce((n,x)=>n+x.costOre,0);
    if(row.paybackMinute===null&&row.attributedGrossReceiptsOre>=costToDate)row.paybackMinute=e.minute;
    allocated=safe(allocated+units);receipts=safe(receipts+amount);lot.remaining-=units;needed-=units;
   }
   if(needed)throw Error('Equipment return exceeds produced inventory');
  }
  if(produced!==p.produced||sold!==p.sold||receipts>p.receiptsOre)throw Error('Unreconciled equipment return inventory');
  if(!supported)for(const row of rows.filter(a=>a.productId===p.eventId))row.allocationSupported=false;
  products.push({productId:p.eventId,produced,retailSold:sold,retailReceiptsOre:p.receiptsOre,allocationSupported:supported,attributedSoldUnits:supported?allocated:null,attributedGrossReceiptsOre:supported?receipts:null});
 }
 for(const row of rows){
  const expected=technology.rows.find(x=>x.assetId===row.assetId)?.extraProducedUnits??0;
  if(row.extraProducedUnits!==expected)throw Error('Unreconciled equipment bonus');
  row.capitalAndServiceCashOre=safe(row.costOre+row.maintenanceExpenseOre);
  if(!row.allocationSupported){
   for(const key of ['attributedSoldUnits','attributedGrossReceiptsOre','attributedUnsoldUnits','firstAllocatedSaleMinute','paybackMinute','paybackDays','capitalCashSurplusOre','capitalAccountingContributionOre','cashReturnRatio','currentlyCovered'])row[key]=null;
  }else{
   row.attributedUnsoldUnits=safe(row.extraProducedUnits-row.attributedSoldUnits);
   row.capitalCashSurplusOre=row.attributedGrossReceiptsOre-row.capitalAndServiceCashOre;
   row.capitalAccountingContributionOre=row.attributedGrossReceiptsOre-row.depreciationOre-row.maintenanceExpenseOre;
   row.cashReturnRatio=row.capitalCashSurplusOre/row.capitalAndServiceCashOre;
   row.paybackDays=row.paybackMinute===null?null:(row.paybackMinute-row.minute)/1440;
   row.currentlyCovered=row.capitalCashSurplusOre>=0;
  }
  row.netProfitOre=null; // No causal sales counterfactual or full cost allocation.
  delete row.services;
 }
 const maintenanceExpenseOre=safe(rows.reduce((n,a)=>n+a.maintenanceExpenseOre,0));
 if(maintenanceExpenseOre!==maintenance.expenseOre)throw Error('Unreconciled equipment return maintenance');
 const allocationComplete=rows.every(a=>a.allocationSupported);
 const attributedGrossReceiptsOre=allocationComplete?safe(rows.reduce((n,a)=>n+a.attributedGrossReceiptsOre,0)):null;
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,investmentOre:capital.investmentOre,depreciationOre:capital.depreciationOre,bookValueOre:capital.bookValueOre,maintenanceExpenseOre,allocationComplete,attributedGrossReceiptsOre,capitalCashSurplusOre:allocationComplete?attributedGrossReceiptsOre-capital.investmentOre-maintenanceExpenseOre:null,netProfitOre:null,rows,products,scope:'Ordinary units first, equipment bonus lots in completion order, actual retail receipts only. Cash coverage includes purchase and paid service; accounting contribution includes depreciation instead of purchase. First coverage can later reverse. Neither measure is causal net profit; no wholesale, estate, freight or overlapping specialization attribution.'};
}


// 9D-51F8: explicit experience-based guard, only for comparable mature
// fully sold bonus output. Unsold or unsupported inventory is not a loss label.
// Observed receipts cap the scenario; they never create future cash.
function validateCapitalStrategy(s,contracts){
 const w=s.calendar,rows=w.capitalStrategyPolicies??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore capital strategy history');
 for(const p of rows){
  const wind=businessWindDownAt(w,p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute>w.minute||wind&&p.publishedMinute>=wind.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440||!int(p.minimumSamples)||p.minimumSamples<1||p.minimumSamples>20||!int(p.minimumCoverageBps)||p.minimumCoverageBps<10000||p.minimumCoverageBps>50000)throw Error('Invalid capital strategy');
  seen.add(p.businessId);
 }
}
export function enableBusinessCapitalStrategy(s,{synthetic,accepted,businessId,minimumSamples,minimumCoverageBps}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit capital strategy required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.capitalStrategyPolicies??=[]).push({synthetic:true,accepted:true,businessId,minimumSamples,minimumCoverageBps,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateCapitalStrategy(next,next.businessContracts??[]);return next;
}
function capitalExperienceAssessment(history,p,proposal,productId,strategy){
 const comparable=(history?.rows??[]).filter(a=>a.productId===productId&&a.allocationSupported&&a.bookValueOre===0&&a.extraProducedUnits>0&&a.attributedUnsoldUnits===0);
 const units=comparable.reduce((n,a)=>n+BigInt(a.attributedSoldUnits),0n),receipts=comparable.reduce((n,a)=>n+BigInt(a.attributedGrossReceiptsOre),0n),costs=comparable.reduce((n,a)=>n+BigInt(a.capitalAndServiceCashOre),0n);
 const mature=comparable.length>=strategy.minimumSamples&&units>0n;
 const totalCostOre=p.replacementCostOre+p.newServiceCostOre;
 const historicalUnitReceiptsOre=units>0n?Number(receipts/units):null;
 const cappedGrossOre=mature?Number([BigInt(proposal.grossValueCeilingOre),receipts*BigInt(proposal.saleSupportedUnits)/units].reduce((a,b)=>a<b?a:b)):proposal.grossValueCeilingOre;
 const approved=!mature||BigInt(cappedGrossOre)*10000n>=BigInt(totalCostOre)*BigInt(strategy.minimumCoverageBps);
 return {sampleAssetIds:comparable.map(a=>a.assetId).sort(cmp),sampleCount:comparable.length,minimumSamples:strategy.minimumSamples,minimumCoverageBps:strategy.minimumCoverageBps,evidenceStatus:mature?'comparable-mature-sales':'insufficient-mature-sales',historicalUnitReceiptsOre,historicalCashCoverageRatio:costs>0n?Number(receipts)/Number(costs):null,scenarioGrossOre:proposal.grossValueCeilingOre,cappedGrossOre,serviceReserveOre:p.newServiceCostOre,totalCostOre,adjustedSurplusOre:mature?cappedGrossOre-totalCostOre:proposal.grossLessUpfrontOre,approved,reason:!mature?'insufficient-history-no-extra-gate':approved?'historical-coverage-met':'historical-coverage-below-policy'};
}
export function businessCapitalStrategyReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const p=(next.calendar.capitalStrategyPolicies??[]).find(x=>x.businessId===businessId);
 if(!p)return null;
 return {synthetic:true,authority:'read-only',businessId,minute:next.calendar.minute,policy:{...p},active:next.calendar.minute>=p.effectiveMinute,rows:capitalAllocationCandidates(next).filter(x=>x.businessId===businessId),scope:'Optional prospective policy: same-product mature fully sold bonus lots; cap scenario receipts by historical receipts per unit, reserve one service, compare against explicit minimum coverage. Incomplete history does not add a gate. No net profit forecast or repeated lifetime service estimate.'};
}


// 9D-51F9: freeze the actual decision scenario at settlement. Existing
// pre-forecast records remain readable; never fabricate a past forecast.
function capitalForecastSnapshot(p,d,minute){
 const proposal=d.proposal,learning=d.learning;
 const baselineGrossOre=learning?.cappedGrossOre??proposal.grossValueCeilingOre,grossOre=d.calibration?.adjustedGrossOre??baselineGrossOre;
 return {version:d.calibration?2:1,minute,horizonDays:p.horizonDays,endMinute:minute+p.horizonDays*1440,productId:d.productId,
  scenarioExtraUnits:proposal.extraUnits,scenarioSaleUnits:proposal.saleSupportedUnits,scenarioGrossCeilingOre:proposal.grossValueCeilingOre,forecastGrossOre:grossOre,
  purchaseOre:p.replacementCostOre,serviceReserveOre:p.newServiceCostOre,forecastCapitalSurplusOre:grossOre-p.replacementCostOre-p.newServiceCostOre,
  evidenceStatus:learning?.evidenceStatus??'unadjusted-scenario',sampleCount:learning?.sampleCount??0,...(d.calibration?{calibration:structuredClone(d.calibration)}:{})};
}
function validateCapitalForecasts(s){
 const w=s.calendar;
 for(const row of w.equipmentReplacements??[]){
  const f=row.capitalForecast;if(f===undefined)continue;
  const p=(w.autonomousReinvestmentPolicies??[]).find(x=>x.businessId===row.businessId&&x.assetId===row.oldAssetId&&x.newAssetId===row.newAssetId);
  const a=(w.equipmentAssignments??[]).find(x=>x.assetId===row.oldAssetId),productId=w.catalog[a?.eventId]?.businessEmployment?.production?.eventId;
  const strategy=(w.capitalStrategyPolicies??[]).find(x=>x.businessId===row.businessId&&x.effectiveMinute<=row.minute);
  const baseGross=f?.version===2?f.calibration?.baselineGrossOre:f?.forecastGrossOre;
  if(row.autonomousReinvestment!==true||!p||!a||!productId||!f||![1,2].includes(f.version)||f.minute!==row.minute||f.horizonDays!==p.horizonDays||f.endMinute!==row.minute+p.horizonDays*1440||f.productId!==productId||
   !int(f.scenarioExtraUnits)||!f.scenarioExtraUnits||!int(f.scenarioSaleUnits)||!f.scenarioSaleUnits||f.scenarioSaleUnits>f.scenarioExtraUnits||
   !int(f.scenarioGrossCeilingOre)||!int(f.forecastGrossOre)||!int(baseGross)||f.forecastGrossOre>baseGross||baseGross>f.scenarioGrossCeilingOre||f.scenarioGrossCeilingOre<=row.costOre||f.purchaseOre!==row.costOre||f.serviceReserveOre!==p.newServiceCostOre||
   f.forecastCapitalSurplusOre!==f.forecastGrossOre-f.purchaseOre-f.serviceReserveOre||!int(f.sampleCount)||!['unadjusted-scenario','comparable-mature-sales','insufficient-mature-sales'].includes(f.evidenceStatus)||
   (!strategy?(f.evidenceStatus!=='unadjusted-scenario'||f.sampleCount!==0):(f.evidenceStatus==='unadjusted-scenario'||(f.evidenceStatus==='comparable-mature-sales')!==(f.sampleCount>=strategy.minimumSamples)))||
   (f.evidenceStatus!=='comparable-mature-sales'&&baseGross!==f.scenarioGrossCeilingOre)||
   (f.evidenceStatus==='comparable-mature-sales'&&BigInt(baseGross)*10000n<BigInt(f.purchaseOre+f.serviceReserveOre)*BigInt(strategy.minimumCoverageBps)))throw Error('Invalid capital forecast snapshot');
  if(f.version===2)validateCalibrationSnapshot(w,row,f,strategy);
  else if(f.calibration!==undefined)throw Error('Unexpected calibration snapshot');
 }
}
export function businessCapitalForecastReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,returns=businessEquipmentReturnReview(next,businessId);
 if(!returns)return null;
 const rows=[];
 for(const row of (w.equipmentReplacements??[]).filter(x=>x.businessId===businessId&&x.autonomousReinvestment===true)){
  const f=row.capitalForecast;
  if(!f){rows.push({assetId:row.newAssetId,minute:row.minute,status:'legacy-no-forecast',forecast:null,actual:null});continue;}
  const a=returns.rows.find(x=>x.assetId===row.newAssetId),cutoffMinute=Math.min(w.minute,f.endMinute),mature=w.minute>=f.endMinute;
  if(!a?.allocationSupported){rows.push({assetId:row.newAssetId,minute:row.minute,status:'allocation-unavailable',forecast:{...f},actual:null});continue;}
  const sales=a.saleAllocations.filter(x=>x.minute<=cutoffMinute),actualGrossOre=sales.reduce((n,x)=>n+x.amountOre,0),soldUnits=sales.reduce((n,x)=>n+x.units,0);
  const serviceOre=(w.equipmentMaintenance??[]).filter(x=>x.assetId===row.newAssetId&&x.minute<=cutoffMinute).reduce((n,x)=>n+x.costOre,0);
  const capitalSurplusOre=actualGrossOre-f.purchaseOre-serviceOre;
  if(![actualGrossOre,soldUnits,serviceOre].every(int)||!Number.isSafeInteger(capitalSurplusOre))throw Error('Unsafe forecast evaluation');
  rows.push({assetId:row.newAssetId,minute:row.minute,status:mature?'evaluated':'in-progress',forecast:{...f},actual:{cutoffMinute,soldUnits,grossOre:actualGrossOre,serviceOre,capitalSurplusOre},comparison:mature?{grossVarianceOre:actualGrossOre-f.forecastGrossOre,soldUnitVariance:soldUnits-f.scenarioSaleUnits,capitalSurplusVarianceOre:capitalSurplusOre-f.forecastCapitalSurplusOre,serviceVarianceOre:serviceOre-f.serviceReserveOre,grossTargetMet:actualGrossOre>=f.forecastGrossOre}:null});
 }
 rows.sort((a,b)=>a.minute-b.minute||cmp(a.assetId,b.assetId));
 const evaluated=rows.filter(x=>x.status==='evaluated');
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,rows,evaluatedCount:evaluated.length,inProgressCount:rows.filter(x=>x.status==='in-progress').length,grossTargetMetCount:evaluated.filter(x=>x.comparison.grossTargetMet).length,scope:'Stored decision-time scenario versus ordinary-first retail allocation through the original horizon. One service reserve, not full life-cycle cost. Before horizon no final variance; later sales do not change the horizon totals. Unsupported allocation and legacy purchases remain unscored. Not causal net profit or cryptographic proof of historical state.'};
}


// 9D-51F10: conservative forecast calibration. Use the original baseline
// rather than recursively discounting already calibrated forecasts.
function validateCapitalCalibration(s,contracts){
 const w=s.calendar,rows=w.capitalCalibrationPolicies??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore capital calibration history');
 for(const p of rows){
  const wind=businessWindDownAt(w,p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute>w.minute||wind&&p.publishedMinute>=wind.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440||!int(p.minimumSamples)||p.minimumSamples<1||p.minimumSamples>20||!int(p.maximumSamples)||p.maximumSamples<p.minimumSamples||p.maximumSamples>100)throw Error('Invalid capital calibration policy');
  seen.add(p.businessId);
 }
}
export function enableBusinessCapitalCalibration(s,{synthetic,accepted,businessId,minimumSamples,maximumSamples}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit capital calibration required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.capitalCalibrationPolicies??=[]).push({synthetic:true,accepted:true,businessId,minimumSamples,maximumSamples,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateCapitalCalibration(next,next.businessContracts??[]);return next;
}
function capitalCalibrationAssessment(history,policy,{productId,horizonDays,baselineGrossOre,purchaseOre,serviceReserveOre,minimumCoverageBps}){
 const samples=(history?.rows??[]).filter(x=>x.status==='evaluated'&&x.forecast.productId===productId&&x.forecast.horizonDays===horizonDays).sort((a,b)=>b.forecast.endMinute-a.forecast.endMinute||cmp(a.assetId,b.assetId)).slice(0,policy.maximumSamples).map(x=>({assetId:x.assetId,endMinute:x.forecast.endMinute,baselineGrossOre:x.forecast.calibration?.baselineGrossOre??x.forecast.forecastGrossOre,actualGrossOre:x.actual.grossOre}));
 const baseline=samples.reduce((n,x)=>n+BigInt(x.baselineGrossOre),0n),actual=samples.reduce((n,x)=>n+BigInt(x.actualGrossOre),0n),mature=samples.length>=policy.minimumSamples&&baseline>0n;
 const factorBps=mature?Number(actual>=baseline?10000n:actual*10000n/baseline):10000;
 const adjustedGrossOre=Number(BigInt(baselineGrossOre)*BigInt(factorBps)/10000n),totalCostOre=purchaseOre+serviceReserveOre;
 const approved=!mature||BigInt(adjustedGrossOre)*10000n>=BigInt(totalCostOre)*BigInt(minimumCoverageBps);
 return {samples,minimumSamples:policy.minimumSamples,maximumSamples:policy.maximumSamples,evidenceStatus:mature?'calibrated':'insufficient-evaluated-history',factorBps,baselineGrossOre,adjustedGrossOre,totalCostOre,minimumCoverageBps,adjustedSurplusOre:adjustedGrossOre-totalCostOre,approved,reason:!mature?'insufficient-evaluated-history':approved?'calibrated-coverage-met':'calibrated-coverage-below-policy'};
}
function validateCalibrationSnapshot(w,row,f,strategy){
 const c=f.calibration,p=(w.capitalCalibrationPolicies??[]).find(x=>x.businessId===row.businessId&&x.effectiveMinute<=row.minute);
 if(!p||!c||!Array.isArray(c.samples)||c.samples.length>p.maximumSamples||c.minimumSamples!==p.minimumSamples||c.maximumSamples!==p.maximumSamples||c.minimumCoverageBps!==(strategy?.minimumCoverageBps??10000)||!int(c.baselineGrossOre)||c.totalCostOre!==f.purchaseOre+f.serviceReserveOre)throw Error('Invalid forecast calibration');
 const seen=new Set();let baseline=0n,actual=0n;
 for(const x of c.samples){
  const prior=(w.equipmentReplacements??[]).find(y=>y.newAssetId===x?.assetId&&y.businessId===row.businessId&&y.autonomousReinvestment===true),q=prior?.capitalForecast;
  if(!q||seen.has(x.assetId)||prior.minute>=row.minute||q.endMinute!==x.endMinute||x.endMinute>row.minute||q.productId!==f.productId||q.horizonDays!==f.horizonDays||x.baselineGrossOre!==(q.calibration?.baselineGrossOre??q.forecastGrossOre)||!int(x.actualGrossOre))throw Error('Invalid calibration sample');
  seen.add(x.assetId);baseline+=BigInt(x.baselineGrossOre);actual+=BigInt(x.actualGrossOre);
 }
 const mature=c.samples.length>=p.minimumSamples&&baseline>0n,factor=mature?Number(actual>=baseline?10000n:actual*10000n/baseline):10000;
 const gross=Number(BigInt(c.baselineGrossOre)*BigInt(factor)/10000n);
 if(c.evidenceStatus!==(mature?'calibrated':'insufficient-evaluated-history')||c.factorBps!==factor||c.adjustedGrossOre!==gross||f.forecastGrossOre!==gross||c.adjustedSurplusOre!==gross-c.totalCostOre||c.approved!==true||c.reason!==(mature?'calibrated-coverage-met':'insufficient-evaluated-history')||mature&&BigInt(gross)*10000n<BigInt(c.totalCostOre)*BigInt(c.minimumCoverageBps))throw Error('Invalid forecast calibration arithmetic');
}
export function businessCapitalCalibrationReview(s,businessId,{productId,horizonDays,baselineGrossOre,purchaseOre,serviceReserveOre}={}){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 const p=(w.capitalCalibrationPolicies??[]).find(x=>x.businessId===businessId);
 if(!p)return null;
 const h=(next.businessContracts??[]).find(x=>x.businessId===businessId);
 if(!h?.products?.some(x=>x.eventId===productId)||!int(horizonDays)||horizonDays<1||horizonDays>90||!int(baselineGrossOre)||!int(purchaseOre)||!purchaseOre||!int(serviceReserveOre)||!Number.isSafeInteger(purchaseOre+serviceReserveOre))throw Error('Invalid calibration scenario');
 const strategy=(w.capitalStrategyPolicies??[]).find(x=>x.businessId===businessId&&x.effectiveMinute<=w.minute),active=w.minute>=p.effectiveMinute;
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,policy:{...p},active,assessment:active?capitalCalibrationAssessment(businessCapitalForecastReview(next,businessId),p,{productId,horizonDays,baselineGrossOre,purchaseOre,serviceReserveOre,minimumCoverageBps:strategy?.minimumCoverageBps??10000}):null,scope:'Most recent evaluated same-product and same-horizon forecasts only. Realized receipts divided by original pre-calibration baseline, capped at 100%; insufficient history leaves baseline unchanged. No upward speculation, no invented net profit. Stored sample amounts are consistency checked, not cryptographically verified.'};
}


// 9D-51F11: deterministic stress scenarios, not statistical probabilities.
// The service allowance and protected cash floor are planning constraints,
// not new journal entries or a permanently ring-fenced cash account.
function capitalRiskAssessment(policy,{baseGrossOre,ceilingGrossOre,purchaseOre,serviceReserveOre,freeCashOre}){
 const totalCostOre=purchaseOre+serviceReserveOre;
 if(![baseGrossOre,ceilingGrossOre,purchaseOre,serviceReserveOre,freeCashOre,totalCostOre].every(int)||baseGrossOre>ceilingGrossOre)throw Error('Invalid capital risk scenario');
 const downsideGrossOre=Number(BigInt(baseGrossOre)*BigInt(policy.downsideBps)/10000n);
 const scenario=grossOre=>({grossOre,capitalSurplusOre:grossOre-totalCostOre});
 const downside=scenario(downsideGrossOre),base=scenario(baseGrossOre),upside=scenario(ceilingGrossOre);
 const downsideLossOre=Math.max(0,-downside.capitalSurplusOre),cashAfterReserveOre=freeCashOre-totalCostOre;
 const reasons=[];
 if(base.capitalSurplusOre<0)reasons.push('risk-base-uncovered');
 if(cashAfterReserveOre<policy.minimumCashAfterOre)reasons.push('risk-cash-buffer');
 if(downsideLossOre>policy.maximumDownsideLossOre)reasons.push('risk-downside-limit');
 return {downsideBps:policy.downsideBps,minimumCashAfterOre:policy.minimumCashAfterOre,maximumDownsideLossOre:policy.maximumDownsideLossOre,purchaseOre,serviceReserveOre,totalCostOre,freeCashOre,cashAfterReserveOre,downside,base,upside,downsideLossOre,approved:reasons.length===0,reason:reasons[0]??'risk-limits-met',reasons};
}
function validateCapitalRisk(s,contracts){
 const w=s.calendar,rows=w.capitalRiskPolicies??[],seen=new Set();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore capital risk history');
 for(const p of rows){
  const wind=businessWindDownAt(w,p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute>w.minute||wind&&p.publishedMinute>=wind.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440||!int(p.downsideBps)||p.downsideBps>10000||!int(p.minimumCashAfterOre)||p.minimumCashAfterOre>1000000000||!int(p.maximumDownsideLossOre)||p.maximumDownsideLossOre>1000000000)throw Error('Invalid capital risk policy');
  seen.add(p.businessId);
 }
 for(const row of w.equipmentReplacements??[]){
  const p=rows.find(x=>x.businessId===row.businessId&&x.effectiveMinute<=row.minute),r=row.capitalRisk,f=row.capitalForecast;
  if(r===undefined){if(p&&row.autonomousReinvestment===true)throw Error('Missing capital risk snapshot');continue;}
  if(!p||!f||row.autonomousReinvestment!==true||!r||!int(r.freeCashOre))throw Error('Invalid capital risk snapshot');
  const expected=capitalRiskAssessment(p,{baseGrossOre:f.forecastGrossOre,ceilingGrossOre:f.scenarioGrossCeilingOre,purchaseOre:f.purchaseOre,serviceReserveOre:f.serviceReserveOre,freeCashOre:r.freeCashOre});
  if(!expected.approved||JSON.stringify(r)!==JSON.stringify(expected))throw Error('Invalid capital risk snapshot');
 }
}
export function enableBusinessCapitalRisk(s,{synthetic,accepted,businessId,downsideBps,minimumCashAfterOre,maximumDownsideLossOre}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit capital risk policy required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.capitalRiskPolicies??=[]).push({synthetic:true,accepted:true,businessId,downsideBps,minimumCashAfterOre,maximumDownsideLossOre,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateCapitalRisk(next,next.businessContracts??[]);return next;
}
export function businessCapitalRiskReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 const p=(w.capitalRiskPolicies??[]).find(x=>x.businessId===businessId);
 if(!p)return null;
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,policy:{...p},active:w.minute>=p.effectiveMinute,rows:capitalAllocationCandidates(next).filter(x=>x.businessId===businessId),settled:(w.equipmentReplacements??[]).filter(x=>x.businessId===businessId&&x.capitalRisk).map(x=>({assetId:x.newAssetId,minute:x.minute,risk:structuredClone(x.capitalRisk)})),scope:'Downside stress, base calibrated scenario and original gross ceiling; no probability or full net profit. Purchase and one service allowance must fit current free cash after protected payroll and operating commitments plus explicit cash floor. Allowance and floor are decision-time checks, not cash reservations; recorded risk snapshots are internally consistent, not independent historical proofs.'};
}


// 9D-51F12: prospective daily liquidity supervision. Existing obligations
// keep their normal priority; only discretionary automatic training and
// replacement are paused. A cash target is not a separate cash account.
function emergencyObservation(p,previous,{minute,freeCashOre,arrearsOre}){
 const distressed=arrearsOre>0||freeCashOre<p.crisisCashOre;
 const healthy=arrearsOre===0&&freeCashOre>=p.recoveryCashOre;
 let status=previous?.status??'normal',healthyDays=0;
 if(distressed)status='crisis';
 else if(status!=='normal'){
  healthyDays=healthy?(previous?.healthyDays??0)+1:0;
  if(healthyDays>=p.recoveryDays){status='normal';healthyDays=0;}
  else status=healthy?'recovering':'crisis';
 }
 return {businessId:p.businessId,minute,freeCashOre,arrearsOre,status,healthyDays};
}
function emergencyCash(s,businessId){
 const h=(s.businessContracts??[]).find(x=>x.businessId===businessId),cash=businessEconomyReview(s,businessId);
 if(!h?.operations||!cash?.ok)throw Error('Unreconciled emergency accounts');
 return {minute:s.calendar.minute,freeCashOre:Math.max(0,cash.availableOre-negotiationExistingBlockCost(s,h,null)),arrearsOre:cash.operations.arrearsOre};
}
function validateBusinessEmergency(s,contracts){
 const w=s.calendar,policies=w.businessEmergencyPolicies??[],observations=w.businessEmergencyObservations??[],seen=new Set(),last=new Map();
 if(!Array.isArray(policies)||!Array.isArray(observations)||(policies.length||observations.length)&&w.archive)throw Error('Restore business emergency history');
 for(const p of policies){
  const wind=businessWindDownAt(w,p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute>w.minute||wind&&p.publishedMinute>=wind.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440||!int(p.crisisCashOre)||!int(p.recoveryCashOre)||p.recoveryCashOre<=p.crisisCashOre||p.recoveryCashOre>1000000000||!int(p.recoveryDays)||p.recoveryDays<1||p.recoveryDays>30)throw Error('Invalid business emergency policy');
  seen.add(p.businessId);
 }
 for(const r of observations){
  const p=policies.find(x=>x.businessId===r?.businessId),prev=last.get(r?.businessId);
  if(!p||!int(r.minute)||r.minute>w.minute||r.minute!==(prev?prev.minute+1440:p.effectiveMinute)||!int(r.freeCashOre)||!int(r.arrearsOre)||JSON.stringify(r)!==JSON.stringify(emergencyObservation(p,prev,r)))throw Error('Invalid emergency observation');
  last.set(r.businessId,r);
 }
 // A boundary reached but not yet decided need not have a sample.
 for(const p of policies){
  const required=Math.floor((w.minute-1)/1440)*1440;
  if(required>=p.effectiveMinute&&(last.get(p.businessId)?.minute??-1)<required)throw Error('Missing emergency observation');
 }
}
export function enableBusinessEmergency(s,{synthetic,accepted,businessId,crisisCashOre,recoveryCashOre,recoveryDays}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit business emergency policy required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.businessEmergencyPolicies??=[]).push({synthetic:true,accepted:true,businessId,crisisCashOre,recoveryCashOre,recoveryDays,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateBusinessEmergency(next,next.businessContracts??[]);return next;
}
function emergencyStatus(s,businessId){
 const w=s.calendar,p=(w.businessEmergencyPolicies??[]).find(x=>x.businessId===businessId&&x.effectiveMinute<=w.minute);
 if(!p)return null;
 const previous=(w.businessEmergencyObservations??[]).filter(x=>x.businessId===businessId).at(-1);
 const cash=emergencyCash(s,businessId);
 // At a not-yet-processed midnight show the same prospective decision.
 const current=w.minute%1440===0&&previous?.minute!==w.minute?emergencyObservation(p,previous,cash):previous;
 const liveDistress=cash.arrearsOre>0||cash.freeCashOre<p.crisisCashOre;
 return {policy:p,current,cash,blocked:liveDistress||current?.status!=='normal'};
}
function observeBusinessEmergency(s){
 const w=s.calendar;if(w.minute%1440!==0)return;
 for(const p of w.businessEmergencyPolicies??[]){
  if(p.effectiveMinute>w.minute)continue;
  const previous=(w.businessEmergencyObservations??[]).filter(x=>x.businessId===p.businessId).at(-1);
  if(previous?.minute===w.minute)continue;
  const cash=emergencyCash(s,p.businessId);
  (w.businessEmergencyObservations??=[]).push(emergencyObservation(p,previous,cash));
 }
 validateBusinessEmergency(s,s.businessContracts??[]);
}
function emergencyDiscretionaryBlock(s,businessId,costOre){
 const r=emergencyStatus(s,businessId);
 if(!r)return null;
 if(r.blocked)return 'emergency-investment-pause';
 if(r.cash.freeCashOre-costOre<r.policy.recoveryCashOre)return 'emergency-cash-target';
 return null;
}
export function businessEmergencyReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 const p=(w.businessEmergencyPolicies??[]).find(x=>x.businessId===businessId);
 if(!p)return null;
 const r=emergencyStatus(next,businessId);
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,policy:{...p},active:!!r,status:r?.current?.status??'not-effective',investmentPaused:r?.blocked??false,liveCash:r?.cash??null,observations:(w.businessEmergencyObservations??[]).filter(x=>x.businessId===businessId).map(x=>({...x})),scope:'Daily cash after existing payroll and operating commitments; arrears or low cash trigger crisis. Consecutive healthy days restore normality; discretionary automatic training and replacement are blocked during crisis and recovery, or if they would breach the cash target. Existing work, essential service and manual actions retain their original rules. No separate reserve or invented money.'};
}


// 9D-51F13: daily recovery proposals, not automatic owner debits or loans.
// An opt-in distribution guard retains realized surplus while recovering.
function recoveryPolicyAt(w,businessId){
 return (w.businessRecoveryPolicies??[]).find(p=>p.businessId===businessId&&p.effectiveMinute<=w.minute);
}
function recoveryOwnerCapacity(s,actorId){
 const w=s.calendar,a=w.agents[actorId],l=s.economy.accounts[actorId],p=s.profiles[actorId]?.economyPolicy;
 if(a?.kind!=='npc'||!l||!p||!reconcileEconomy(s,actorId)?.ok)return 0;
 const pending=w.legs.filter(q=>q.actorId===actorId&&q.status==='pending').reduce((n,q)=>n+q.priceOre,0);
 const gifts=l.entries.filter(e=>e.kind==='family-gift-received'&&e.minute>=Math.floor(w.minute/1440)*1440).reduce((n,e)=>n+e.amountOre,0);
 const protectedOre=pending+gifts+p.foodReserveOre+p.rentOre+p.fixedOre+l.arrearsOre;
 if(!int(protectedOre))throw Error('Unsafe recovery owner capacity');
 return Math.max(0,a.balanceOre-protectedOre);
}
function recoveryPlan(s,p){
 const w=s.calendar,h=s.businessContracts.find(x=>x.businessId===p.businessId),r=emergencyStatus(s,p.businessId),cash=businessEconomyReview(s,p.businessId);
 if(!r||!cash.ok)throw Error('Missing recovery accounts');
 const targetOre=r.policy.recoveryCashOre;
 const neededOre=Math.max(0,targetOre-r.cash.freeCashOre)+r.cash.arrearsOre;
 if(!int(neededOre))throw Error('Unsafe recovery target');
 const active=r.blocked||neededOre>0;
 let remaining=active?neededOre:0;
 const owners=[...equityAt(w,p.businessId,w.minute)].sort(([a],[b])=>cmp(a,b)).map(([actorId])=>{
  const capacityOre=recoveryOwnerCapacity(s,actorId),proposedOre=Math.min(remaining,capacityOre);
  remaining-=proposedOre;return {actorId,capacityOre,proposedOre};
 });
 const loans=savingsBankReview(s).loans.filter(x=>x.businessId===p.businessId&&x.outstandingPrincipalOre>0);
 const completedWeeks=Math.floor(w.minute/10080)-Math.floor(businessOrigin(w,p.businessId,s.businessStartedMinute)/10080);
 const loanReviewEligible=active&&remaining>0&&completedWeeks>=1&&r.cash.arrearsOre===0&&cash.operations.netTradingLessAssessedOre>0&&!loans.some(x=>x.status==='overdue'||x.restructure);
 return {businessId:p.businessId,minute:w.minute,status:r.current.status,active,freeCashOre:r.cash.freeCashOre,arrearsOre:r.cash.arrearsOre,targetOre,neededOre,owners,proposedOwnerCapitalOre:(active?neededOre:0)-remaining,unfundedOre:remaining,retainDistributions:active,loanReviewEligible,outstandingPrincipalOre:loans.reduce((n,x)=>n+x.outstandingPrincipalOre,0),action:!active?'monitor':neededOre===0?'observe-recovery':remaining===0?'request-owner-consent':loanReviewEligible?'request-owner-and-bank-review':'retain-cash-review-operations'};
}
function validateBusinessRecovery(s,contracts){
 const w=s.calendar,policies=w.businessRecoveryPolicies??[],plans=w.businessRecoveryPlans??[],seen=new Set(),last=new Map();
 if(!Array.isArray(policies)||!Array.isArray(plans)||(policies.length||plans.length)&&w.archive)throw Error('Restore business recovery history');
 for(const p of policies){
  const emergency=(w.businessEmergencyPolicies??[]).find(x=>x.businessId===p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!emergency||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute<emergency.publishedMinute||p.publishedMinute>w.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440)throw Error('Invalid business recovery policy');
  seen.add(p.businessId);
 }
 for(const r of plans){
  const p=policies.find(x=>x.businessId===r?.businessId),prev=last.get(r?.businessId),o=(w.businessEmergencyObservations??[]).find(x=>x.businessId===r?.businessId&&x.minute===r.minute),emergency=(w.businessEmergencyPolicies??[]).find(x=>x.businessId===r?.businessId);
  if(!p||!o||!emergency||!int(r.minute)||r.minute>w.minute||r.minute!==(prev?prev.minute+1440:p.effectiveMinute)||r.status!==o.status||r.freeCashOre!==o.freeCashOre||r.arrearsOre!==o.arrearsOre||r.targetOre!==emergency.recoveryCashOre||r.neededOre!==Math.max(0,r.targetOre-r.freeCashOre)+r.arrearsOre||r.active!==(o.status!=='normal'||r.neededOre>0)||r.retainDistributions!==r.active||!Array.isArray(r.owners)||!int(r.outstandingPrincipalOre)||typeof r.loanReviewEligible!=='boolean')throw Error('Invalid recovery plan');
  let remaining=r.active?r.neededOre:0;
  const ids=[...equityAt(w,r.businessId,r.minute)].map(([id])=>id).sort(cmp);
  if(JSON.stringify(ids)!==JSON.stringify(r.owners.map(x=>x.actorId)))throw Error('Invalid recovery ownership');
  for(const x of r.owners){
   if(!int(x.capacityOre)||x.proposedOre!==Math.min(remaining,x.capacityOre))throw Error('Invalid recovery proposal');
   remaining-=x.proposedOre;
  }
  if(r.unfundedOre!==remaining||r.proposedOwnerCapitalOre!==(r.active?r.neededOre:0)-remaining||r.loanReviewEligible&&(!r.active||!remaining||r.arrearsOre>0)||r.action!==(!r.active?'monitor':r.neededOre===0?'observe-recovery':remaining===0?'request-owner-consent':r.loanReviewEligible?'request-owner-and-bank-review':'retain-cash-review-operations'))throw Error('Invalid recovery totals');
  last.set(r.businessId,r);
 }
 for(const p of policies){
  const required=Math.floor((w.minute-1)/1440)*1440;
  if(required>=p.effectiveMinute&&(last.get(p.businessId)?.minute??-1)<required)throw Error('Missing daily recovery plan');
 }
}
export function enableBusinessRecovery(s,{synthetic,accepted,businessId}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit recovery policy required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.businessRecoveryPolicies??=[]).push({synthetic:true,accepted:true,businessId,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateBusinessRecovery(next,next.businessContracts??[]);return next;
}
function planBusinessRecovery(s){
 const w=s.calendar;if(w.minute%1440!==0)return;
 for(const p of w.businessRecoveryPolicies??[]){
  if(p.effectiveMinute>w.minute||(w.businessRecoveryPlans??[]).some(x=>x.businessId===p.businessId&&x.minute===w.minute))continue;
  const r=recoveryPlan(s,p);
  (w.businessRecoveryPlans??=[]).push(r);
 }
 validateBusinessRecovery(s,s.businessContracts??[]);
}
export function businessFinancialRecoveryReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,p=(w.businessRecoveryPolicies??[]).find(x=>x.businessId===businessId);
 if(!p)return null;
 const active=w.minute>=p.effectiveMinute;
 return {synthetic:true,authority:'proposal-only',businessId,minute:w.minute,policy:{...p},active,plan:active?recoveryPlan(next,p):null,history:(w.businessRecoveryPlans??[]).filter(x=>x.businessId===businessId).map(x=>structuredClone(x)),scope:'Daily owner-capacity and funding-gap proposals. Current equity holders only; actual contribution and bank underwriting need separate consent. Distribution guard preserves cash; ordinary work, service, debt and bills retain existing rules. No automatic financing, refinancing contract, expense cancellation or guarantee of recovery. Historical cash estimates are consistency checked, not independently replayed.'};
}


// 9D-51F14: compare zero-receipts liquidity stress with a hypothetical
// negotiated reduction in other fixed costs. No contract is modified.
export function businessRestructuringReview(s,businessId,{horizonDays=14,otherCostReductionBps=0}={}){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 if(!int(horizonDays)||horizonDays<1||horizonDays>90||!int(otherCostReductionBps)||otherCostReductionBps>10000)throw Error('Invalid restructuring scenario');
 const w=next.calendar,h=(next.businessContracts??[]).find(x=>x.businessId===businessId&&x.operations);
 if(!h)return null;
 const cash=businessEconomyReview(next,businessId),wind=businessWindDownReview(next,businessId),banking=savingsBankReview(next),recovery=businessFinancialRecoveryReview(next,businessId);
 if(!cash.ok)throw Error('Unreconciled restructuring accounts');
 const now=w.minute,endMinute=now+horizonDays*1440,origin=businessOrigin(w,businessId,next.businessStartedMinute),q=h.operations;
 const freeCashOre=Math.max(0,cash.availableOre-negotiationExistingBlockCost(next,h,null));
 const safe=n=>{if(!int(n))throw Error('Unsafe restructuring amounts');return n;};
 const obligations=[];
 for(let i=cash.operations.cycles+1,minute=(Math.floor(origin/1440)+i*q.cycleDays)*1440;minute<=endMinute&&!cash.liquidation;i++,minute+=q.cycleDays*1440){
  if(minute<=now)throw Error('Invalid future operating cycle');
  const otherSavingOre=Number(BigInt(q.otherOre)*BigInt(otherCostReductionBps)/10000n);
  obligations.push({minute,kind:'fixed-cost',amountOre:safe(q.rentOre+q.utilitiesOre+q.otherOre),otherSavingOre});
 }
 const loans=banking.loans.filter(x=>x.businessId===businessId&&x.outstandingPrincipalOre>0);
 for(const loan of loans)for(const t of loan.installments)if(t.paidMinute===null&&t.dueMinute<=endMinute)obligations.push({minute:Math.max(now,t.dueMinute),kind:'debt-service',amountOre:t.amountOre,otherSavingOre:0});
 obligations.sort((a,b)=>a.minute-b.minute||cmp(a.kind,b.kind));
 const totalDueOre=safe(obligations.reduce((n,x)=>n+x.amountOre,0)),potentialSavingsOre=safe(obligations.reduce((n,x)=>n+x.otherSavingOre,0));
 const stress=(savings,capital)=>{
  let remainingOre=freeCashOre+capital,firstShortfallMinute=null;
  if(!Number.isSafeInteger(remainingOre))throw Error('Unsafe restructuring liquidity');
  for(const x of obligations){
   remainingOre-=x.amountOre-(savings?x.otherSavingOre:0);
   if(!Number.isSafeInteger(remainingOre))throw Error('Unsafe restructuring liquidity');
   if(remainingOre<0&&firstShortfallMinute===null)firstShortfallMinute=x.minute;
  }
  return {assumedOwnerCapitalOre:capital,assumedSavingsOre:savings?potentialSavingsOre:0,endFreeCashOre:remainingOre,additionalFundingOre:Math.max(0,-remainingOre),firstShortfallMinute};
 };
 const proposedOwnerCapitalOre=recovery?.plan?.proposedOwnerCapitalOre??0;
 const base=stress(false,0),negotiated=stress(true,0),ownerSupported=stress(true,proposedOwnerCapitalOre);
 const nonperforming=banking.banks.some(b=>b.creditRisk.some(x=>x.businessId===businessId&&x.riskClass==='nonperforming'));
 const windDownEligible=wind.status==='operating'&&(nonperforming||cash.operations.cycles>=2&&cash.operations.arrearsOre>0&&cash.operations.netTradingLessAssessedOre<0);
 const stock=productionResponseReview(next,businessId)?.products??[];
 const productionReview=stock.map(x=>({productId:x.productId,observed:x.observed,priorSalesUnits:x.priorSalesUnits,projectedStockUnits:x.projectedStockUnits,targetStockUnits:x.targetStockUnits,allowNextBlock:x.allowNextBlock,reason:x.reason}));
 return {synthetic:true,authority:'proposal-only',businessId,minute:now,endMinute,horizonDays,otherCostReductionBps,freeCashOre,existingArrearsOre:cash.operations.arrearsOre,totalDueOre,potentialSavingsOre,obligations,base,negotiated,ownerSupported,productionReview,debt:{outstandingPrincipalOre:wind.principalOre,dueWithinHorizonOre:safe(obligations.filter(x=>x.kind==='debt-service').reduce((n,x)=>n+x.amountOre,0)),nonperforming,reviewRequired:nonperforming||loans.some(x=>x.status==='overdue'||x.restructure)||base.additionalFundingOre>0&&loans.length>0},windDown:{status:wind.status,eligibleForConsentedDecision:windDownEligible,knownClaimsOre:wind.knownClaimsOre,uncoveredClaimsOre:wind.uncoveredClaimsOre},recommendation:wind.status!=='operating'?'continue-existing-closure':windDownEligible&&ownerSupported.additionalFundingOre>0?'review-controlled-wind-down':cash.operations.arrearsOre>0?'resolve-existing-arrears':base.additionalFundingOre===0?'monitor-liquidity':negotiated.additionalFundingOre===0?'seek-cost-agreement':ownerSupported.additionalFundingOre===0?'seek-owner-consent-and-cost-agreement':'review-funding-and-operations',scope:'Zero new receipts and no additional discretionary spending. Current free cash already excludes existing commitments and operating reserve; future fixed bills and unpaid scheduled debt are deducted. Not a full going-concern cash forecast: no new work, taxes, purchases, interest changes or arrears settlement modeled. Other-cost savings and owner funding are hypothetical and require consent. No automatic closure, refinancing, cancellation or job loss.'};
}


// 9D-51F15: autonomous, bounded requests for equity from existing owners.
// An owner's explicit acceptance or counteroffer is required before any debit.
const recoveryNegotiationId=(businessId,minute)=>JSON.stringify(['9d51f15-owner',businessId,minute]);
function recoveryNegotiationStatus(o,minute){
 return o.settlement?'settled':o.rejection?'rejected':minute>=o.expiresMinute?'expired':o.counter?'countered':'offered';
}
function validateRecoveryNegotiations(s,contracts){
 const w=s.calendar,policies=w.recoveryNegotiationPolicies??[],offers=w.recoveryNegotiations??[],seen=new Set(),ids=new Set(),last=new Map();
 if(!Array.isArray(policies)||!Array.isArray(offers)||(policies.length||offers.length)&&w.archive)throw Error('Restore recovery negotiation history');
 for(const p of policies){
  const recovery=(w.businessRecoveryPolicies??[]).find(x=>x.businessId===p?.businessId);
  if(p?.synthetic!==true||p.accepted!==true||!recovery||!contracts.some(h=>h.businessId===p.businessId&&h.operations)||seen.has(p.businessId)||!int(p.publishedMinute)||p.publishedMinute<recovery.publishedMinute||p.publishedMinute>w.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440||!int(p.maximumOfferOre)||!p.maximumOfferOre||p.maximumOfferOre>1000000000||!int(p.validDays)||p.validDays<2||p.validDays>7)throw Error('Invalid recovery negotiation policy');
  seen.add(p.businessId);
 }
 for(const o of offers){
  const p=policies.find(x=>x.businessId===o?.businessId),plan=(w.businessRecoveryPlans??[]).find(x=>x.businessId===o?.businessId&&x.minute===o.minute),owner=plan?.owners.find(x=>x.proposedOre>0),prior=last.get(o?.businessId);
  if(!p||!plan?.active||!owner||o.synthetic!==true||o.id!==recoveryNegotiationId(o.businessId,o.minute)||ids.has(o.id)||!int(o.minute)||o.minute<p.effectiveMinute||o.minute>w.minute||o.minute%1440!==0||o.expiresMinute!==o.minute+p.validDays*1440||o.actorId!==owner.actorId||o.amountOre!==Math.min(owner.proposedOre,p.maximumOfferOre)||!o.amountOre||prior&&(prior.minute>=o.minute||(prior.settlement?.minute??0)>o.minute||(prior.rejection?.minute??0)>o.minute||['offered','countered'].includes(recoveryNegotiationStatus(prior,o.minute))))throw Error('Invalid recovery negotiation offer');
  ids.add(o.id);last.set(o.businessId,o);
  const c=o.counter,t=o.settlement,j=o.rejection;
  const validMinute=m=>int(m)&&m>=o.minute&&m<o.expiresMinute&&m<=w.minute;
  if(c&&(!validMinute(c.minute)||c.actorId!==o.actorId||c.ownerAccepted!==true||!int(c.amountOre)||!c.amountOre||c.amountOre>=o.amountOre))throw Error('Invalid owner counteroffer');
  if(t&&j)throw Error('Conflicting recovery negotiation outcomes');
  if(j&&(!validMinute(j.minute)||!['owner-declined','business-declined'].includes(j.reason)||(j.reason==='owner-declined'&&(c||j.actorId!==o.actorId))||(j.reason==='business-declined'&&(!c||j.minute<=c.minute||j.minute%1440!==0))))throw Error('Invalid recovery negotiation rejection');
  const records=(w.businessCapital??[]).filter(x=>x.businessId===o.businessId&&x.roundId===o.id);
  if(t){
   const amount=c?.amountOre??o.amountOre;
   if(!validMinute(t.minute)||t.amountOre!==amount||t.actorId!==o.actorId||t.ownerAccepted!==true||t.businessAccepted!==true||(c&&(t.minute<=c.minute||t.minute%1440!==0))||records.length!==1||records[0].actorId!==o.actorId||records[0].amountOre!==amount||records[0].minute!==t.minute)throw Error('Unreconciled negotiated capital agreement');
  }else if(records.length)throw Error('Capital settled without negotiated agreement');
 }
}
export function enableRecoveryNegotiations(s,{synthetic,accepted,businessId,maximumOfferOre,validDays=2}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit recovery negotiation authority required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.recoveryNegotiationPolicies??=[]).push({synthetic:true,accepted:true,businessId,maximumOfferOre,validDays,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateRecoveryNegotiations(next,next.businessContracts??[]);return next;
}
function recoveryAgreementPossible(s,o,amountOre){
 const w=s.calendar,p=recoveryPolicyAt(w,o.businessId);
 if(!p||businessWindDownAt(w,o.businessId)||!equityAt(w,o.businessId,w.minute).has(o.actorId)||recoveryOwnerCapacity(s,o.actorId)<amountOre)return false;
 if((w.businessShareTrades??[]).some(x=>x.businessId===o.businessId&&x.minute===w.minute)||(w.businessDividends??[]).some(x=>x.businessId===o.businessId&&x.minute===w.minute))return false;
 const r=recoveryPlan(s,p);
 return r.active&&r.neededOre>=amountOre;
}
function settleRecoveryAgreement(s,o,amountOre){
 if(!recoveryAgreementPossible(s,o,amountOre))throw Error('Recovery agreement no longer affordable or needed');
 const next=settleBusinessCapital(s,{synthetic:true,businessId:o.businessId,roundId:o.id,contributions:[{synthetic:true,accepted:true,actorId:o.actorId,amountOre}]});
 next.calendar.recoveryNegotiations.find(x=>x.id===o.id).settlement={minute:next.calendar.minute,actorId:o.actorId,amountOre,ownerAccepted:true,businessAccepted:true};
 validateRecoveryNegotiations(next,next.businessContracts??[]);return next;
}
export function respondRecoveryNegotiation(s,{synthetic,offerId,actorId,response,amountOre}={}){
 validate(s);if(synthetic!==true||!['accept','decline','counter'].includes(response))throw Error('Invalid owner negotiation response');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,o=(w.recoveryNegotiations??[]).find(x=>x.id===offerId);
 if(!o||o.actorId!==actorId||recoveryNegotiationStatus(o,w.minute)!=='offered')throw Error('Unavailable owner negotiation offer');
 if(response==='accept')return settleRecoveryAgreement(next,o,o.amountOre);
 if(response==='decline')o.rejection={minute:w.minute,actorId,reason:'owner-declined'};
 else{
  if(!int(amountOre)||!amountOre||amountOre>=o.amountOre||recoveryOwnerCapacity(next,actorId)<amountOre)throw Error('Invalid funded owner counteroffer');
  o.counter={minute:w.minute,actorId,amountOre,ownerAccepted:true};
 }
 validateRecoveryNegotiations(next,next.businessContracts??[]);return next;
}
function planRecoveryNegotiations(s){
 if(s.calendar.minute%1440!==0)return;
 for(const p of s.calendar.recoveryNegotiationPolicies??[]){
  const w=s.calendar,now=w.minute;
  if(p.effectiveMinute>now||businessWindDownAt(w,p.businessId))continue;
  const offers=(w.recoveryNegotiations??[]).filter(x=>x.businessId===p.businessId),open=offers.find(x=>['offered','countered'].includes(recoveryNegotiationStatus(x,now)));
  if(open){
   if(open.counter&&open.counter.minute<now){
    if(recoveryAgreementPossible(s,open,open.counter.amountOre)){
     const next=settleRecoveryAgreement(s,open,open.counter.amountOre);s.calendar=next.calendar;s.economy=next.economy;
    }
    else open.rejection={minute:now,reason:'business-declined'};
   }
   continue;
  }
  if(offers.some(x=>x.minute===now))continue;
  const plan=(w.businessRecoveryPlans??[]).find(x=>x.businessId===p.businessId&&x.minute===now),owner=plan?.owners.find(x=>x.proposedOre>0);
  if(!plan?.active||!owner)continue;
  (w.recoveryNegotiations??=[]).push({synthetic:true,id:recoveryNegotiationId(p.businessId,now),businessId:p.businessId,actorId:owner.actorId,minute:now,expiresMinute:now+p.validDays*1440,amountOre:Math.min(owner.proposedOre,p.maximumOfferOre)});
 }
 validateRecoveryNegotiations(s,s.businessContracts??[]);
}
export function businessRecoveryNegotiationReview(s,businessId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,p=(w.recoveryNegotiationPolicies??[]).find(x=>x.businessId===businessId);
 if(!p)return null;
 return {synthetic:true,authority:'read-only',businessId,minute:w.minute,policy:{...p},active:w.minute>=p.effectiveMinute,offers:(w.recoveryNegotiations??[]).filter(x=>x.businessId===businessId).map(x=>({...structuredClone(x),status:recoveryNegotiationStatus(x,w.minute)})),scope:'One open equity negotiation per business; explicit owner response, lower funded counteroffer, expiry and daily business reconsideration. Existing capital journal settles only agreed amounts. No automatic owner consent, bank or supplier contract, promised return or new money.'};
}


// 9D-51F16: bilateral, time-limited wholesale prices. Existing production
// commitments retain the price at booking; retail prices are independent.
function negotiatedWholesalePrice(w,buyerId,productId,minute,defaultOre){
 const o=(w.supplierNegotiations??[]).find(x=>x.buyerId===buyerId&&x.productId===productId&&x.agreement&&x.agreement.effectiveMinute<=minute&&minute<x.agreement.endMinute);
 return o?.agreement.priceOre??defaultOre;
}
const supplierOfferId=(buyerId,productId,minute)=>JSON.stringify(['9d51f16-supply',buyerId,productId,minute]);
function supplierOfferStatus(o,minute){
 return o.agreement?(minute>=o.agreement.endMinute?'ended':'agreed'):o.rejection?'rejected':minute>=o.expiresMinute?'expired':o.counter?'countered':'offered';
}
function supplierDependency(w,buyerId,productId){
 return Object.values(w.catalog).some(e=>e.businessEmployment?.businessId===buyerId&&e.businessEmployment?.production?.input?.eventId===productId)||(w.strategicSourcingPolicies??[]).some(p=>p.buyerId===buyerId&&p.productIds.includes(productId));
}
function validateSupplierNegotiations(s,contracts){
 const w=s.calendar,policies=w.supplierNegotiationPolicies??[],offers=w.supplierNegotiations??[],keys=new Set(),ids=new Set(),last=new Map();
 if(!Array.isArray(policies)||!Array.isArray(offers)||(policies.length||offers.length)&&w.archive)throw Error('Restore supplier negotiation history');
 for(const p of policies){
  const e=w.catalog[p?.productId],supplierId=e?.businessProduct?.businessId,key=JSON.stringify([p?.buyerId,p?.productId]);
  if(p?.synthetic!==true||p.accepted!==true||!supplierId||supplierId===p.buyerId||!supplierDependency(w,p.buyerId,p.productId)||!contracts.some(h=>h.businessId===p.buyerId&&h.operations)||!contracts.some(h=>h.businessId===supplierId&&h.operations)||keys.has(key)||!int(p.publishedMinute)||p.publishedMinute>w.minute||p.effectiveMinute!==Math.floor(p.publishedMinute/1440)*1440+1440||!int(p.offerPriceOre)||!p.offerPriceOre||!int(p.maximumPriceOre)||p.maximumPriceOre<p.offerPriceOre||p.maximumPriceOre>=e.priceOre||!int(p.validDays)||p.validDays<2||p.validDays>7||!int(p.termDays)||p.termDays<1||p.termDays>90)throw Error('Invalid supplier negotiation policy');
  keys.add(key);
 }
 for(const o of offers){
  const p=policies.find(x=>x.buyerId===o?.buyerId&&x.productId===o?.productId),e=w.catalog[o?.productId],key=JSON.stringify([o?.buyerId,o?.productId]),prior=last.get(key);
  if(!p||!e||o.synthetic!==true||o.supplierId!==e.businessProduct.businessId||o.id!==supplierOfferId(o.buyerId,o.productId,o.minute)||ids.has(o.id)||!int(o.minute)||o.minute<p.effectiveMinute||o.minute>w.minute||o.minute%1440!==0||o.priceOre!==p.offerPriceOre||o.expiresMinute!==o.minute+p.validDays*1440||o.termDays!==p.termDays||prior&&(prior.minute>=o.minute||['offered','countered','agreed'].includes(supplierOfferStatus(prior,o.minute))||(prior.rejection?.minute??0)>o.minute))throw Error('Invalid supplier offer');
  ids.add(o.id);last.set(key,o);
  const c=o.counter,a=o.agreement,j=o.rejection,valid=m=>int(m)&&m>=o.minute&&m<o.expiresMinute&&m<=w.minute;
  if(c&&(!valid(c.minute)||c.supplierAccepted!==true||!int(c.priceOre)||c.priceOre<=o.priceOre||c.priceOre>e.priceOre))throw Error('Invalid supplier counteroffer');
  if(a&&j)throw Error('Conflicting supplier outcomes');
  if(j&&(!valid(j.minute)||!['supplier-declined','buyer-declined'].includes(j.reason)||(j.reason==='supplier-declined'&&c)||(j.reason==='buyer-declined'&&(!c||j.minute<=c.minute||j.minute%1440!==0))))throw Error('Invalid supplier rejection');
  if(a&&(!valid(a.minute)||a.supplierAccepted!==true||a.buyerAccepted!==true||a.priceOre!==(c?.priceOre??o.priceOre)||a.priceOre>p.maximumPriceOre||a.effectiveMinute!==a.minute+1||a.endMinute!==a.effectiveMinute+p.termDays*1440||c&&(a.minute<=c.minute||a.minute%1440!==0)))throw Error('Invalid wholesale agreement');
 }
}
export function enableSupplierNegotiations(s,{synthetic,accepted,buyerId,productId,offerPriceOre,maximumPriceOre,validDays=2,termDays=7}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit supplier negotiation authority required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,buyerId))throw Error('Buyer winding down');
 (w.supplierNegotiationPolicies??=[]).push({synthetic:true,accepted:true,buyerId,productId,offerPriceOre,maximumPriceOre,validDays,termDays,publishedMinute:w.minute,effectiveMinute:Math.floor(w.minute/1440)*1440+1440});
 validateSupplierNegotiations(next,next.businessContracts??[]);return next;
}
function supplierAgreementPossible(s,o,priceOre){
 const w=s.calendar,p=(w.supplierNegotiationPolicies??[]).find(x=>x.buyerId===o.buyerId&&x.productId===o.productId);
 if(!p||priceOre>p.maximumPriceOre||businessWindDownAt(w,o.buyerId)||businessWindDownAt(w,o.supplierId)||supplyDisruptionAt(w,o.buyerId)||supplyDisruptionAt(w,o.supplierId))return false;
 const h=s.businessContracts.find(x=>x.businessId===o.buyerId),cash=businessState(w,h,s.businessStartedMinute);
 return h.employmentEvents.some(j=>{const e=w.catalog[j.eventId],input=e?.businessEmployment?.production?.input;return !!input&&(input.eventId===o.productId||(w.strategicSourcingPolicies??[]).some(p=>p.workEventId===e.id&&p.buyerId===o.buyerId&&p.effectiveMinute<=w.minute&&p.productIds.includes(o.productId)))&&cash.availableOre>=Math.floor(j.wageOrePerHour*e.durationMinutes/60)+input.packs*priceOre;});
}
function acceptSupplierAgreement(s,o,priceOre){
 if(!supplierAgreementPossible(s,o,priceOre))throw Error('Wholesale agreement exceeds buyer authority or capacity');
 o.agreement={minute:s.calendar.minute,priceOre,supplierAccepted:true,buyerAccepted:true,effectiveMinute:s.calendar.minute+1,endMinute:s.calendar.minute+1+o.termDays*1440};
}
export function respondSupplierNegotiation(s,{synthetic,offerId,supplierId,response,priceOre}={}){
 validate(s);if(synthetic!==true||!['accept','decline','counter'].includes(response))throw Error('Invalid supplier response');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,o=(w.supplierNegotiations??[]).find(x=>x.id===offerId);
 if(!o||o.supplierId!==supplierId||supplierOfferStatus(o,w.minute)!=='offered')throw Error('Unavailable supplier offer');
 if(response==='accept')acceptSupplierAgreement(next,o,o.priceOre);
 else if(response==='decline')o.rejection={minute:w.minute,reason:'supplier-declined'};
 else{
  if(!int(priceOre)||priceOre<=o.priceOre||priceOre>w.catalog[o.productId].priceOre)throw Error('Invalid supplier counter price');
  o.counter={minute:w.minute,priceOre,supplierAccepted:true};
 }
 validateSupplierNegotiations(next,next.businessContracts??[]);return next;
}
function planSupplierNegotiations(s){
 const w=s.calendar,now=w.minute;if(now%1440!==0)return;
 for(const p of w.supplierNegotiationPolicies??[]){
  const supplierId=w.catalog[p.productId].businessProduct.businessId;
  if(p.effectiveMinute>now||businessWindDownAt(w,p.buyerId)||businessWindDownAt(w,supplierId))continue;
  const offers=(w.supplierNegotiations??[]).filter(x=>x.buyerId===p.buyerId&&x.productId===p.productId),open=offers.find(x=>['offered','countered','agreed'].includes(supplierOfferStatus(x,now)));
  if(open){
   if(open.counter&&!open.agreement&&open.counter.minute<now){
    if(supplierAgreementPossible(s,open,open.counter.priceOre))acceptSupplierAgreement(s,open,open.counter.priceOre);
    else open.rejection={minute:now,reason:'buyer-declined'};
   }
   continue;
  }
  if(offers.some(x=>x.minute===now))continue;
  const o={synthetic:true,id:supplierOfferId(p.buyerId,p.productId,now),buyerId:p.buyerId,supplierId,productId:p.productId,minute:now,expiresMinute:now+p.validDays*1440,termDays:p.termDays,priceOre:p.offerPriceOre};
  if(supplierAgreementPossible(s,o,o.priceOre))(w.supplierNegotiations??=[]).push(o);
 }
 validateSupplierNegotiations(s,s.businessContracts??[]);
}
export function businessSupplierNegotiationReview(s,buyerId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 return {synthetic:true,authority:'read-only',buyerId,minute:w.minute,policies:(w.supplierNegotiationPolicies??[]).filter(x=>x.buyerId===buyerId).map(x=>({...x})),offers:(w.supplierNegotiations??[]).filter(x=>x.buyerId===buyerId).map(x=>({...structuredClone(x),status:supplierOfferStatus(x,w.minute),currentPriceOre:negotiatedWholesalePrice(w,x.buyerId,x.productId,w.minute,w.catalog[x.productId].priceOre)})),scope:'Bilateral price per existing input pack, fixed validity, one open offer/agreement per buyer/product. Supplier consent and buyer ceiling required; no volume guarantee, advance payment, new freight route or retail repricing. Existing stock and cash admission apply to each work booking.'};
}


// 9D-51F17: approved interchangeable packs at the same delivery venue.
// A choice is recorded only after successful work reservation. No freight
// fee or delivery probability is invented; remote sources are excluded.
function validateStrategicSourcing(s,contracts){
 const w=s.calendar,policies=w.strategicSourcingPolicies??[],rows=w.strategicSourceSelections??[],seen=new Set(),refs=new Set(),graph=new Map();
 if(!Array.isArray(policies)||!Array.isArray(rows)||(policies.length||rows.length)&&w.archive)throw Error('Restore strategic sourcing history');
 for(const e of Object.values(w.catalog)){
  const q=e.businessEmployment?.production;if(!q?.input)continue;
  const deps=graph.get(q.eventId)??new Set();deps.add(q.input.eventId);graph.set(q.eventId,deps);
 }
 for(const p of policies){
  const e=w.catalog[p?.workEventId],q=e?.businessEmployment,input=q?.production?.input,base=w.catalog[input?.eventId];
  if(p?.synthetic!==true||p.accepted!==true||!input||!base?.businessProduct||q.businessId!==p.buyerId||seen.has(p.workEventId)||!contracts.some(h=>h.businessId===p.buyerId&&h.operations)||!int(p.publishedMinute)||p.publishedMinute>w.minute||p.effectiveMinute!==p.publishedMinute+1||!Array.isArray(p.productIds)||p.productIds.length<2||p.productIds.length>10||new Set(p.productIds).size!==p.productIds.length||!p.productIds.includes(base.id)||!int(p.maximumPackPriceOre)||!p.maximumPackPriceOre||p.maximumPackPriceOre>1000000000)throw Error('Invalid strategic sourcing policy');
  seen.add(p.workEventId);
  const deps=graph.get(q.production.eventId)??new Set();
  for(const id of p.productIds){
   const a=w.catalog[id],supplier=a?.businessProduct?.businessId;
   if(!a?.businessProduct||!supplier||supplier===p.buyerId||a.placeId!==base.placeId||a.businessProduct.units!==base.businessProduct.units||!contracts.some(h=>h.businessId===supplier&&h.operations&&h.products?.some(x=>x.eventId===id))||!int(input.packs*a.priceOre))throw Error('Incompatible strategic source');
   deps.add(id);
  }
  graph.set(q.production.eventId,deps);
 }
 const visiting=new Set(),visited=new Set();
 function visit(id){
  if(visiting.has(id))throw Error('Cyclic strategic sourcing');
  if(visited.has(id))return;
  visiting.add(id);for(const x of graph.get(id)??[])visit(x);visiting.delete(id);visited.add(id);
 }
 for(const id of graph.keys())visit(id);
 const bookings=new Map(w.bookings.map(b=>[b.id,b]));
 for(const r of rows){
  const p=policies.find(x=>x.workEventId===r?.workEventId),b=bookings.get(r?.bookingId),l=w.legs.find(x=>x.bookingId===r?.bookingId&&x.type==='event'),e=w.catalog[r?.workEventId],a=w.catalog[r?.productId];
  if(!p||!b||!l||r.synthetic!==true||refs.has(r.bookingId)||b.eventId!==p.workEventId||!p.productIds.includes(r.productId)||r.buyerId!==p.buyerId||r.supplierId!==a.businessProduct.businessId||r.minute!==materialWorkRef(l)||r.minute<p.effectiveMinute||r.minute>w.minute||r.costOre!==e.businessEmployment.production.input.packs*negotiatedWholesalePrice(w,p.buyerId,r.productId,r.minute,a.priceOre)||r.costOre>e.businessEmployment.production.input.packs*p.maximumPackPriceOre)throw Error('Invalid strategic sourcing selection');
  refs.add(r.bookingId);
 }
 for(const l of w.legs){
  if(l.type!=='event'||l.status==='cancelled')continue;
  const p=policies.find(x=>x.workEventId===bookings.get(l.bookingId)?.eventId);
  if(p&&materialWorkRef(l)>=p.effectiveMinute&&!refs.has(l.bookingId))throw Error('Missing strategic sourcing selection');
 }
}
export function enableStrategicSourcing(s,{synthetic,accepted,buyerId,workEventId,productIds,maximumPackPriceOre}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit sourcing authority required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,buyerId))throw Error('Buyer winding down');
 (w.strategicSourcingPolicies??=[]).push({synthetic:true,accepted:true,buyerId,workEventId,productIds:structuredClone(productIds),maximumPackPriceOre,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateStrategicSourcing(next,next.businessContracts??[]);return next;
}
function strategicSourcingCandidates(s,p,wage){
 const w=s.calendar,e=w.catalog[p.workEventId],input=e.businessEmployment.production.input,h=s.businessContracts.find(x=>x.businessId===p.buyerId),cash=businessState(w,h,s.businessStartedMinute);
 const rows=p.productIds.map(productId=>{
  const a=w.catalog[productId],supplierId=a.businessProduct.businessId,supplier=s.businessContracts.find(x=>x.businessId===supplierId),product=supplier.products.find(x=>x.eventId===productId),stock=productState(w,supplier,product),priceOre=negotiatedWholesalePrice(w,p.buyerId,productId,w.minute,a.priceOre),costOre=input.packs*priceOre,units=input.packs*a.businessProduct.units;
  const reason=businessWindDownAt(w,p.buyerId)||businessWindDownAt(w,supplierId)?'winding-down':supplyDisruptionAt(w,p.buyerId)||supplyDisruptionAt(w,supplierId)?'supply-disruption':priceOre>p.maximumPackPriceOre?'price-ceiling':stock.available<units?'insufficient-stock':cash.availableOre<wage+costOre?'insufficient-cash':'eligible';
  return {productId,supplierId,priceOre,costOre,units,availableUnits:stock.available,eligible:reason==='eligible',reason};
 }).sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.costOre-b.costOre||b.availableUnits-a.availableUnits||cmp(a.productId,b.productId));
 return rankSupplierDiversification(w,p,rankSupplierTrust(w,p,rows));
}
function recordStrategicSource(s,bookingId,e,funding){
 if(!funding?.strategicSource)return;
 const p=(s.calendar.strategicSourcingPolicies??[]).find(x=>x.workEventId===e.id),a=s.calendar.catalog[funding.strategicSource.productId];
 (s.calendar.strategicSourceSelections??=[]).push({synthetic:true,bookingId,workEventId:e.id,buyerId:p.buyerId,productId:a.id,supplierId:a.businessProduct.businessId,minute:s.calendar.minute,costOre:funding.strategicSource.costOre});
}
export function businessStrategicSourcingReview(s,buyerId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 return {synthetic:true,authority:'read-only',buyerId,minute:w.minute,policies:(w.strategicSourcingPolicies??[]).filter(x=>x.buyerId===buyerId).map(p=>{const e=w.catalog[p.workEventId],active=w.minute>=p.effectiveMinute;return {...structuredClone(p),active,candidates:active?strategicSourcingCandidates(next,p,Math.floor(e.businessEmployment.wageOrePerHour*e.durationMinutes/60)):[]};}),selections:(w.strategicSourceSelections??[]).filter(x=>x.buyerId===buyerId).map(x=>({...x})),scope:'Explicit interchangeable same-venue packs; lowest eligible price, then available stock, stable product ID. Actual wage and cash checked per work admission, selection persisted only on successful reservation. No remote freight, quality inference, delivery probability or new stock.'};
}


// 9D-51F18: observed stock coverage at actual sourcing attempts, not
// estimated delivery probability. One common observation per work event
// and decision minute prevents repeated concurrent requests skewing history.
function supplierTrustAt(w,workEventId,minute=w.minute){
 return (w.supplierTrustPolicies??[]).find(x=>x.workEventId===workEventId&&x.effectiveMinute<=minute);
}
function validateSupplierTrust(s){
 const w=s.calendar,policies=w.supplierTrustPolicies??[],rows=w.supplierAvailabilityObservations??[],seen=new Set(),refs=new Set();
 if(!Array.isArray(policies)||!Array.isArray(rows)||(policies.length||rows.length)&&w.archive)throw Error('Restore supplier trust history');
 for(const p of policies){
  const source=(w.strategicSourcingPolicies??[]).find(x=>x.workEventId===p?.workEventId&&x.buyerId===p?.buyerId);
  if(p?.synthetic!==true||p.accepted!==true||!source||seen.has(p.workEventId)||!int(p.publishedMinute)||p.publishedMinute<source.publishedMinute||p.publishedMinute>w.minute||p.effectiveMinute!==p.publishedMinute+1||!int(p.minimumSamples)||p.minimumSamples<2||p.minimumSamples>100||!int(p.lookbackDays)||p.lookbackDays<1||p.lookbackDays>90||!int(p.maximumPremiumOre)||p.maximumPremiumOre>1000000000)throw Error('Invalid supplier trust policy');
  seen.add(p.workEventId);
 }
 let lastMinute=-1;
 for(const r of rows){
  const p=policies.find(x=>x.workEventId===r?.workEventId&&x.buyerId===r?.buyerId),source=(w.strategicSourcingPolicies??[]).find(x=>x.workEventId===r?.workEventId),key=JSON.stringify([r?.workEventId,r?.minute]),input=w.catalog[r?.workEventId]?.businessEmployment?.production?.input;
  if(!p||!source||!input||r.synthetic!==true||!int(r.minute)||r.minute<p.effectiveMinute||r.minute>w.minute||r.minute<lastMinute||refs.has(key)||!Array.isArray(r.samples)||JSON.stringify(r.samples.map(x=>x.productId))!==JSON.stringify([...source.productIds].sort(cmp)))throw Error('Invalid supplier observation');
  refs.add(key);lastMinute=r.minute;
  for(const x of r.samples){
   const a=w.catalog[x.productId],units=input.packs*a.businessProduct.units,price=negotiatedWholesalePrice(w,p.buyerId,a.id,r.minute,a.priceOre);
   if(x.supplierId!==a.businessProduct.businessId||x.requiredUnits!==units||!int(x.availableUnits)||x.priceOre!==price||typeof x.operating!=='boolean'||x.operating!==(!(w.businessWindDowns??[]).some(y=>y.businessId===x.supplierId&&y.minute<=r.minute)&&!supplyDisruptionAt(w,x.supplierId,r.minute))||x.stockReady!==(x.operating&&x.availableUnits>=units))throw Error('Invalid supplier availability evidence');
  }
 }
}
export function enableSupplierTrust(s,{synthetic,accepted,buyerId,workEventId,minimumSamples=3,lookbackDays=30,maximumPremiumOre=0}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit supplier trust authority required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,buyerId))throw Error('Buyer winding down');
 (w.supplierTrustPolicies??=[]).push({synthetic:true,accepted:true,buyerId,workEventId,minimumSamples,lookbackDays,maximumPremiumOre,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateSupplierTrust(next);return next;
}
function observeSupplierAvailability(s,source,rows){
 const w=s.calendar,p=supplierTrustAt(w,source.workEventId);
 if(!p||(w.supplierAvailabilityObservations??[]).some(x=>x.workEventId===p.workEventId&&x.minute===w.minute))return;
 const samples=rows.map(x=>({productId:x.productId,supplierId:x.supplierId,requiredUnits:x.units,availableUnits:x.availableUnits,priceOre:x.priceOre,operating:!businessWindDownAt(w,x.supplierId)&&!supplyDisruptionAt(w,x.supplierId),stockReady:!businessWindDownAt(w,x.supplierId)&&!supplyDisruptionAt(w,x.supplierId)&&x.availableUnits>=x.units})).sort((a,b)=>cmp(a.productId,b.productId));
 (w.supplierAvailabilityObservations??=[]).push({synthetic:true,buyerId:p.buyerId,workEventId:p.workEventId,minute:w.minute,samples});
}
function supplierTrustSamples(w,p,productId){
 return (w.supplierAvailabilityObservations??[]).filter(x=>x.workEventId===p.workEventId&&x.minute<w.minute&&x.minute>=w.minute-p.lookbackDays*1440).flatMap(x=>x.samples.filter(y=>y.productId===productId));
}
function rankSupplierTrust(w,source,rows){
 const p=supplierTrustAt(w,source.workEventId);
 if(!p)return rows;
 const cheapest=rows.find(x=>x.eligible)?.costOre;
 const ranked=rows.map(x=>{
  const samples=supplierTrustSamples(w,p,x.productId),ready=samples.filter(y=>y.stockReady).length;
  return {...x,trust:{sampleCount:samples.length,stockReadyCount:ready,availabilityBps:samples.length?Math.floor(ready*10000/samples.length):null,withinPremium:x.eligible&&x.costOre-cheapest<=p.maximumPremiumOre}};
 });
 const comparable=ranked.filter(x=>x.trust.withinPremium),mature=comparable.length>1&&comparable.every(x=>x.trust.sampleCount>=p.minimumSamples);
 if(!mature)return ranked;
 return ranked.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||Number(b.trust.withinPremium)-Number(a.trust.withinPremium)||(a.trust.withinPremium&&b.trust.withinPremium?b.trust.availabilityBps-a.trust.availabilityBps:0)||a.costOre-b.costOre||b.availableUnits-a.availableUnits||cmp(a.productId,b.productId));
}
export function businessSupplierTrustReview(s,buyerId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,supply=businessSupplyReview(next);
 if(!supply.ok)throw Error('Unreconciled supplier history');
 const policies=(w.supplierTrustPolicies??[]).filter(x=>x.buyerId===buyerId);
 const rows=policies.flatMap(p=>{
  const source=w.strategicSourcingPolicies.find(x=>x.workEventId===p.workEventId);
  return source.productIds.map(productId=>{
   const a=w.catalog[productId],samples=supplierTrustSamples(w,p,productId),ready=samples.filter(x=>x.stockReady).length;
   const completed=supply.completed.filter(x=>x.buyerId===buyerId&&x.productId===productId),pending=supply.pending.filter(x=>x.buyerId===buyerId&&x.productId===productId),prices=completed.map(x=>x.costOre/x.units);
   const agreements=(w.supplierNegotiations??[]).filter(x=>x.buyerId===buyerId&&x.productId===productId);
   return {workEventId:p.workEventId,productId,supplierId:a.businessProduct.businessId,sampleCount:samples.length,stockReadyCount:ready,availabilityBps:samples.length?Math.floor(ready*10000/samples.length):null,completedDeliveries:completed.length,pendingDeliveries:pending.length,completedUnits:completed.reduce((n,x)=>n+x.units,0),paidOre:completed.reduce((n,x)=>n+x.costOre,0),minimumPaidOrePerUnit:prices.length?Math.min(...prices):null,maximumPaidOrePerUnit:prices.length?Math.max(...prices):null,agreements:agreements.filter(x=>x.agreement).length,rejectedOffers:agreements.filter(x=>x.rejection).length,expiredOffers:agreements.filter(x=>supplierOfferStatus(x,w.minute)==='expired').length};
  });
 });
 return {synthetic:true,authority:'read-only',buyerId,minute:w.minute,policies:structuredClone(policies),rows,observations:structuredClone((w.supplierAvailabilityObservations??[]).filter(x=>x.buyerId===buyerId)),scope:'Common stock observations on actual sourcing attempts, strictly prior minutes inside the lookback window. Completed and pending transfers and paid prices from existing journals. Mature observed availability may outrank price within explicit premium per work block; no delivery probabilities, defaults, quality ratings or invented penalties. Historical stock observations are consistency checked, not independently replayed.'};
}


// 9D-51F19: diversify actual work reservations across distinct businesses.
// The concentration target is soft: no eligible production is blocked solely
// to improve a percentage. No purchase, exclusivity or delivery guarantee.
function supplierDiversificationAt(w,workEventId){
 return (w.supplierDiversificationPolicies??[]).find(x=>x.workEventId===workEventId&&x.effectiveMinute<=w.minute);
}
function validateSupplierDiversification(s){
 const w=s.calendar,policies=w.supplierDiversificationPolicies??[],seen=new Set();
 if(!Array.isArray(policies)||policies.length&&w.archive)throw Error('Restore supplier diversification history');
 for(const p of policies){
  const source=(w.strategicSourcingPolicies??[]).find(x=>x.workEventId===p?.workEventId&&x.buyerId===p?.buyerId);
  if(p?.synthetic!==true||p.accepted!==true||!source||seen.has(p.workEventId)||new Set(source.productIds.map(id=>w.catalog[id].businessProduct.businessId)).size<2||!int(p.publishedMinute)||p.publishedMinute<source.publishedMinute||p.publishedMinute>w.minute||p.effectiveMinute!==p.publishedMinute+1||!int(p.lookbackDays)||p.lookbackDays<1||p.lookbackDays>90||!int(p.minimumSelections)||p.minimumSelections<1||p.minimumSelections>100||!int(p.maximumShareBps)||p.maximumShareBps<1000||p.maximumShareBps>=10000||!int(p.maximumPremiumOre)||p.maximumPremiumOre>1000000000)throw Error('Invalid supplier diversification policy');
  seen.add(p.workEventId);
 }
}
export function enableSupplierDiversification(s,{synthetic,accepted,buyerId,workEventId,lookbackDays=30,minimumSelections=2,maximumShareBps=7000,maximumPremiumOre=0}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit diversification authority required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,buyerId))throw Error('Buyer winding down');
 (w.supplierDiversificationPolicies??=[]).push({synthetic:true,accepted:true,buyerId,workEventId,lookbackDays,minimumSelections,maximumShareBps,maximumPremiumOre,publishedMinute:w.minute,effectiveMinute:w.minute+1});
 validateSupplierDiversification(next);return next;
}
function supplierExposure(w,p){
 const legs=new Map(w.legs.filter(l=>l.type==='event').map(l=>[l.bookingId,l])),counts=new Map(),startMinute=Math.max(0,w.minute-p.lookbackDays*1440);
 const rows=(w.strategicSourceSelections??[]).filter(x=>x.buyerId===p.buyerId&&x.workEventId===p.workEventId&&x.minute>=startMinute&&x.minute<=w.minute&&['pending','active','completed'].includes(legs.get(x.bookingId)?.status));
 for(const x of rows){
  const r=counts.get(x.supplierId)??{supplierId:x.supplierId,selections:0,completed:0,pending:0,committedOre:0};
  r.selections++;if(legs.get(x.bookingId).status==='completed')r.completed++;else r.pending++;
  r.committedOre+=x.costOre;if(!int(r.committedOre))throw Error('Unsafe supplier exposure');
  counts.set(x.supplierId,r);
 }
 const suppliers=[...counts.values()].sort((a,b)=>cmp(a.supplierId,b.supplierId)).map(x=>({...x,shareBps:Math.floor(x.selections*10000/rows.length)}));
 return {startMinute,totalSelections:rows.length,distinctSuppliers:suppliers.length,maximumShareBps:Math.max(0,...suppliers.map(x=>x.shareBps)),suppliers};
}
function rankSupplierDiversification(w,source,rows){
 const p=supplierDiversificationAt(w,source.workEventId);
 if(!p)return rows;
 const exposure=supplierExposure(w,p),eligible=rows.filter(x=>x.eligible),cheapest=eligible.length?Math.min(...eligible.map(x=>x.costOre)):null;
 const denominator=exposure.totalSelections+1,counts=new Map(exposure.suppliers.map(x=>[x.supplierId,x.selections]));
 const ranked=rows.map(x=>{
  const own=(counts.get(x.supplierId)??0)+1;
  const peak=Math.max(own,...exposure.suppliers.filter(y=>y.supplierId!==x.supplierId).map(y=>y.selections));
  return {...x,diversification:{priorSelections:exposure.totalSelections,projectedSupplierShareBps:Math.floor(own*10000/denominator),projectedMaximumShareBps:Math.floor(peak*10000/denominator),withinPremium:x.eligible&&cheapest!==null&&x.costOre-cheapest<=p.maximumPremiumOre}};
 });
 const preferred=ranked.find(x=>x.eligible);
 if(!preferred||exposure.totalSelections<p.minimumSelections||BigInt(preferred.diversification.projectedSupplierShareBps)<=BigInt(p.maximumShareBps))return ranked;
 const alternatives=ranked.filter(x=>x.diversification.withinPremium&&x.diversification.projectedMaximumShareBps<preferred.diversification.projectedMaximumShareBps).sort((a,b)=>a.diversification.projectedMaximumShareBps-b.diversification.projectedMaximumShareBps);
 if(!alternatives.length)return ranked;
 const choice=alternatives[0];
 return [choice,...ranked.filter(x=>x!==choice)];
}
export function businessSupplierNetworkReview(s,buyerId){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 const policies=(w.supplierDiversificationPolicies??[]).filter(x=>x.buyerId===buyerId);
 return {synthetic:true,authority:'read-only',buyerId,minute:w.minute,networks:policies.map(p=>{
  const source=w.strategicSourcingPolicies.find(x=>x.workEventId===p.workEventId),active=w.minute>=p.effectiveMinute,e=w.catalog[p.workEventId],exposure=supplierExposure(w,p);
  const candidates=active?strategicSourcingCandidates(next,source,Math.floor(e.businessEmployment.wageOrePerHour*e.durationMinutes/60)):[];
  return {policy:{...p},active,exposure,targetExceeded:exposure.totalSelections>0&&exposure.maximumShareBps>p.maximumShareBps,eligibleSupplierCount:new Set(candidates.filter(x=>x.eligible).map(x=>x.supplierId)).size,candidates};
 }),scope:'Rolling work-reservation counts per supplier business, including pending and completed noncancelled selections. Not total company procurement spend or guaranteed contracts. After minimum history, prefer a currently eligible alternative reducing projected maximum concentration within authorized premium; otherwise preserve ordinary price/trust ranking. No forced outage, stock, or funds.'};
}


// 9D-51F20: static dependency stress, separate stock cover from replenishment.
// Hypothetical supplier outages do not modify calendars, stocks or accounts.
export function businessSupplyCrisisReview(s,{unavailableBusinessIds=[]}={}){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);
 const w=next.calendar,contracts=next.businessContracts??[],businesses=new Map(contracts.filter(h=>h.operations).map(h=>[h.businessId,h]));
 if(!Array.isArray(unavailableBusinessIds)||new Set(unavailableBusinessIds).size!==unavailableBusinessIds.length||!unavailableBusinessIds.every(id=>businesses.has(id)))throw Error('Unknown or duplicate supply crisis business');
 if(w.archive)throw Error('Restore supply crisis history');
 const products=new Map();
 for(const h of businesses.values())for(const p of h.products??[]){
  const stock=productState(w,h,p);
  products.set(p.eventId,{id:p.eventId,businessId:h.businessId,availableUnits:stock.available,jobs:(h.employmentEvents??[]).filter(j=>j.production?.eventId===p.eventId)});
 }
 const closed=new Set([...businesses.keys()].filter(id=>businessWindDownAt(w,id)||supplyDisruptionAt(w,id)));
 const scenarioOutages=new Set([...closed,...unavailableBusinessIds]);
 const evaluate=outages=>{
  const cache=new Map(),visiting=new Set();
  function productReview(id){
   if(cache.has(id))return cache.get(id);
   const product=products.get(id);if(!product||visiting.has(id))throw Error('Invalid supply crisis dependency');
   visiting.add(id);
   const offline=outages.has(product.businessId),recipes=[];
   for(const j of product.jobs){
    const input=j.production.input,freight=j.production.freightInputs;
    if(offline){recipes.push({workEventId:j.eventId,status:'blocked',reason:'business-unavailable',immediateStockBlocks:0,sources:[],unknownFreight:false,rootBusinessIds:[product.businessId]});continue;}
    if(freight){recipes.push({workEventId:j.eventId,status:'unknown',reason:'freight-not-modeled',immediateStockBlocks:null,sources:[],unknownFreight:true,rootBusinessIds:[]});continue;}
    if(!input){recipes.push({workEventId:j.eventId,status:'possible',reason:'no-modeled-input',immediateStockBlocks:null,sources:[],unknownFreight:false,rootBusinessIds:[]});continue;}
    const policy=(w.strategicSourcingPolicies??[]).find(x=>x.workEventId===j.eventId&&x.effectiveMinute<=w.minute);
    const ids=policy?.productIds??[input.eventId],sources=ids.map(sourceId=>{
     const a=w.catalog[sourceId],source=products.get(sourceId),review=productReview(sourceId),priceOre=negotiatedWholesalePrice(w,product.businessId,sourceId,w.minute,a.priceOre),allowed=!policy||priceOre<=policy.maximumPackPriceOre;
     const usable=allowed&&!outages.has(source.businessId),requiredUnits=input.packs*a.businessProduct.units;
     return {productId:sourceId,supplierId:source.businessId,priceOre,allowed,operating:!outages.has(source.businessId),availableUnits:source.availableUnits,requiredUnits,stockBlocks:usable?Math.floor(source.availableUnits/requiredUnits):0,replenishment:usable?review.status:'blocked',rootBusinessIds:allowed?review.rootBusinessIds:[]};
    }).sort((a,b)=>cmp(a.productId,b.productId));
    const possible=sources.some(x=>x.replenishment==='possible'),unknown=sources.some(x=>x.replenishment==='unknown'),status=possible?'possible':unknown?'unknown':'blocked';
    const immediateStockBlocks=sources.reduce((n,x)=>n+x.stockBlocks,0);
    if(!int(immediateStockBlocks))throw Error('Unsafe supply crisis stock');
    const roots=status==='blocked'?[...new Set(sources.flatMap(x=>x.rootBusinessIds))].sort(cmp):[];
    recipes.push({workEventId:j.eventId,status,reason:possible?'replenishment-path':unknown?'unresolved-upstream':'no-replenishment-path',immediateStockBlocks,sources,unknownFreight:false,rootBusinessIds:roots});
   }
   const status=offline?'blocked':recipes.some(x=>x.status==='possible')?'possible':recipes.some(x=>x.status==='unknown')?'unknown':'blocked';
   const rootBusinessIds=offline?[product.businessId]:status==='blocked'?[...new Set(recipes.flatMap(x=>x.rootBusinessIds))].sort(cmp):[];
   const r={productId:id,businessId:product.businessId,status,availableUnits:offline?0:product.availableUnits,rootBusinessIds,recipes};
   cache.set(id,r);visiting.delete(id);return r;
  }
  for(const id of products.keys())productReview(id);
  return cache;
 };
 const baseline=evaluate(closed),stress=evaluate(scenarioOutages);
 const rows=[...products.keys()].sort(cmp).map(id=>{
  const a=baseline.get(id),b=stress.get(id);
  const newlyBlocked=a.status==='possible'&&b.status==='blocked';
  const directOutage=unavailableBusinessIds.includes(b.businessId)&&!closed.has(b.businessId);
  const stockBuffered=b.status==='blocked'&&!scenarioOutages.has(b.businessId)&&(b.availableUnits>0||b.recipes.some(x=>(x.immediateStockBlocks??0)>0));
  return {productId:id,businessId:b.businessId,baselineStatus:a.status,scenarioStatus:b.status,baselineStockUnits:a.availableUnits,scenarioStockUnits:b.availableUnits,newlyBlocked,directOutage,stockBuffered,rootBusinessIds:b.rootBusinessIds,recipes:b.recipes};
 });
 const downstream=rows.filter(x=>x.newlyBlocked&&!x.directOutage);
 const actualBlocked=rows.filter(x=>x.baselineStatus==='blocked');
 return {synthetic:true,authority:'read-only',minute:w.minute,unavailableBusinessIds:[...unavailableBusinessIds].sort(cmp),alreadyUnavailableBusinessIds:[...closed].sort(cmp),products:rows,newlyBlockedProducts:rows.filter(x=>x.newlyBlocked).map(x=>x.productId),downstreamAffectedBusinessIds:[...new Set(downstream.map(x=>x.businessId))].sort(cmp),stockBufferedProducts:rows.filter(x=>x.stockBuffered).map(x=>x.productId),actualBlockedProducts:actualBlocked.map(x=>x.productId),unknownProducts:rows.filter(x=>x.scenarioStatus==='unknown').map(x=>x.productId),scope:'Static stress on authored local input dependencies. A product can be replenished structurally if any permitted recipe has a possible upstream path; existing stock may buffer blocked replenishment. Stock blocks are independent recipe estimates, not additive across recipes or buyers. No forecast of timing, demand, staffing, cash, freight, prices or actual production loss. Existing commitments are not cancelled and hypothetical outages never alter state.'};
}


// 9D-51F21: explicitly scheduled synthetic interruptions, half-open intervals.
// New work and authored product reservations are suspended; previously
// admitted calendar commitments settle normally at their original terms.
function supplyDisruptionAt(w,businessId,minute=w.minute){
 return (w.supplyDisruptions??[]).find(x=>x.businessId===businessId&&x.startMinute<=minute&&minute<x.endMinute)??null;
}
function validateSupplyDisruptions(s,contracts){
 const w=s.calendar,rows=w.supplyDisruptions??[],ids=new Set(),byBusiness=new Map();
 if(!Array.isArray(rows)||rows.length&&w.archive)throw Error('Restore supply disruption history');
 for(const x of rows){
  if(x?.synthetic!==true||x.accepted!==true||typeof x.id!=='string'||!x.id.trim()||ids.has(x.id)||!contracts.some(h=>h.businessId===x.businessId&&h.operations&&h.products?.length)||!int(x.publishedMinute)||x.publishedMinute>w.minute||!int(x.startMinute)||x.startMinute<=x.publishedMinute||!int(x.endMinute)||x.endMinute<=x.startMinute||x.endMinute-x.startMinute>90*1440)throw Error('Invalid supply disruption');
  ids.add(x.id);
  const prior=byBusiness.get(x.businessId)??[];
  if(prior.some(y=>x.startMinute<y.endMinute&&y.startMinute<x.endMinute))throw Error('Overlapping supply disruptions');
  prior.push(x);byBusiness.set(x.businessId,prior);
 }
}
export function scheduleSupplyDisruption(s,{synthetic,accepted,id,businessId,startMinute,endMinute}={}){
 validate(s);if(synthetic!==true||accepted!==true||s.calendar.archive)throw Error('Explicit synthetic supply disruption required');
 const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar;
 if(businessWindDownAt(w,businessId))throw Error('Business winding down');
 (w.supplyDisruptions??=[]).push({synthetic:true,accepted:true,id,businessId,publishedMinute:w.minute,startMinute,endMinute});
 validateSupplyDisruptions(next,next.businessContracts??[]);return next;
}
export function businessSupplyDisruptionReview(s){
 validate(s);const next=structuredClone(s);initializeBusinesses(next);const w=next.calendar,contracts=next.businessContracts??[];
 const supply=businessSupplyReview(next);
 if(!supply.ok)throw Error('Unreconciled supply disruption accounts');
 const bookings=new Map(w.bookings.map(b=>[b.id,b])),rows=(w.supplyDisruptions??[]).map(x=>{
  const observedEnd=Math.min(w.minute,x.endMinute),active=!!supplyDisruptionAt(w,x.businessId),status=w.minute<x.startMinute?'scheduled':w.minute<x.endMinute?'active':'ended';
  const completed=w.legs.filter(l=>l.type==='event'&&l.status==='completed'&&l.end>=x.startMinute&&l.end<x.endMinute&&w.catalog[bookings.get(l.bookingId)?.eventId]?.businessEmployment?.businessId===x.businessId&&l.bookingId.startsWith('["work8g",'));
  const priorCommitmentsCompleted=completed.filter(l=>materialWorkRef(l)<x.startMinute).length;
  const newCommitmentsCompleted=completed.length-priorCommitmentsCompleted;
  const transfers=supply.completed.filter(t=>t.minute>=x.startMinute&&t.minute<x.endMinute&&(t.supplierId===x.businessId||t.buyerId===x.businessId));
  const amount=transfers.reduce((n,t)=>n+t.costOre,0);if(!int(amount))throw Error('Unsafe disruption transfers');
  return {...x,status,observedEndMinute:Math.max(x.startMinute,observedEnd),priorCommitmentsCompleted,newCommitmentsCompleted,completedWholesaleTransfers:transfers.length,completedWholesaleOre:amount};
 });
 return {synthetic:true,authority:'read-only',minute:w.minute,activeBusinessIds:[...new Set(rows.filter(x=>x.status==='active').map(x=>x.businessId))].sort(cmp),disruptions:rows,dependencyReview:businessSupplyCrisisReview(next),scope:'Prospective admission pause for new business work, local wholesale sourcing, authored product retail and new vacancies. Previously accepted bookings, payroll, fixed costs and existing financing remain unchanged. Observed completions are actual calendar evidence, not estimated lost output or wages. Other services, freight and non-product retail are not suspended by this policy.'};
}

// 9D-51F22: paired counterfactual replay from one sealed synthetic starting
// state. Never advance the caller's clock or add the disruption to its journal.
// Distinguish cumulative flows from point-in-time stocks, and quoted purchasing
// power from actual stock available to buy. Differences are not observed losses.
export function societySupplyDisruptionScenario(state,{disruption,toMinute,basket=[]}={}){
 validate(state);
 const fromMinute=state.calendar.minute;
 if(state.calendar.archive||!int(toMinute)||toMinute<=fromMinute||toMinute-fromMinute>14*1440||
    !int(disruption?.startMinute)||disruption.startMinute>=toMinute||
    !Array.isArray(basket)||basket.length>40||new Set(basket.map(r=>r?.productId)).size!==basket.length)
  throw Error('Invalid bounded supply crisis scenario');
 const req=(ok,msg)=>{if(!ok)throw Error(msg)};
 const safe=n=>{req(Number.isSafeInteger(n),'Unsafe crisis aggregate');return n};
 const sum=(rows,f)=>rows.reduce((n,r)=>safe(n+f(r)),0);
 const subtract=(a,b)=>{req((a===null)===(b===null),'Changed crisis accounting scope');return a===null?null:safe(a-b);};
 const delta=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,subtract(a[k],b[k])]));
 const start=structuredClone(state),shock=scheduleSupplyDisruption(start,disruption);
 const basketRows=basket.map(r=>{
  req(typeof r?.productId==='string'&&int(r.packs)&&r.packs>0&&r.packs<=10000,'Invalid crisis basket');
  const e=start.calendar.catalog[r.productId],h=e?.businessProduct;
  req(e?.kind==='business-purchase'&&h?.synthetic===true&&int(h.units)&&h.units>0&&start.businessContracts?.some(c=>c.businessId===h.businessId&&c.products?.some(p=>p.eventId===e.id)),'Unknown crisis basket product');
  return {productId:r.productId,packs:r.packs,businessId:h.businessId,unitsPerPack:h.units};
 });
 const initialIds=Object.keys(start.calendar.agents).sort(cmp),initialAccounts=Object.keys(start.economy.accounts).sort(cmp);
 function snapshot(s){
  const r=societyAccountsReview(s),supply=businessSupplyReview(s);
  req(r.ok&&supply.ok&&r.businesses.rows.every(b=>businessEconomyReview(s,b.businessId)?.ok)&&JSON.stringify(Object.keys(s.calendar.agents).sort(cmp))===JSON.stringify(initialIds)&&JSON.stringify(Object.keys(s.economy.accounts).sort(cmp))===JSON.stringify(initialAccounts),'Unreconciled or changed crisis population');
  const h=r.households,b=r.businesses,g=r.government;
  const products=r.production.products.map(p=>{
   const {businessId,eventId,produced,sold,available,reserved,receiptsOre}=p;
   const wholesaleSold=p.wholesaleSold??0,wholesaleReserved=p.wholesaleReserved??0,estateSold=p.estateSold??0;
   req([produced,sold,available,reserved,receiptsOre,wholesaleSold,wholesaleReserved,estateSold].every(int)&&produced===safe(sold+available+reserved+wholesaleSold+wholesaleReserved+estateSold),'Unreconciled crisis product');
   return {businessId,productId:eventId,produced,retailSold:sold,wholesaleSold,estateSold,retailReceiptsOre:receiptsOre,available,reserved:safe(reserved+wholesaleReserved)};
  });
  const keys=products.map(p=>JSON.stringify([p.businessId,p.productId]));
  req(new Set(keys).size===keys.length,'Duplicate crisis product');
  const flows={earnedWagesOre:h.wages.earnedOre,paidWagesOre:h.wages.paidOre,recordedDisposableIncomeOre:h.recordedDisposableIncome.totalOre,
   householdSpendingOre:h.spentOre,householdAssistanceOre:h.assistanceOre,grossBusinessReceiptsOre:b.grossReceiptsOre,
   producedRetailReceiptsOre:sum(products,p=>p.retailReceiptsOre),intermediateWholesaleOre:supply.paidOre,
   wholesaleTransfers:supply.completed.length,businessOperatingResultOre:b.operatingResultOre,
   wageTaxOre:g?.taxOre??null,businessTaxOre:g?(g.businessTaxOre??0):null,
   publicSpendingOre:g?safe(g.assistanceOre+g.educationPaidOre+(g.publicPayroll?.paidOre??0)+(g.capitalPaidOre??0)):null};
  const stocks={householdCashOre:h.cash.totalOre,householdArrearsOre:h.arrearsOre,businessCashOre:b.cashOre,
   businessArrearsOre:sum(b.rows,p=>p.arrearsOre),unpaidWagesOre:h.wages.unpaidOre,
   governmentCashOre:g?.balanceOre??null,employmentContracts:r.employment.employed};
  req(Object.values(flows).every(x=>x===null||Number.isSafeInteger(x))&&Object.values(stocks).every(x=>x===null||int(x)),'Invalid crisis balances');
  const basketCostOre=macroBasketCost(s.calendar,basketRows,s.calendar.minute);
  const basketAvailability=basketRows.length?basketRows.map(row=>{
   const product=products.find(p=>p.businessId===row.businessId&&p.productId===row.productId);
   const businessOpen=!businessWindDownAt(s.calendar,row.businessId)&&!supplyDisruptionAt(s.calendar,row.businessId);
   return {productId:row.productId,requiredUnits:safe(row.unitsPerPack*row.packs),availableUnits:product?.available??0,
    available:!!product&&businessOpen&&product.available>=safe(row.unitsPerPack*row.packs)};
  }):null;
  return {flows,stocks,products,basketCostOre,basketAvailability};
 }
 const initial=snapshot(start);
 const run=s=>{
  while(s.calendar.minute<toMinute)s=advancePilot(s,Math.min(toMinute,s.calendar.minute+1440));
  return s;
 };
 const controlState=run(structuredClone(start)),disruptedState=run(shock);
 const period=s=>{
  const end=snapshot(s),flows=delta(end.flows,initial.flows);
  req(Object.entries(flows).every(([k,v])=>v===null||k==='businessOperatingResultOre'||v>=0),'Reversed cumulative crisis flow');
  const netPublicBudgetOre=flows.wageTaxOre===null?null:safe(flows.wageTaxOre+flows.businessTaxOre-flows.publicSpendingOre);
  req(netPublicBudgetOre===subtract(end.stocks.governmentCashOre,initial.stocks.governmentCashOre),'Unreconciled crisis public budget');
  const priceAdjustedRecordedIncomeOre=end.basketCostOre===null?null:safe(Number(BigInt(flows.recordedDisposableIncomeOre)*BigInt(initial.basketCostOre)/BigInt(end.basketCostOre)));
  return {flows:{...flows,netPublicBudgetOre,priceAdjustedRecordedIncomeOre},endStocks:end.stocks,
   basketCostOre:end.basketCostOre,basketAvailability:end.basketAvailability,endProducts:end.products};
 };
 const control=period(controlState),disrupted=period(disruptedState);
 const key=p=>JSON.stringify([p.businessId,p.productId]),maps=[initial.products,control.endProducts,disrupted.endProducts].map(rows=>new Map(rows.map(p=>[key(p),p])));
 req([...maps[0].keys()].every(k=>maps[1].has(k)&&maps[2].has(k)),'Missing prior crisis product');
 const products=[...new Set([...maps[1].keys(),...maps[2].keys()])].sort(cmp).map(k=>{
  const [base,a,b]=maps.map(m=>m.get(k)),[businessId,productId]=JSON.parse(k);
  const row=(p)=>{
   const v=Object.fromEntries(['produced','retailSold','wholesaleSold','estateSold','retailReceiptsOre'].map(f=>[f,safe((p?.[f]??0)-(base?.[f]??0))]));
   req(Object.values(v).every(int),'Reversed crisis production');
   return {...v,endAvailable:p?.available??0,endReserved:p?.reserved??0};
  };
  const normal=row(a),crisis=row(b);
  return {businessId,productId,control:normal,disrupted:crisis,difference:delta(crisis,normal)};
 });
 const report=businessSupplyDisruptionReview(disruptedState).disruptions.find(r=>r.id===disruption.id);
 req(report,'Missing scenario disruption');
 return {synthetic:true,authority:'read-only',fromMinute,toMinute,population:initialIds.length,disruption:report,
  control,disrupted,difference:{flows:delta(disrupted.flows,control.flows),endStocks:delta(disrupted.endStocks,control.endStocks),
   basketCostOre:subtract(disrupted.basketCostOre,control.basketCostOre)},products,ok:true,
  scope:'Paired synthetic replays from the same starting state; differences are disrupted minus control, not observed losses or GDP. Employment counts work contracts, not paid hours or official unemployment. Gross receipts include intermediate trade; produced retail receipts exclude it. Price-adjusted recorded income uses fixed end-period quoted pack prices, not CPI or available purchasing capacity. Basket availability is a stock snapshot, not a guaranteed purchase. Unconfigured public finance is null. No live state changes.'};
}
