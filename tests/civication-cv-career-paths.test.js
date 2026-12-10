'use strict';
const fs=require('node:fs'), path=require('node:path');
function runSuite(read,Query){
  const log=[];const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const test=(name,fn)=>{try{fn();log.push({name,ok:true});}catch(e){log.push({name,ok:false,error:String(e)});}};
  function fixture(flag=true){
    const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};
    const window={localStorage:storage,location:{search:flag?"?civicationCVPilot=1":""},addEventListener(){},dispatchEvent(){}};
    const document={readyState:"loading",addEventListener(){}};
    function load(p,asModule=false){const mod=asModule?{exports:{}}:undefined;new Function("window","localStorage","document","module","fetch","URLSearchParams","Event",read(p))(window,storage,document,mod,undefined,Query,class Event{constructor(type){this.type=type;}});return mod?.exports;}
    const json=p=>JSON.parse(read(p));
    load("js/Civication/core/civicationState.js");load("js/Civication/core/civicationJobs.js");load("js/Civication/core/civicationNokBudget.js");
    const badge=json("data/badges/naeringsliv.json");window.BADGES=badge.badges||[badge];
    load("js/Civication/merits-and-jobs.js");
    window.applyBadgeCareerContractOverlay(window.BADGES,json("data/Civication/badgeCareerContracts/naeringsliv.json"));
    load("js/Civication/systems/civicationJobLearningRuntime.js");
    window.CivicationJobLearningRuntime.registerProfiles(json("data/Civication/jobLearningProfiles.json"));
    load("js/Civication/systems/civicationJobEligibilityRuntime.js");
    window.CivicationJobEligibilityRuntime.registerKnowledgeRequirements(json("data/Civication/jobKnowledgeRequirements.json"));
    window.CivicationJobEligibilityRuntime.patchJobsPushOffer();
    load("js/Civication/systems/civicationSkills.js");
    const cv=load("js/Civication/academy/civicationCVPilot.js",true).createCV(window);window.CivicationCVPilot=cv;
    const entry=load("js/Civication/academy/civicationEntryPilot.js",true).createEntry(window);window.CivicationEntryPilot=entry;
    storage.setItem("hg_civi_wallet_v1",JSON.stringify({balance:42,nok_v1:{active:true,version:1,config:json("data/Civication/economy/nok-budget-prototype-2026.json")}}));
    storage.setItem("hg_civi_inbox_v1","[]");
    const state=window.CivicationState, jobs=window.CivicationJobs;
    const train=(role,n)=>{for(let i=0;i<n;i++){const patch=window.CivicationJobLearningRuntime.recordJobLearningForAnsweredMail(state.getState(),{role_id:role,career_id:"naeringsliv"},{id:role+"-mail-"+i,source_type:"planned"},{});if(patch)state.setState(patch);}};
    load("js/Civication/systems/civicationCareerRoleResolver.js");
    let day=1;
    window.CivicationCalendar={getClock:()=>({dayIndex:day})};
    const portfolio=load("js/Civication/academy/civicationWorkPortfolio.js",true).createPortfolio(window);
    window.CivicationWorkPortfolio=portfolio;
    load("js/Civication/systems/civicationWorkdayRuntime.js");
    return {m,storage,window,state,jobs,cv,train,entry,portfolio,work:window.CivicationWorkdayRuntime,setDay:n=>{day=n;}};
  }
  const warehouse="warehouse_virke_2026",retail="retail_assistant_tariff_1",cleaner="cleaner_day_virke_2026";
  const snapshot=f=>JSON.stringify([...f.m.entries()]);
  test("CV read-only with empty profile",()=>{const f=fixture(),before=snapshot(f),v=f.cv.getView();assert(v.ok&&v.jobs.length===0&&v.skills.length===0&&snapshot(f)===before,"read only");});
  test("CV projects jobs, measured skills and merits",()=>{const f=fixture();f.state.setActivePosition({title:"Ekspeditør",brand_name:"Eksempelbutikk",career_id:"naeringsliv"});f.state.appendJobHistoryEnded({title:"Renholder",career_id:"naeringsliv"},"ended");f.state.setState({skills_v1:{scores:{communication:44}},academy_practice_v1:[{version:"12.0.0-prototype",moduleId:"MOD-0001",attempts:[{id:"a",answers:["A","B","C"]}]}]});f.storage.setItem("merits_by_category",JSON.stringify({naeringsliv:{points:3}}));const before=snapshot(f),v=f.cv.getView();assert(v.ok&&v.jobs.length===2&&v.skills[0]?.score===44&&v.knowledge[0]?.points===3&&v.academy?.practiceOnly===true&&v.academy.attempts===1&&snapshot(f)===before,"projection");});
  test("first ended job initializes missing history",()=>{const f=fixture();f.state.appendJobHistoryEnded({title:"Renholder"},"ended");assert(JSON.parse(f.storage.getItem("hg_job_history_v1")).length===1,"history");});
  test("no experience and no merits cannot apply",()=>{const f=fixture();assert(f.jobs.applyForNokJob(warehouse,100,"a").reason==="NOK_MERITS_REQUIRED","blocked");});
  test("automatic offers remain merit-only",()=>{const f=fixture();f.train("naer_arbeider",8);assert(!f.jobs.ensureNokStarterOffer().ok&&f.jobs.getOffers().length===0,"auto");});
  test("documented worker mastery opens warehouse application",()=>{const f=fixture();f.train("naer_arbeider",8);const r=f.jobs.applyForNokJob(warehouse,50,"a");assert(r.ok&&r.offer.nok_job_id===warehouse&&r.offer.nok_employment_percent===50&&r.offer.points_at_offer===0,"experience "+JSON.stringify(r));assert(!f.state.getActivePosition()&&f.state.getWallet().balance===42,"not employed/paid");});
  test("documented retail mastery opens retail application",()=>{const f=fixture();f.train("naer_ekspeditor",7);assert(f.jobs.applyForNokJob(retail,100,"a").ok,"retail");});
  test("documented cleaner mastery opens cleaner application",()=>{const f=fixture();f.train("naer_renholder",7);assert(f.jobs.applyForNokJob(cleaner,50,"a").ok,"cleaner");});
  test("unrelated mastery cannot qualify",()=>{const f=fixture();f.train("naer_renholder",7);assert(f.jobs.applyForNokJob(retail,100,"a").reason==="NOK_MERITS_REQUIRED","wrong role");});
  test("duplicate completed mails do not qualify",()=>{const f=fixture();f.state.setState({job_learning_progress:{naer_arbeider:{mastered:true,steps:8,counted_mail_ids:Array(8).fill("same")}}});assert(!f.jobs.applyForNokJob(warehouse,100,"a").ok,"duplicate evidence");});
  test("pilot flag off preserves merit requirement",()=>{const f=fixture(false);f.train("naer_arbeider",8);assert(f.jobs.applyForNokJob(warehouse,100,"a").reason==="NOK_MERITS_REQUIRED","flag");});
  test("existing quiz path works without pilot flag",()=>{const f=fixture(false);f.storage.setItem("merits_by_category",JSON.stringify({naeringsliv:{points:10}}));assert(f.jobs.applyForNokJob(warehouse,100,"a").ok,"quiz");});
  test("missing verified overlay blocks experience",()=>{const f=fixture();f.train("naer_arbeider",8);delete f.window.BADGES[0].career_contract_overlay;assert(!f.jobs.applyForNokJob(warehouse,100,"a").ok,"overlay");});
  test("required qualification policy cannot be bypassed",()=>{const f=fixture();f.train("naer_arbeider",8);const t=f.window.BADGES[0].tiers.find(x=>x.label==="Lager- og driftsmedarbeider");t.career_offer={...t.career_offer,policy:"qualification_required",qualification_ids:["must_have"]};assert(!f.jobs.applyForNokJob(warehouse,100,"a").ok,"policy");});
  test("existing category reentry lock still blocks",()=>{const f=fixture();f.train("naer_arbeider",8);f.state.setState({career_reentry_locks:{naeringsliv:{status:"locked",reason:"fired"}}});assert(f.jobs.applyForNokJob(warehouse,100,"a").reason==="JOB_GATE_BLOCKED","lock");});
  test("required knowledge gate still blocks",()=>{const f=fixture();f.train("naer_arbeider",8);f.storage.setItem("quiz_progress",JSON.stringify({naeringsliv:{completed:[]}}));f.window.CivicationJobEligibilityRuntime.registerKnowledgeRequirements({categories:{naeringsliv:{mode:"required",requirements:[{type:"category_quiz_count",category:"naeringsliv",min_completed:1}]}}});assert(f.jobs.applyForNokJob(warehouse,100,"a").reason==="JOB_GATE_BLOCKED","hard gate");});
  test("duplicate application id remains idempotent",()=>{const f=fixture();f.train("naer_arbeider",8);assert(f.jobs.applyForNokJob(warehouse,100,"a").ok,"first");assert(f.jobs.applyForNokJob(warehouse,100,"a").skipped===true&&f.jobs.getOffers().length===1,"idempotent");assert(f.jobs.applyForNokJob(warehouse,50,"a").reason==="NOK_APPLICATION_CONFLICT","conflict");});
  test("acceptance rechecks evidence",()=>{const f=fixture();f.train("naer_arbeider",8);const r=f.jobs.applyForNokJob(warehouse,100,"a");assert(r.ok,"apply");f.state.setState({job_learning_progress:{naer_arbeider:{mastered:false,steps:0,counted_mail_ids:[]}}});const a=f.jobs.acceptOffer(r.offer.offer_key);assert(!a.ok&&!f.state.getActivePosition()&&f.jobs.getOffers()[0].status==="pending","acceptance");});
  test("acceptance starts existing salary contract",()=>{const f=fixture();f.train("naer_arbeider",8);const r=f.jobs.applyForNokJob(warehouse,50,"a");assert(r.ok,"apply");const a=f.jobs.acceptOffer(r.offer.offer_key);const p=f.state.getActivePosition();assert(a.ok&&p.nok_salary_contract?.jobId===warehouse&&p.nok_salary_contract.employmentPercent===50&&f.state.getWallet().balance===42,"contract "+JSON.stringify(a));});
  test("active employment blocks new application",()=>{const f=fixture();f.train("naer_arbeider",8);f.state.setActivePosition({title:"Aktiv jobb",career_id:"naeringsliv"});assert(f.jobs.applyForNokJob(warehouse,100,"a").reason==="active_job","active");});
  test("invalid fraction does not qualify",()=>{const f=fixture();f.train("naer_arbeider",8);assert(!f.jobs.applyForNokJob(warehouse,75,"a").ok,"fraction");});

  const samples={
    [retail]:[["check","explain","refer"],[0,1]],
    [cleaner]:[["secure","clean","inspect"],[0,1]],
    [warehouse]:[["count","record","release"],[1,0]]
  };
  const finish=(f,id)=>{const [order,interview]=samples[id];assert(f.entry.submitPractice(id,order).practicePassed,"practice");assert(f.entry.submitInterview(id,interview).passed,"interview");};
  for(const id of [retail,cleaner,warehouse]) test("new player can apply and accept after both assessments: "+id,()=>{
    const f=fixture();finish(f,id);const r=f.jobs.applyForNokJob(id,50,"entry-"+id);assert(r.ok&&r.offer.points_at_offer===0,"application "+JSON.stringify(r));
    assert(f.cv.getView().routes.find(x=>x.id===id).entryPassed,"CV");
    const a=f.jobs.acceptOffer(r.offer.offer_key);assert(a.ok&&f.state.getActivePosition().nok_salary_contract.jobId===id&&f.state.getWallet().balance===42,"contract");
  });
  test("interview cannot precede practice",()=>{const f=fixture();assert(f.entry.submitInterview(retail,[0,1]).reason==="PRACTICE_REQUIRED","order");});
  test("wrong work sequence and interview do not qualify",()=>{const f=fixture();assert(!f.entry.submitPractice(retail,["explain","check","refer"]).practicePassed,"wrong order");assert(!f.jobs.applyForNokJob(retail,100,"x").ok,"wrong blocked");assert(f.entry.submitPractice(retail,samples[retail][0]).practicePassed,"retry");assert(!f.entry.submitInterview(retail,[1,1]).passed,"wrong interview");assert(!f.jobs.applyForNokJob(retail,100,"y").ok,"wrong interview blocked");});
  test("work sample alone does not qualify",()=>{const f=fixture();f.entry.submitPractice(warehouse,samples[warehouse][0]);assert(!f.jobs.applyForNokJob(warehouse,100,"x").ok,"partial");});
  test("completion is role-specific",()=>{const f=fixture();finish(f,retail);assert(!f.jobs.applyForNokJob(cleaner,100,"x").ok,"wrong role");});
  test("malformed answers and replay preserve state",()=>{const f=fixture(),before=snapshot(f);assert(!f.entry.submitPractice(retail,["check","check","refer"]).ok&&!f.entry.submitPractice(retail,Array(3)).ok&&snapshot(f)===before,"invalid");finish(f,retail);const after=snapshot(f);assert(f.entry.submitInterview(retail,[0,1]).replayed&&snapshot(f)===after,"replay");});
  test("entry completion preserves other state and no merit is invented",()=>{const f=fixture();f.state.setState({score:25,tracks:["prior"]});const before=JSON.stringify(f.state.getState()),wallet=JSON.stringify(f.state.getWallet());finish(f,retail);const after=f.state.getState();delete after.career_entry_pilot_v1;assert(JSON.stringify(after)===before&&JSON.stringify(f.state.getWallet())===wallet&&f.storage.getItem("merits_by_category")===null,"preserve");});
  test("entry does not generate automatic offers",()=>{const f=fixture();finish(f,retail);assert(!f.jobs.ensureNokStarterOffer().ok&&f.jobs.getOffers().length===0,"auto");});
  test("entry is disabled outside pilot",()=>{const f=fixture();finish(f,retail);f.window.location.search="";assert(!f.jobs.applyForNokJob(retail,100,"x").ok&&!f.entry.submitPractice(cleaner,samples[cleaner][0]).ok,"flag");});
  test("entry is subject to direct policy and lock",()=>{const f=fixture();finish(f,retail);const t=f.window.BADGES[0].tiers.find(x=>x.label==="Ekspeditør / butikkmedarbeider");t.career_offer={...t.career_offer,policy:"authorization_required",qualification_ids:["must_have"]};assert(!f.jobs.applyForNokJob(retail,100,"x").ok,"policy");t.career_offer.policy="direct";f.state.setState({career_reentry_locks:{naeringsliv:{status:"locked"}}});assert(!f.jobs.applyForNokJob(retail,100,"y").ok,"lock");});
  test("entry acceptance rechecks actual answers",()=>{const f=fixture();finish(f,retail);const r=f.jobs.applyForNokJob(retail,100,"x");assert(r.ok,"apply");f.state.setState({career_entry_pilot_v1:[]});assert(!f.jobs.acceptOffer(r.offer.offer_key).ok&&!f.state.getActivePosition(),"recheck");});
  test("malformed stored data is not overwritten",()=>{const f=fixture();f.state.setState({career_entry_pilot_v1:[{jobId:retail,version:999}]});const before=snapshot(f);assert(!f.entry.submitPractice(retail,samples[retail][0]).ok&&snapshot(f)===before&&!f.jobs.applyForNokJob(retail,100,"x").ok,"version");});
  test("failed save cannot qualify",()=>{const f=fixture();f.state.setState=()=>{};assert(f.entry.submitPractice(retail,samples[retail][0]).reason==="SAVE_NOT_CONFIRMED","save");assert(!f.jobs.applyForNokJob(retail,100,"x").ok,"no grant");});

  const position=(role="arbeider",brand="test_employer",start="2026-01-01T08:00:00Z")=>({career_id:"naeringsliv",role_key:role,title:role==="arbeider"?"Arbeider":role==="renholder"?"Renholder":"Ekspeditør / butikkmedarbeider",brand_id:brand,brand_name:brand,achieved_at:start});
  const shift=(f,day)=>{f.setDay(day);f.work.startWorkday(f.state.getActivePosition());f.work.completeWorkday();};
  const endJob=f=>{f.state.appendJobHistoryEnded(f.state.getActivePosition(),"ended");f.state.setActivePosition(null);};
  const attest=f=>f.portfolio.view(f.state.getState(),f.state.getActivePosition()).attestations;
  const history5=(f,p=position())=>{f.state.setActivePosition(p);for(let d=1;d<=5;d++)shift(f,d);endJob(f);};
  test("five actual workdays generate employment evidence and no merits",()=>{const f=fixture();history5(f);const v=attest(f);assert(v.length===1&&v[0].days.length===5&&v[0].referenceEligible&&!v[0].active&&f.storage.getItem("merits_by_category")===null,"attestation "+JSON.stringify(v));assert(f.cv.getView().portfolio.attestations[0].days.length===5,"CV");});
  test("first workday starts without evidence and completes only once",()=>{const f=fixture();f.state.setActivePosition(position());f.work.startWorkday();assert(attest(f)[0].days.length===0,"start");f.work.completeWorkday();f.work.completeWorkday();assert(attest(f)[0].days.length===1,"dedupe");});
  test("completion without started shift does not grant evidence",()=>{const f=fixture();f.state.setActivePosition(position());f.work.completeWorkday();assert(attest(f)[0].days.length===0,"no start");});
  test("changed employer or contract during shift cannot get credit",()=>{const f=fixture();f.state.setActivePosition(position());f.work.startWorkday();f.state.setActivePosition(position("arbeider","other"));f.work.completeWorkday();assert(attest(f)[0].days.length===0,"mismatch");});
  test("prior employer days are not transferred to next employment",()=>{const f=fixture();history5(f);f.state.setActivePosition(position("arbeider","other","2026-02-01T08:00:00Z"));shift(f,6);const v=attest(f);assert(v[0].days.length===1&&v[1].days.length===5,"separate employment");});
  test("re-hire at same employer has separate evidence",()=>{const f=fixture();history5(f);f.state.setActivePosition(position("arbeider","test_employer","2026-02-01T08:00:00Z"));shift(f,6);const v=attest(f);assert(v[0].days.length===1&&v[1].days.length===5,"rehire");});
  test("legacy completed dates do not create retroactive proof",()=>{const f=fixture();f.state.setActivePosition(position());f.state.setState({workday_runtime_v1:{completed_dates:{"calendar-day:1":true},workday_day_index:10}});assert(attest(f)[0].days.length===0,"legacy");});
  test("unidentified employer cannot create reference",()=>{const f=fixture();history5(f,position("arbeider",""));assert(attest(f)[0].days.length===5&&!attest(f)[0].referenceEligible,"unknown employer");assert(!f.jobs.applyForNokJob(warehouse,100,"ref").ok,"no reference");});
  test("five workdays can open explicit relevant application without mastery or quiz",()=>{const f=fixture();history5(f);const r=f.jobs.applyForNokJob(warehouse,50,"ref");assert(r.ok&&r.offer.points_at_offer===0,"apply "+JSON.stringify(r));assert(f.jobs.acceptOffer(r.offer.offer_key).ok,"accept");});
  test("four days or irrelevant previous role do not qualify",()=>{const f=fixture();f.state.setActivePosition(position());for(let d=1;d<=4;d++)shift(f,d);endJob(f);assert(!f.jobs.applyForNokJob(warehouse,100,"short").ok,"four");const g=fixture();history5(g);assert(!g.jobs.applyForNokJob(retail,100,"irrelevant").ok,"role");});
  test("reference route preserves hard policy and reentry locks",()=>{const f=fixture();history5(f);const t=f.window.BADGES[0].tiers.find(x=>x.label==="Lager- og driftsmedarbeider");t.career_offer={...t.career_offer,policy:"qualification_required",qualification_ids:["required"]};assert(!f.jobs.applyForNokJob(warehouse,100,"policy").ok,"policy");t.career_offer.policy="direct";f.state.setState({career_reentry_locks:{naeringsliv:{status:"locked"}}});assert(!f.jobs.applyForNokJob(warehouse,100,"lock").ok,"lock");});
  test("reference evidence rechecked at acceptance",()=>{const f=fixture();history5(f);const r=f.jobs.applyForNokJob(warehouse,100,"ref");assert(r.ok,"apply");f.state.setState({career_work_evidence_v1:[]});assert(!f.jobs.acceptOffer(r.offer.offer_key).ok,"recheck");});
  test("portfolio disabled with flag off",()=>{const f=fixture(false);history5(f);assert(attest(f)[0].days.length===0&&!f.jobs.applyForNokJob(warehouse,100,"ref").ok,"flag");});
  test("invalid evidence is not overwritten and workday still completes",()=>{const f=fixture();f.state.setActivePosition(position());f.state.setState({career_work_evidence_v1:[{version:999}]});shift(f,1);assert(f.work.isWorkdayCompletedToday()&&!f.portfolio.view(f.state.getState(),f.state.getActivePosition()).ok&&f.state.getState().career_work_evidence_v1[0].version===999,"invalid state");});
  test("read-only CV preserves canonical state",()=>{const f=fixture();history5(f);const before=snapshot(f);assert(f.cv.getView().ok&&snapshot(f)===before,"read only");});
  test("reference evidence does not automatically issue offers",()=>{const f=fixture();history5(f);assert(!f.jobs.ensureNokStarterOffer().ok&&f.jobs.getOffers().length===0,"auto");});

  test("retail and cleaner work certificates open their matching roles",()=>{for(const [role,id] of [["ekspeditor",retail],["renholder",cleaner]]){const f=fixture();history5(f,position(role));const r=f.jobs.applyForNokJob(id,100,"reference-"+role);assert(r.ok,"matching "+role+" "+JSON.stringify(r));}});
  test("current employment is not a completed reference",()=>{const f=fixture();f.state.setActivePosition(position());for(let d=1;d<=5;d++)shift(f,d);assert(attest(f)[0].days.length===5&&!attest(f)[0].referenceEligible,"active");});
  test("missing end date cannot qualify as a completed reference",()=>{const f=fixture();history5(f);const h=JSON.parse(f.storage.getItem("hg_job_history_v1"));delete h[0].ended_at;f.storage.setItem("hg_job_history_v1",JSON.stringify(h));assert(!attest(f)[0].referenceEligible&&!f.jobs.applyForNokJob(warehouse,100,"missing-end").ok,"end date");});
  test("wrong completion day cannot attach prior shift evidence",()=>{const f=fixture();f.state.setActivePosition(position());f.work.startWorkday();f.setDay(2);f.work.completeWorkday();assert(attest(f)[0].days.length===0,"wrong day");});
  return log;
}
const results=runSuite(p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),URLSearchParams); for(const r of results)console.log((r.ok?'PASS ':'FAIL ')+r.name+(r.error?' '+r.error:'')); if(results.some(r=>!r.ok))process.exitCode=1;
