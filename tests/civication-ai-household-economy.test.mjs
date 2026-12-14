import test from 'node:test';
import assert from 'node:assert/strict';
import {buildCalendar} from '../js/Civication/ai/calendar-engine.mjs';
import {startPilot,advancePilot} from '../js/Civication/ai/autonomous-pilot.mjs';
import {reconcileEconomy,observeEconomy,canSpendDiscretionary} from '../js/Civication/ai/household-economy.mjs';
function fixture(n=2,{balance=10000,capacity=n,work=true,leisure=false}={}){
 const agents=Object.fromEntries(Array.from({length:n},(_,i)=>['npc:'+i,{kind:'npc',placeId:'home',homeId:'home',balanceOre:balance,busyUntil:0,mobilityPolicy:{modes:['walk']}}]));
 const profiles=Object.fromEntries(Object.keys(agents).map((id,i)=>[id,{needs:{hunger:0,fatigue:0},interests:['music'],economyPolicy:{foodReserveOre:7000,aidDailyCapOre:2000,rentOre:850000,fixedOre:90000,work:work&&i%2===0?{eventId:'work',wageOrePerHour:18000,weekdays:[0,1,2,3,4],startMinute:0,endMinute:120}:null}}]));
 const city={version:1,places:{home:{opening:[[0,168]],socialAllowed:true}},routes:[]};
 const events=[{id:'work',kind:'work',placeId:'home',durationMinutes:60,priceOre:0}];
 if(leisure)events.push({id:'concert',kind:'interest',topicId:'music',placeId:'home',durationMinutes:30,priceOre:4000},{id:'meal',kind:'meal',placeId:'home',durationMinutes:30,priceOre:3500,relief:70});
 return startPilot(buildCalendar({city,hour:0,agents,venues:{home:{capacity}}},events),profiles,{synthetic:true});
}
const days=(s,n)=>{for(let i=0;i<n;i++)s=advancePilot(s,s.calendar.minute+1440);return s;};
test('work accrues only at completion, no immediate cash payout',()=>{const s=advancePilot(fixture(),1);assert.equal(reconcileEconomy(s,'npc:0').earnedOre,0);const t=advancePilot(s,60),r=reconcileEconomy(t,'npc:0');assert.equal(r.earnedOre,18000);assert.equal(r.unpaidOre,18000);assert.equal(r.balanceOre,10000);assert.equal(r.workMinutes,60);assert.equal(r.ok,true);});
test('unemployed character cannot earn work income',()=>{const s=advancePilot(fixture(),120);assert.equal(reconcileEconomy(s,'npc:1').earnedOre,0);assert.equal(s.calendar.bookings.length,1);});
test('weekdays and weekly payroll: five completed work sessions',()=>{const s=days(fixture(),7),r=reconcileEconomy(s,'npc:0');assert.equal(r.workMinutes,300);assert.equal(r.paidWagesOre,90000);assert.equal(r.unpaidOre,0);assert.equal(r.balanceOre,100000);assert.equal(r.ok,true);});
test('daily synthetic support is bounded and stops at food floor',()=>{const s=days(fixture(1,{balance:0,work:false}),5),r=reconcileEconomy(s,'npc:0');assert.equal(r.aidOre,7000);assert.equal(r.balanceOre,7000);assert.equal(s.economy.accounts['npc:0'].entries.filter(e=>e.kind==='assistance').length,4);assert.equal(r.ok,true);});
test('rent and bills assessed at day thirty, reserve protected and arrears retained',()=>{const s=days(fixture(2),30),a=reconcileEconomy(s,'npc:0'),b=reconcileEconomy(s,'npc:1');assert.equal(a.paidWagesOre,360000);assert.equal(a.unpaidOre,36000);assert.equal(a.balanceOre,7000);assert.equal(a.billsPaidOre,363000);assert.equal(a.arrearsOre,577000);assert.equal(b.billsPaidOre,3000);assert.equal(b.arrearsOre,937000);assert.equal(a.ok&&b.ok,true);});
test('discretionary spending cannot use protected cash',()=>{const s=fixture(1,{work:false,leisure:true});assert.equal(canSpendDiscretionary(s,'npc:0',4000),false);assert.equal(canSpendDiscretionary(s,'npc:0',3000),true);const t=advancePilot(s,120);assert.equal(t.calendar.bookings[0].eventId,'meal');assert.equal(reconcileEconomy(t,'npc:0').balanceOre,6500);assert.equal(reconcileEconomy(t,'npc:0').ok,true);});
test('reload during work and duplicate observation are idempotent',()=>{const s=fixture(),a=advancePilot(s,120),b=advancePilot(JSON.parse(JSON.stringify(advancePilot(s,30))),120);assert.deepEqual(a.economy,b.economy);const before=JSON.stringify(b);observeEconomy(b);assert.equal(JSON.stringify(b),before);});
test('capacity zero prevents earned wage',()=>{const s=advancePilot(fixture(2,{capacity:0}),120);assert.equal(reconcileEconomy(s,'npc:0').earnedOre,0);});
test('108 actors, 54 completed work sessions, all ledgers reconcile',()=>{const s=advancePilot(fixture(108),120);assert.equal(s.calendar.bookings.length,54);const rows=Object.keys(s.calendar.agents).map(id=>reconcileEconomy(s,id));assert.equal(rows.reduce((n,a)=>n+a.earnedOre,0),972000);assert.equal(rows.reduce((n,a)=>n+a.workMinutes,0),3240);assert.ok(rows.every(r=>r.ok&&r.balanceOre===10000));});
test('unknown account returns null',()=>assert.equal(reconcileEconomy(fixture(),'missing'),null));
test('work policy must use integer money',()=>{const s=fixture();s.profiles['npc:0'].economyPolicy.work.wageOrePerHour=1.5;assert.throws(()=>startPilot(s.calendar,s.profiles,{synthetic:true}));});
