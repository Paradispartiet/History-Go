// Manual, isolated longitudinal check; deliberately not part of fast CI.
// Usage: node scripts/civication-society-preview-long-run.mjs [days=30] [population=108]
import assert from 'node:assert/strict';
import {createSocietyPreview,advanceSocietyPreview,societyPreviewView} from '../js/Civication/ai/society-preview.mjs';
import {detachCalendarHistory,restoreCalendarHistory} from '../js/Civication/ai/calendar-archive.mjs';

const DAY=1440;
const days=Number(process.argv[2]??30),population=Number(process.argv[3]??108);
assert.ok(Number.isInteger(days)&&days>=1&&days<=30);
assert.ok(Number.isInteger(population)&&population>=1&&population<=108);

// Prove the archive path reconstructs the unarchived state for a small
// control cohort, including daily activities and each account, across midnight.
let full=createSocietyPreview(12),compact=full;
const controlSegments=[];
for(let d=1;d<=4;d++){
 full=advanceSocietyPreview(full,DAY);
 compact=advanceSocietyPreview(compact,DAY);
 const restored=controlSegments.length?restoreCalendarHistory(compact,controlSegments):compact;
 assert.deepEqual(restored,full);
 assert.deepEqual(societyPreviewView(restored),societyPreviewView(full));
 const detached=detachCalendarHistory(compact);
 compact=detached.state;controlSegments.push(detached.segment);
}
assert.deepEqual(restoreCalendarHistory(compact,controlSegments),full);
console.log(JSON.stringify({control:'archive equivalence',population:12,days:4,ok:true}));

let state=createSocietyPreview(population),segments=[];
const ids=Object.keys(state.calendar.agents).sort(),start=performance.now();
let previous=societyPreviewView(state),totalReconciled=0;
for(let day=1;day<=days;day++){
 const t=performance.now();
 const advanced=advanceSocietyPreview(state,DAY);
 // Recover history for inspection only; carry the compact state forward.
 const restored=segments.length?restoreCalendarHistory(advanced,segments):advanced;
 const view=societyPreviewView(restored);
 assert.equal(view.minute,day*DAY);
 assert.equal(view.activityDay,day-1);
 assert.equal(view.population,population);
 assert.equal(view.accountCount,population);
 assert.equal(view.ledgerErrors,0);
 assert.deepEqual(view.people.map(p=>p.id).sort(),ids);
 assert.equal(view.people.reduce((n,p)=>n+p.balanceOre,0),view.cashOre);
 assert.ok(view.spentOre>=previous.spentOre&&view.earnedOre>=previous.earnedOre&&view.completedEvents>=previous.completedEvents);
 const dailyLegs=advanced.calendar.legs.filter(l=>l.status!=='cancelled'&&l.start<day*DAY&&l.end>(day-1)*DAY);
 assert.deepEqual(view.people.flatMap(p=>p.dayActivities.map(l=>l.id)).sort(),dailyLegs.map(l=>l.id).sort());
 for(const p of view.people){
  assert.ok(Number.isSafeInteger(p.balanceOre)&&p.balanceOre>=0);
  assert.ok(p.hunger>=0&&p.hunger<=100&&p.fatigue>=0&&p.fatigue<=100);
 }
 const detached=detachCalendarHistory(advanced);
 state=detached.state;segments.push(detached.segment);
 assert.equal(state.calendar.archive.segments,day);
 assert.equal(state.calendar.archive.completedEvents,view.completedEvents);
 assert.equal(state.calendar.legs.length,0);
 totalReconciled+=view.accountCount;
 const {people,...metrics}=view;
 console.log(JSON.stringify({...metrics,day,reconciled:totalReconciled,dailyLegs:dailyLegs.length,durationMs:Math.round(performance.now()-t),elapsedMs:Math.round(performance.now()-start)}));
 previous=view;
}
const restored=restoreCalendarHistory(state,segments);
assert.deepEqual(societyPreviewView(restored),previous);
if(days===30)assert.throws(()=>advanceSocietyPreview(state,1),/Preview time limit/);
console.log(JSON.stringify({ok:true,days,population,totalReconciled,archivedSegments:segments.length,restoredLegs:restored.calendar.legs.length,elapsedMs:Math.round(performance.now()-start)}));
