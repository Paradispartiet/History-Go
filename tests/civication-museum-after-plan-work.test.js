const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const root = path.join(__dirname, '..');
const role = 'kunst_publikum_og_formidling';
const active = { career_id: 'kunst', role_key: role };
const plan = require('../data/Civication/mailPlans/kunst/kunst_publikum_og_formidling_plan.json');
const finalId = plan.after_plan_work.requires_answered_mail_id;
const families = path.join(root,'data/Civication/mailFamilies/kunst');
const catalogIds = fs.readdirSync(families).flatMap(type => {
  const file = path.join(families,type,`${role}_${type}.json`);
  return fs.existsSync(file) ? require(file).families.flatMap(f => f.mails.map(mail => mail.id)) : [];
});
let state = {};
let gameDay = 23;
global.window = global;
global.document = { readyState: 'loading', addEventListener() {} };
global.addEventListener = () => {};
global.CivicationCalendar = { getClock: () => ({ dayIndex: gameDay }) };
global.CivicationState = { getState: () => state, setState(patch) { state = { ...state, ...patch }; } };
global.CivicationMailRuntime = { async makeCandidateMailsForActiveRole() { return []; } };
global.fetch = async (url) => {
  try {
    const data = JSON.parse(fs.readFileSync(path.resolve(root,url),'utf8'));
    return { ok:true, json:async () => data };
  } catch { return { ok:false }; }
};
require('../js/Civication/systems/civicationDailyMailBuilder.js');
const b = global.CivicationDailyMailBuilder;

function completed(choice = 'B') {
  return {
    mail_runtime_v1: { role_scope:role, role_plan_id:plan.id, step_index:16, consumed_ids:catalogIds },
    mail_day_runtime_v1: { role_scope:role, calendar_day:22, items:[
      { status:'answered', choice_id:choice, event:{id:finalId} }
    ] }
  };
}

test('routine is only unlocked by the same completed work plan and actual final answer', () => {
  const valid = completed();
  const p = valid.mail_runtime_v1;
  for (const bad of [{...p,step_index:15}, {...p,role_scope:'test_annen_rolle'},
    {...p,role_plan_id:'different'}, {...p,consumed_ids:[]}]) {
    assert.equal(b.selectAfterPlanWork(plan,{...valid,mail_runtime_v1:bad},23),null);
  }
  assert.equal(b.selectAfterPlanWork(plan,valid,null),null);
});

test('Jon follows up the real choice once; later days rotate, preserving daily identity', () => {
  const a=b.selectAfterPlanWork(plan,completed('A'),23);
  const c=b.selectAfterPlanWork(plan,completed('B'),23);
  assert.equal(a.id,c.id);
  assert.match(a.situation[0],/skissa av den nye plasseringen/);
  assert.match(c.situation[0],/det rolige rommet/);
  assert.equal(a.role_scope,role);
  const later=[24,25,26].map(day=>b.selectAfterPlanWork(plan,completed('A'),day));
  assert.notEqual(later[0].subject,later[1].subject);
  assert.equal(later[0].subject,later[2].subject);
  assert.notEqual(later[0].id,later[2].id);
  assert.deepEqual(c,b.selectAfterPlanWork(plan,completed('B'),23));
});

