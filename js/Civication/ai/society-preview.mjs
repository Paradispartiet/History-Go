// Isolated synthetic society preview. No access to player state, storage or real venues.
import {buildCalendar} from './calendar-engine.mjs';
import {startPilot,advancePilot,publicStatus} from './autonomous-pilot.mjs';
import {societySnapshot} from './society-metrics.mjs';
const DAY=1440;
export function createSocietyPreview(count=12){
 if(!Number.isSafeInteger(count)||count<1||count>108)throw Error('Invalid preview population');
 const places={home:{opening:[[0,168]]},park:{opening:[[0,168]]},workshop:{opening:[[0,168]]}};
 const routes=[{id:'park-out',from:'home',to:'park',mode:'walk',minutes:10,costOre:0},{id:'park-back',from:'park',to:'home',mode:'walk',minutes:10,costOre:0},{id:'work-out',from:'home',to:'workshop',mode:'walk',minutes:10,costOre:0},{id:'work-back',from:'workshop',to:'home',mode:'walk',minutes:10,costOre:0}];
 const agents=Object.fromEntries(Array.from({length:count},(_,i)=>['npc:preview-'+String(i+1).padStart(3,'0'),{kind:'npc',placeId:'home',homeId:'home',balanceOre:300000,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
 const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:i%2?30:70,fatigue:0},interests:['nature'],economyPolicy:{foodReserveOre:20000,aidDailyCapOre:0,rentOre:0,fixedOre:0,...(i%2===0?{work:{eventId:'work',wageOrePerHour:20000,weekdays:[0,1,2,3,4],startMinute:480,endMinute:960}}:{})},mealRhythm:{synthetic:true,enabled:true,maxHomeMealOre:5000,maxOutsideMealOre:0,preferredTags:['grain'],avoidTags:[],preferredSettings:{breakfast:'home',lunch:'home',dinner:'home'}}}]));
 /** @type {Array<{id:string,kind:string,placeId:string,durationMinutes:number,priceOre:number,relief?:number,topicId?:string,dailyMeal?:{synthetic:boolean,slot:string,setting:string,foodTags:string[]}}>} */
 const events=['breakfast','lunch','dinner'].map(slot=>({id:'meal-'+slot,kind:'meal',placeId:'home',durationMinutes:30,priceOre:3000,relief:50,dailyMeal:{synthetic:true,slot,setting:'home',foodTags:['grain']}}));
 events.push({id:'rest',kind:'rest',placeId:'home',durationMinutes:60,priceOre:0,relief:60},{id:'walk',kind:'interest',placeId:'park',durationMinutes:30,priceOre:0,topicId:'nature'},{id:'work',kind:'work',placeId:'workshop',durationMinutes:60,priceOre:0});
 return startPilot(buildCalendar({city:{version:1,places,routes},hour:0,agents,venues:Object.fromEntries(Object.keys(places).map(id=>[id,{capacity:count}]))},events),profiles,{synthetic:true});
}
export function advanceSocietyPreview(state,minutes=120){
 if(!Number.isSafeInteger(minutes)||minutes<1||minutes>DAY||state.calendar.minute+minutes>30*DAY)throw Error('Preview time limit');
 return advancePilot(state,state.calendar.minute+minutes);
}
export function societyPreviewView(state){
 if(state?.synthetic!==true||Object.keys(state.calendar.agents).some(id=>!/^npc:preview-\d{3}$/.test(id)))throw Error('Synthetic preview required');
 const m=societySnapshot(state);
 if(m.ledgerErrors!==0)throw Error('Preview account reconciliation failed');
 const bookings=new Map(state.calendar.bookings.map(b=>[b.id,b]));
 const people=Object.keys(state.calendar.agents).sort().map(id=>{
  const a=state.calendar.agents[id],status=publicStatus(state,id),active=state.calendar.legs.find(l=>l.actorId===id&&l.status==='active'&&l.type==='event');
  return {id,placeId:status.placeId,status:status.status,balanceOre:a.balanceOre,activity:active?bookings.get(active.bookingId)?.eventId??null:null,hunger:Math.round(state.profiles[id].needs.hunger),fatigue:Math.round(state.profiles[id].needs.fatigue)};
 });
 return {minute:m.minute,population:m.population,earnedOre:m.earnedOre,paidWagesOre:m.paidWagesOre,cashOre:m.cashOre,spentOre:m.spentOre,completedEvents:m.completedEvents,accountCount:m.accountCount,ledgerErrors:m.ledgerErrors,people};
}
