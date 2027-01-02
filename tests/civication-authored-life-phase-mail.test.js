const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path');
const root=path.resolve(__dirname,'..');
const catalog=JSON.parse(fs.readFileSync(path.join(root,'data/Civication/lifeMails/arbeidsledig/arbeidsledig_life.json'),'utf8'));
const authored=catalog.families.flatMap(f=>f.mails).find(m=>m.id==='arbeidsledig_nav_001');
assert.ok(authored);
const actual={...authored,source_type:'life',mail_class:'life',mail_type:'life',phase_tag:'morning',life_mail_meta:{no_active_job:true,context:catalog.life_context,pack_id:catalog.id},interaction_mode:'decision',interaction_actionable:true,interaction_passive:false};
const code=fs.readFileSync(path.join(root,'js/Civication/systems/day/dayPatches.js'),'utf8');
let n=0;
async function run(label,patch={},pilot=true,active=null,ok=true,expected=0,role="arbeidsledig"){
 const event={...actual,...patch};let effects=[];let inbox=[{status:'pending',event}],mutations=[],called=0;
 const window={CIVICATION_SIMULATED_OVERNIGHT_PILOT:pilot,CivicationState:{getActivePosition:()=>active},CivicationLifestoryUI:{getDaySyncState:()=>({rolle:role})},CivicationCalendar:{getPhase:()=> 'morning',markDailyFlag:(...a)=>mutations.push(a),setPhase:(p)=>mutations.push(p)},dispatchEvent(){},addEventListener(){}};
 vm.runInNewContext(code,{window,appendDayChoiceLog:(...a)=>effects.push("log"),applyPhaseChoiceEffects:(...a)=>effects.push("phase"),applyTaskCapitalFromChoice:(...a)=>effects.push("capital"),maybeCreateContactFromChoice:(...a)=>effects.push("contact"),document:{readyState:'complete',addEventListener(){}},console,Event:class{constructor(t){this.type=t}}});
 const middleware=window.__civicationChoiceAnswerMiddlewareQueue.find(x=>x.name==='day_patches');
 const engine={getPendingEvent:()=>inbox[0],getInbox:()=>inbox,setInbox:v=>inbox=v,onAppOpen:async()=>{}};
 const result=await middleware.fn({engine,eventId:event.id,choiceId:'A'},async()=>{called++;return {ok,feedback:'actual answer',effect:1}});
 assert.equal(called,1);assert.equal(effects.length,ok?3:0);assert.equal(mutations.length,expected,label); assert.equal(inbox.length,ok?0:1,label);assert.equal(result.ok,ok);
 console.log('PASS',++n,label)
}
(async()=>{
 await run('exact actual NAV life mail keeps clock phase owner');
 await run('pilot off preserves legacy transition',{},false,null,true,2);
 await run('active role preserves legacy transition',{},true,{id:'fixture'},true,2);
 await run('standalone renholder preview keeps legacy transition',{},true,null,true,2,'renholder');
 await run('loading or absent authored role cannot activate unemployment rhythm',{},true,null,true,2,null);
 await run('other life pack keeps existing delivery contract',{life_mail_meta:{no_active_job:true,context:'alkohol_risk',pack_id:'alkohol_risk_life_v1'}},true,null,true,2);
 await run('non-life source preserves legacy',{source_type:'other'},true,null,true,2);
 await run('non-life class preserves legacy',{mail_class:'other'},true,null,true,2);
 await run('non-life type preserves legacy',{mail_type:'other'},true,null,true,2);
 await run('no-job provenance required',{life_mail_meta:{}},true,null,true,2);
 await run('decision contract required',{interaction_mode:'information'},true,null,true,2);
 await run('actionable contract required',{interaction_actionable:false},true,null,true,2);
 await run('passive contract excluded',{interaction_passive:true},true,null,true,2);
 await run('choice contract required',{choices:[]},true,null,true,2);
 await run('failed answer does not resolve or mutate',{},true,null,false,0);
 console.log(n+'/'+n+' passed');
})().catch(e=>{console.error(e);process.exitCode=1})