test('daily builder keeps one authored shift brief and the real day rhythm without advancing the plan', async () => {
  state=completed('B');
  let plannedLookups=0;
  global.CivicationMailRuntime.makeCandidateMailsForActiveRole=async () => {
    plannedLookups++;
    return [{ id:'unused_old_case', mail_type:'job', subject:'Old role plan' }];
  };
  const build=()=>b.buildQueue(active,{date:'2026-12-11'});
  const q=await build();
  const work=q.items.filter(x=>['forenoon','workday'].includes(x.phase));
  assert.equal(work.length,1);
  assert.equal(work[0].slot,'primary_work_mail');
  assert.equal(work[0].event.daily_mail_meta.advances_role_plan,false);
  assert.equal(work[0].event.source_type,'daily_extra');
  assert.match(work[0].event.thread_key,/\.day\.23$/);
  assert.match(work[0].event.situation[0],/sjekket det rolige rommet/);
  assert.equal(q.items.some(x=>x.slot==='go_to_work'),true);
  for(const phase of ['lunch','dinner','evening','day_end']) {
    assert.equal(q.items.some(x=>x.phase===phase),true,phase);
  }
  assert.equal((await build()).items.find(x=>x.slot==='primary_work_mail').event.id,work[0].event.id);
  assert.equal(state.mail_runtime_v1.step_index,16);
  gameDay=24;
  const q24=await build();
  assert.notEqual(q24.items.find(x=>x.slot==='primary_work_mail').event.id,work[0].event.id);
  assert.equal(plannedLookups,3,'check the outcome on each build without reopening an old residual case');
});

test('the actual assessment stays actionable ahead of the shift and is not a seventeenth plan step', async () => {
  state=completed('B');
  gameDay=23;
  const outcome = { id:'finished-role-assessment', source_type:'role_outcome', mail_type:'job_outcome',
    mail_class:'career_outcome', subject:'Vurdering', choices:[{id:'A',label:'Lest'}],
    career_outcome_meta:{status:'STAGNATED',role_scope:role,role_plan_id:plan.id} };
  global.CivicationMailRuntime.makeCandidateMailsForActiveRole=async () => [outcome];
  const build = () => b.buildQueue(active,{date:'2026-12-11'});
  const work = q => q.items.filter(x=>['forenoon','workday'].includes(x.phase));
  const rows=work(await build());
  assert.equal(rows.length,2);
  assert.equal(rows[0].event.source_type,'role_outcome');
  assert.equal(rows[0].event.mail_class,'career_outcome');
  assert.equal(rows[0].event.daily_mail_meta.advances_role_plan,false);
  assert.equal(rows[1].event.subject,'Prøv det før vi gjør det fast');
  outcome.career_outcome_meta.status='FIRED';
  assert.equal(work(await build()).length,1,'a termination does not promise another museum task');
});

test('the next shift carries the actual first-shift answer once, even for an older save', () => {
  const base = completed();
  const firstSource = `${plan.after_plan_work.first_shift.id}_dag_23`;
  const event = { source_type:'daily_extra', source_mail_id:firstSource, role_scope:role };
  const select = (choice, rowPatch={}, day=24, scope=role) => b.selectAfterPlanWork(plan,{
    ...base, mail_day_runtime_v1:{ role_scope:scope, calendar_day:23,
      items:[{status:'answered',choice_id:choice,event,...rowPatch}] }
  },day);
  const a=select('A'), other=select('B');
  assert.match(a.situation[0],/lagt inn et stopp i opplegget/);
  assert.match(other.situation[0],/ba Amal ta inngangen/);
  assert.equal(a.id,other.id);
  assert.equal(a.subject,'En benk og et spørsmål');
  assert.equal(a.situation[1],select('A',{status:'delivered'}).situation[0]);
  assert.equal(select('A',{suppressed_duplicate:true}).situation[0],a.situation[1]);
  assert.equal(select('A',{},24,'test_annen_rolle').situation[0],a.situation[1]);
  assert.doesNotMatch(select('A',{},25).situation[0],/lagt en lapp/);
  assert.ok(!Object.hasOwn(a,'handoff_by_choice'));
  assert.deepEqual(select('A'),a);
});

