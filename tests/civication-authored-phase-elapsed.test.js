const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const catalog=JSON.parse(read('data/Civication/lifeMails/arbeidsledig/arbeidsledig_life.json'));
const event=catalog.families.flatMap(f=>f.mails).find(m=>m.id==='arbeidsledig_nav_002');assert.ok(event);
// Explicit deterministic fixture mirrors the measured actual browser 08:47
// checkpoint; no private account or browser storage is included in the repo.
const exactClock={dayIndex:1,phase:'morning',phaseStatus:'open',currentMinutes:527,shiftStartMinutes:480,shiftEndMinutes:960,isLoggedIn:false};
const exactInbox=[{status:'pending',event:{...event,phase_tag:'morning',source_type:'life',mail_class:'life',interaction_actionable:true,life_mail_meta:{no_active_job:true}}}];
let n=0;
function setup({enabled=true,active=null,role='arbeidsledig',story='formiddag',finished=false,storage=new Map()}={}){
 const w={window:null,CIVICATION_SIMULATED_OVERNIGHT_PILOT:enabled,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)},document:{readyState:'complete',addEventListener(){}},addEventListener(){},dispatchEvent(){},console,Event:class{constructor(type){this.type=type}}};
 let inbox=[],storyPhase=story,done=finished;
 w.CivicationState={getActivePosition:()=>active,getInbox:()=>inbox};
 w.CivicationLifestoryUI={getStoryClockPhase:()=>({fase:storyPhase,dagFerdig:done}),getDaySyncState:()=>({dagFerdig:done,rolle:role})};
 w.window=w;const ctx=vm.createContext(w);
 for(const f of ['js/Civication/core/civicationCalendar.js','js/Civication/systems/day/dayCalendarBridge.js','js/Civication/systems/day/dayProgressionController.js'])vm.runInContext(read(f),ctx,{filename:f});
 return{w,storage,C:w.CivicationCalendar,D:w.CivicationDayProgression,setInbox:v=>inbox=v,setStory:(s,f=false)=>{storyPhase=s;done=f}};
}
const pass=label=>console.log('PASS',++n,label);
(async()=>{
 const h=setup();h.C.setClock(exactClock);h.setInbox(exactInbox);
 assert.equal((await h.D.reachStoryClockPhase()).reason,'open_inbox_items');assert.equal(h.C.getClock().currentMinutes,527);pass('actual pending second mail blocks phase, no forced clock change');
 // Explicit fixture of EventEngine existing elapsed duration, not actual browser answer.
 h.C.advanceByMinutes(45);h.setInbox(exactInbox.map(i=>({...i,status:'resolved',resolved:true})));
 assert.equal(h.C.getClock().currentMinutes,572);
 const advanced=await h.D.reachStoryClockPhase();assert.equal(advanced.advanced,true);assert.equal(h.C.getPhase(),'forenoon');assert.equal(h.C.getClock().currentMinutes,572);assert.equal(h.C.getClock().dayIndex,1);pass('crossed 09:00 anchor stays at actual 09:32');
 assert.equal(h.C.getCurrentPhaseEndMinute(),600);pass('following real phase end is still 10:00');
 const reload=setup({storage:h.storage});assert.equal(reload.C.getClock().currentMinutes,572);assert.equal(reload.C.getPhase(),'forenoon');pass('reload preserves actual time and phase');
 const early=setup();early.C.setClock(exactClock);assert.equal((await early.D.reachStoryClockPhase()).advanced,true);assert.equal(early.C.getClock().currentMinutes,540);pass('future 09:00 anchor still advances normally');
 const later=setup();later.C.setClock({...exactClock,currentMinutes:615});assert.equal((await later.D.reachStoryClockPhase()).advanced,true);assert.equal(later.C.getClock().currentMinutes,615);assert.equal(later.C.getCurrentPhaseEndMinute(),600);pass('multiple crossed anchors never create false time or move backward');
 later.setStory('ettermiddag');assert.equal((await later.D.reachStoryClockPhase()).advanced,true);assert.equal(later.C.getClock().currentMinutes,900);pass('next future authored phase moves forward to 15:00');
 const legacy=setup({enabled:false});legacy.C.setClock({...exactClock,currentMinutes:572});assert.equal((await legacy.D.advancePhaseIfReady()).advanced,true);assert.equal(legacy.C.getClock().currentMinutes,540);pass('flag off retains old transition');
 const active=setup({active:{id:'fixture'}});active.C.setClock({...exactClock,currentMinutes:572});assert.equal((await active.D.advancePhaseIfReady()).advanced,true);assert.equal(active.C.getClock().currentMinutes,540);pass('active job retains old transition');
 const preview=setup({role:'renholder'});preview.C.setClock({...exactClock,currentMinutes:572});assert.equal(preview.D.inspectStoryClock(),null);assert.equal((await preview.D.reachStoryClockPhase()).advanced,false);assert.equal(preview.C.getClock().currentMinutes,572);assert.equal((await preview.D.advancePhaseIfReady()).advanced,true);assert.equal(preview.C.getClock().currentMinutes,540);pass('standalone renholder with no active position has no new authored gate and retains existing phase transition');
 const unknown=setup({role:null});unknown.C.setClock(exactClock);assert.equal(unknown.D.inspectStoryClock(),null);pass('loading or missing authored role is not treated as unemployed');
 const direct=setup();direct.C.setClock({...exactClock,currentMinutes:572});direct.C.setPhase('forenoon');assert.equal(direct.C.getClock().currentMinutes,540);direct.C.setPhase('morning',{preserveElapsed:true});assert.equal(direct.C.getClock().currentMinutes,360);pass('direct legacy setPhase unchanged; preserve applies only forward');
 const night=setup({story:'kveld',finished:true});night.C.setClock({...exactClock,phase:'day_end',currentMinutes:1409});assert.equal((await night.D.advancePhaseIfReady()).advanced,true);assert.equal(night.C.getClock().dayIndex,2);assert.equal(night.C.getClock().currentMinutes,480);assert.equal(night.C.getPhase(),'morning');pass('normal day-end rollover once, no carry of prior elapsed minutes');
 console.log(n+'/'+n+' passed');
})().catch(e=>{console.error(e);process.exitCode=1});