test('the entrance choice changes Jon’s next-day note without replaying the door case', () => {
  const based = completed();
  const busy = plan.after_plan_work.rotation.find(mail => mail.subject === 'To grupper, én dør');
  const make = (choice, day=26, sourceType='daily_extra', sourceDay=25) => b.selectAfterPlanWork(plan,{
    ...based, mail_day_runtime_v1:{role_scope:role,calendar_day:25,
      items:[{status:'answered', choice_id:choice, event:{
        role_scope:role,source_type:sourceType,source_mail_id:`${busy.id}_dag_${sourceDay}`
      }}]}
  },day);
  const scheduled = make('A'), swapped = make('B');
  assert.match(scheduled.situation[0],/inngangsbildet mens de venter/);
  assert.match(swapped.situation[0],/avklarer vi med begge/);
  assert.equal(swapped.subject,'En benk og et spørsmål');
  assert.equal(swapped.id,scheduled.id);
  assert.match(scheduled.choices[0].label,/inngangsbildet/);
  assert.match(swapped.choices[0].label,/som avtalt/);
  assert.notDeepEqual(scheduled.choices,swapped.choices);
  assert.deepEqual(swapped.choices.map(x=>x.id),scheduled.choices.map(x=>x.id));
  assert.match(scheduled.choices[0].feedback,/sitte i ro/);
  assert.match(swapped.choices[0].feedback,/sitte i fred/);
  const idle = plan.after_plan_work.rotation[0];
  for(const noPrior of [make('missing'),make('B',26,'planned'),make('B',26,'daily_extra',24)]) {
    assert.deepEqual(noPrior.situation,idle.situation);
    assert.deepEqual(noPrior.choices,idle.choices);
  }
  assert.doesNotMatch(make('B',27).situation[0],/avklarer vi med begge/);
});

test('ordinary roles preserve their terminal assessment as well as the museum pilot', async () => {
  const ordinary = {career_id:'naeringsliv',role_key:'renholder'};
  const ordinaryPlan = require('../data/Civication/mailPlans/naeringsliv/renholder_plan.json');
  state={mail_runtime_v1:{role_scope:'renholder',role_plan_id:ordinaryPlan.id,step_index:ordinaryPlan.sequence.length}};
  gameDay=22;
  for(const status of ['FIRED','STAGNATED']){
    const assessment={id:'renholder-assessment-'+status,source_type:'role_outcome',mail_type:'job_outcome',
      mail_class:'career_outcome',subject:'Vurdering på Lilleborg',situation:['Fra Kari'],
      choices:[{id:'A',label:'Lest'}],career_outcome_meta:{status,role_scope:'renholder',role_plan_id:ordinaryPlan.id}};
    global.CivicationMailRuntime.makeCandidateMailsForActiveRole=async()=>[assessment];
    const queue=await b.buildQueue(ordinary,{date:'2026-12-11'});
    const event=queue.items.find(row=>row.event?.id===assessment.id)?.event;
    assert.ok(event);
    assert.equal(event.source_type,'role_outcome');
    assert.equal(event.mail_class,'career_outcome');
    assert.deepEqual(event.career_outcome_meta,assessment.career_outcome_meta);
    assert.equal(event.daily_mail_meta.advances_role_plan,false);
    assert.deepEqual(event.situation,['Fra Kari']);
    assert.equal(state.mail_runtime_v1.step_index,ordinaryPlan.sequence.length);
  }
});

test('retiring a role cancels only remaining work without fabricating completion', () => {
  gameDay=22;
  const mail=(id,status,phase,mail_class)=>({phase,status,event:{id,mail_class}});
  const alreadyAnswered=mail('answered-work','answered','forenoon','daily_workday');
  const workToCancel=mail('pending-work','delivered','workday','daily_workday');
  const privatePlan=mail('private-plan','queued','afternoon','daily_private');
  const archived=[];
  const olderThread={status:'pending',event:{id:'older-shift-thread',source_type:'thread',role_scope:'renholder',channel:'job',choices:[{id:'A'}]}};
  const protectedRows=[
    {status:'pending',event:{...olderThread.event,id:'other-role',role_scope:'another-role'}},
    {status:'pending',event:{...olderThread.event,id:'private-from-same-role',channel:'private'}},
    {status:'pending',event:{...olderThread.event,id:'outcome-notice',source_type:'role_outcome'}},
    {status:'resolved',resolved:true,event:{...olderThread.event,id:'old-answer'}}
  ];
  global.CivicationMailEngine={getInbox:()=>[olderThread,...protectedRows],setArchived:(id,value)=>{archived.push([id,value]);}};
  state={mail_day_runtime_v1:{role_scope:'renholder',calendar_day:22,items:[alreadyAnswered,workToCancel,privatePlan]}};
  assert.equal(b.retireWorkAfterTermination('another-role'),false);
  assert.equal(b.retireWorkAfterTermination('renholder'),true);
  const runtime=state.mail_day_runtime_v1;
  assert.equal(runtime.terminated_role_scope,'renholder');
  assert.equal(runtime.items[0],alreadyAnswered);
  assert.equal(runtime.items[1].status,'cancelled');
  assert.equal(runtime.items[1].optional,true);
  assert.equal(runtime.items[1].choice_id,undefined);
  assert.equal(runtime.items[2],privatePlan);
  assert.deepEqual(archived,[['pending-work',true],['older-shift-thread',true]]);
  assert.equal(b.retireWorkAfterTermination('renholder'),false,'repeat retirement must not alter the next role');
  delete global.CivicationMailEngine;
});

test('older dismissed saves archive an orphan work follow-up before building the next day', async () => {
  gameDay=31;
  state={career_outcome_state:{status:'FIRED',role_scope:'renholder'},
    mail_day_runtime_v1:{role_scope:'',terminated_role_scope:'renholder',calendar_day:22,items:[]}};
  const old={status:'pending',event:{id:'older-shift-thread',source_type:'thread',role_scope:'renholder',channel:'job',choices:[{id:'A'}]}};
  const archived=[];
  global.CivicationMailEngine={getInbox:()=>[old],setArchived:(id,value)=>{
    archived.push([id,value]); if(id===old.event.id) old.archived=value;
  }};
  try{
    await b.enqueueNext(null);
    assert.deepEqual(archived,[['older-shift-thread',true]]);
    assert.equal(state.mail_day_runtime_v1.calendar_day,31);
    await b.enqueueNext(null);
    assert.deepEqual(archived,[['older-shift-thread',true]],'reload/refill do not reopen or archive twice');
  } finally { delete global.CivicationMailEngine; }
});

test('empty late jobless days use existing private mail; authored days and jobs do not use this fallback', async () => {
  gameDay=31;
  const previous = { calendar_day:30, role_scope:'',date:'2026-12-10', items:[
    {status:'answered',phase:'morning',event:{source_type:'daily_private_phase',source_mail_id:'yesterday-morning'}},
    {status:'queued',phase:'lunch',event:{source_type:'daily_private_phase',source_mail_id:'unseen-lunch'}},
    {status:'answered',phase:'afternoon',event:{source_type:'narrative',source_mail_id:'npc-correspondence'}}
  ]};
  state={mail_day_runtime_v1:previous};
  let fallback=false;
  const calls=[];
  global.CivicationLifestoryUI={usesJoblessPrivateFallback:()=>fallback};
  global.CivicationCalendar.getPhase=()=> 'morning';
  global.CivicationSceneCatalog={
    getSourceAdapter:name=>name==='private'?{}:null,
    getSourceScenes:async(name, context)=>{
      if(name!=='private')return [];
      calls.push(context);
      return [{id:'private-sample-'+context.phaseId,phase_tag:context.phaseId,source_type:'daily_private_phase',choices:[{id:'A'}]}];
    }
  };
  const delivered=[];
  const engine={getInbox:()=>delivered,enqueueEvent:event=>delivered.push({status:'pending',event})};
  try{
    const authored=await b.buildQueue(null);
    assert.equal(authored.items.length,0);
    assert.equal(calls.length,0);
    fallback=true;
    await b.prepareJoblessDay(engine);
    const privateDay=state.mail_day_runtime_v1;
    assert.equal(privateDay.calendar_day,31);
    assert.equal(privateDay.items[0].slot,'private_morning');
    assert.ok(privateDay.items.every(row=>row.phase!=='forenoon'&&row.phase!=='workday'));
    assert.equal(privateDay.items.filter(row=>row.status==='delivered').length,1);
    assert.equal(calls[0].rotation,'calendar-day:31');
    assert.equal(calls[0].runtimeInstanceKey,'__calendar_day_31');
    assert.equal(calls[0].previousPrivateSourceId,'yesterday-morning');
    assert.equal(calls.find(call=>call.phaseId==='lunch').previousPrivateSourceId,undefined);
    assert.equal(calls.find(call=>call.phaseId==='afternoon').previousPrivateSourceId,undefined);
    await b.prepareJoblessDay(engine);
    assert.equal(delivered.length,1,'reload must not issue the morning mail twice');
    assert.equal(calls.filter(call=>call.phaseId==='morning').length,1,'saved morning is not re-selected');
  } finally {delete global.CivicationLifestoryUI; delete global.CivicationSceneCatalog; delete global.CivicationCalendar.getPhase;}
});

test('the same real date can contain different authored Renholder workdays', async () => {
  const ordinary={career_id:'naeringsliv',role_key:'renholder',title:'Renholder'};
  state={mail_runtime_v1:{role_scope:'renholder',role_plan_id:'renholder_naeringsliv_v1',step_index:20}};
  global.CivicationMailRuntime.makeCandidateMailsForActiveRole=async()=>[];
  const build=async(day,date)=>{
    gameDay=day;
    const q=await b.buildQueue(ordinary,{date});
    assert.equal(q.calendar_day,day);
    return q.items.filter(row=>row.event?.source_type==='daily_extra'&&['forenoon','workday'].includes(row.phase))
      .map(row=>[row.slot,row.event.source_mail_id]);
  };
  const sequence=[];
  for(let day=17;day<=21;day++)sequence.push(await build(day,'2026-12-10'));
  assert.ok(sequence.every(rows=>rows.length>0),'rotate existing work, not empty filler');
  assert.ok(new Set(sequence.map(rows=>JSON.stringify(rows))).size>=3);
  assert.deepEqual(await build(17,'2026-12-10'),sequence[0],'reopening the same played day keeps the queue');
  assert.deepEqual(await build(17,'2026-12-11'),sequence[0],'the unchanged played day must not gain new work at real midnight');
});

test('Lilleborg retains real rotating tasks after the player answers the final Renholder assignment', async () => {
  const ordinary={career_id:'naeringsliv',role_key:'renholder',title:'Renholder'};
  const ordinaryPlan=require('../data/Civication/mailPlans/naeringsliv/renholder_plan.json');
  const answeredFinal='personal_renholder_week2_cannot_leave_half_done';
  const lastStep=ordinaryPlan.sequence.length-1;
  const actual={role_scope:'renholder',role_plan_id:ordinaryPlan.id,step_index:lastStep+1,consumed_ids:[answeredFinal],
    history:[{id:answeredFinal,source_type:'planned',plan_id:ordinaryPlan.id,step_index:lastStep,choice_id:'A'}]};
  state={mail_runtime_v1:{...actual,history:[]}};
  assert.equal(b.selectAfterPlanWork(ordinaryPlan,state,17),null,'plan counter alone does not prove the player finished');
  assert.equal(b.selectAfterPlanWork(ordinaryPlan,{mail_runtime_v1:{...actual,consumed_ids:[]}},17),null);
  state={mail_runtime_v1:actual};
  global.CivicationMailRuntime.makeCandidateMailsForActiveRole=async()=>[];
  const titles=[];
  for(gameDay=17;gameDay<=19;gameDay++){
    const q=await b.buildQueue(ordinary,{date:'2026-12-11'});
    const rows=q.items.filter(i=>['forenoon','workday'].includes(i.phase));
    const real=rows.find(i=>i.event.source_mail_id?.startsWith('renholder_vakta_'));
    assert.ok(real);
    assert.equal(real.phase,'workday');
    assert.equal(real.slot,'main_delivery');
    assert.equal(real.event.daily_mail_meta.advances_role_plan,false);
    assert.equal(rows.some(i=>i.event.source_type==='daily_generated'),false,'no fake small cases pad the shift');
    assert.equal(q.items.some(i=>i.phase==='afternoon'),true,'private life remains part of the same day');
    titles.push(real.event.subject);
  }
  assert.equal(new Set(titles).size,3,'the existing rotation offers three genuinely distinct duties');
  assert.equal(state.mail_runtime_v1.step_index,lastStep+1);
});

test("a former dismissal stays in history but cannot suppress the current job's shift", async () => {
  const setState = global.CivicationState.setState;
  const oldActive = global.CivicationState.getActivePosition;
  const oldWork = global.CivicationWorkdayRuntime;
  const row = { phase:'workday', status:'delivered', event:{id:'answer-new-work', source_type:'daily_extra'} };
  const wrapped = (queueRole, formerRole) => ({
    role_scope:queueRole, calendar_day:41, terminated_role_scope:formerRole, items:[row]
  });
  let completed = 0;
  const prevDay = gameDay;
  gameDay = 41;
  global.CivicationState.getActivePosition = () => active;
  global.CivicationWorkdayRuntime = {
    isWorkdayCompletedToday: () => completed > 0,
    completeWorkday: ({date}) => { assert.equal(date, 'calendar-day:41'); completed++; }
  };
  global.CivicationState.setState = patch => setState(patch.mail_day_runtime_v1 ? {
    ...patch, mail_day_runtime_v1:{ ...state.mail_day_runtime_v1, ...patch.mail_day_runtime_v1 }
  } : patch);
  try {
    for (const queue of [wrapped('', role), wrapped(role, role), wrapped('former_role', 'other_retired')]) {
      state = { mail_day_runtime_v1:queue };
      await b.markAnswered(row.event.id, 'A');
      assert.equal(completed, 0, 'an ended or unrelated shift must not pay');
    }
    state = { mail_day_runtime_v1:wrapped(role, 'former_role') };
    await b.markAnswered(row.event.id, 'A');
    await b.markAnswered(row.event.id, 'A');
    assert.equal(completed, 1, 'old save can finish the current shift exactly once');

    await b.startToday({ active, forceNew:true, enqueue:false });
    assert.equal(state.mail_day_runtime_v1.role_scope, role);
    assert.equal(state.mail_day_runtime_v1.terminated_role_scope, null,
      'fresh queue explicitly clears the property rather than merging it from a dismissed job');
  } finally {
    global.CivicationState.setState = setState;
    global.CivicationState.getActivePosition = oldActive;
    global.CivicationWorkdayRuntime = oldWork;
    gameDay = prevDay;
  }
});

test('an opening museum shift keeps the planned case, group and one practical task, not six unrelated prompts', async () => {
  state = {};
  gameDay = 1;
  const primary = { id: 'museum-opening-fixture', source_type: 'planned', mail_type: 'job',
    subject: 'Et spørsmål om bildet',
    mail_plan_meta: { plan_id: plan.id, step_index: 0 } };
  global.CivicationMailRuntime.makeCandidateMailsForActiveRole = async () => [primary];
  const work = q => q.items.filter(row => ['forenoon', 'workday'].includes(row.phase));
  const q = await b.buildQueue(active, { date: '2026-12-11' });
  const rows = work(q);
  assert.deepEqual(rows.map(row => row.slot), ['primary_work_mail', 'main_delivery', 'task_gate']);
  assert.equal(rows[0].event.id, primary.id);
  assert.deepEqual(rows.map(row => row.event.daily_mail_meta.advances_role_plan), [true, false, false]);
  assert.ok(q.items.some(row => row.slot === 'go_to_work'));
  assert.ok(q.items.some(row => row.phase === 'lunch'));
  primary.mail_plan_meta.step_index = 1;
  assert.ok(work(await b.buildQueue(active, { date: '2026-12-11' })).some(row => row.slot === 'people_ping'));
});

test('Sara follows up on the actual earlier answer and gives the second shift one focus', async () => {
  const f = plan.planned_shift_followup;
  const source = require('../data/Civication/mailFamilies/kunst/people/kunst_publikum_og_formidling_people.json')
    .families.flatMap(family => family.mails).find(mail => mail.id === f.mail_id);
  const candidate = { ...source, source_type: 'planned',
    mail_plan_meta: { plan_id: plan.id, step_index: 1 } };
  global.CivicationMailRuntime.makeCandidateMailsForActiveRole = async () => [candidate];
  gameDay = 32;
  const previous = { id: f.previous_mail_id, source_type: 'planned', plan_id: plan.id, step_index: 0 };
  const queue = async (history, roleScope = role) => {
    state = {mail_runtime_v1: {role_scope: roleScope, role_plan_id: plan.id, step_index: 1, history}};
    return b.buildQueue(active, {date: '2026-12-11'});
  };
  const work = q => q.items.filter(row => ['forenoon', 'workday'].includes(row.phase));
  const qa = await queue([{...previous, choice_id: 'A'}]);
  assert.equal(work(qa).length, 1);
  const a = work(qa)[0].event;
  assert.match(a.situation[0], /spørsmålet du noterte/);
  assert.equal(a.id, candidate.id);
  assert.equal(a.daily_mail_meta.advances_role_plan, true);
  assert.deepEqual(a.mail_plan_meta, candidate.mail_plan_meta);
  assert.deepEqual(a.choices.map(({id, effect, effects, tags}) => ({id, effect, effects, tags})),
    source.choices.map(({id, effect, effects, tags}) => ({id, effect, effects, tags})));
  assert.ok(qa.items.some(row => row.slot === 'go_to_work'));
  assert.ok(qa.items.some(row => row.phase === 'lunch'));
  const alt = work(await queue([{...previous, choice_id: 'B'}]))[0].event;
  assert.match(alt.situation[0], /mest sannsynlig/);
  assert.notEqual(a.situation[0], alt.situation[0]);
  assert.deepEqual(a.choices, alt.choices);
  for (const q of [await queue([]), await queue([{...previous, step_index: 3, choice_id: 'A'}]),
    await queue([{...previous, choice_id: 'B'}], 'other_role')]) {
    assert.match(work(q)[0].event.situation[0], /^Sara venter ved bildet/);
  }
  candidate.mail_plan_meta.step_index = 2;
  assert.equal(work(await queue([]))[0].event.subject, source.subject);
});

test('mail refill cannot end an answered lunch after a mapped museum shift', async () => {
  gameDay = 32;
  const phaseCalls = [];
  let phase = 'lunch';
  global.CivicationCalendar = {
    getClock: () => ({dayIndex:gameDay, phase}), getPhase: () => phase,
    setPhase: next => {phaseCalls.push(next);phase=next;}
  };
  const position = {...active,employer_context:{source:'museum_commute_pilot'}};
  global.CivicationWorkdayRuntime = {isWorkdayCompletedToday: () => true, hasActiveJob: () => true};
  const date = new Date().toISOString().slice(0,10);
  state = {mail_day_runtime_v1: {version:1,date,calendar_day:gameDay,role_scope:role,
    delivered_ids:[],answered_ids:['lunch'],current_index:1,items:[
      {phase:'lunch',slot:'private_lunch',status:'answered',event:{id:'lunch',source_type:'daily_private_phase'}},
      {phase:'afternoon',slot:'private_afternoon',status:'queued',event:{id:'afternoon',source_type:'daily_private_phase'}}
    ]}};
  const options = {active:position,date,ignorePending:true};
  const held = await b.enqueueNext(null,options);
  assert.equal(held.enqueued,false);
  assert.equal(state.mail_day_runtime_v1.items[1].status,'queued');
  assert.deepEqual(phaseCalls,[]);
  phase = 'afternoon'; // explicit shared calendar advance
  const next = await b.enqueueNext(null,options);
  assert.equal(next.enqueued,true);
  assert.equal(state.mail_day_runtime_v1.items[1].status,'delivered');
  assert.deepEqual(phaseCalls,['afternoon']);
});
