'use strict';
const fs=require('node:fs'), path=require('node:path');
function runSuite(read,Query){
  const log=[];const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
  const test=(name,fn)=>{try{fn();log.push({name,ok:true});}catch(e){log.push({name,ok:false,error:String(e)});}};
  function fixture(flag=true,samples=false,interviews=false){
    const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};
    const window={localStorage:storage,location:{search:(flag?"?civicationCVPilot=1":"")+(samples?(flag?"&":"?")+"civicationWorkSamplePilot=1":"")+(interviews?(flag||samples?"&":"?")+"civicationInterviewPilot=1":"")},addEventListener(){},dispatchEvent(){}};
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
    storage.setItem("hg_civi_wallet_v1",JSON.stringify({balance:42,nok_v1:{active:true,version:1,config:json("data/Civication/economy/nok-budget-prototype-2026.json")}}));
    storage.setItem("hg_civi_inbox_v1","[]");
    const state=window.CivicationState, jobs=window.CivicationJobs;
    const train=(role,n)=>{for(let i=0;i<n;i++){const patch=window.CivicationJobLearningRuntime.recordJobLearningForAnsweredMail(state.getState(),{role_id:role,career_id:"naeringsliv"},{id:role+"-mail-"+i,source_type:"planned"},{});if(patch)state.setState(patch);}};
    return {m,storage,window,state,jobs,cv,train};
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

  const answers={[retail]:[["B","C","A"],["B","A","C"]],[cleaner]:[["A","C","B"],["B","C","A"]],[warehouse]:[["B","C","A"],["A","B","C"]]};
  const progress=(f,id)=>f.cv.workSampleProgress(f.state.getState(),id);
  function passSamples(f,id){for(let i=0;i<2;i++){const r=f.cv.submitWorkSample(id,i,id+"-"+i,answers[id][i]);assert(r.ok&&r.passed,"pass "+JSON.stringify(r));}}
  test("work sample reads without writing",()=>{const f=fixture(true,true),before=snapshot(f);assert(progress(f,retail).nextStage===0&&f.cv.getView().routes[0].workSample.questions.length===3&&snapshot(f)===before,"read");});
  test("both pilot flags required",()=>{for(const f of [fixture(true,false),fixture(false,true)])assert(!f.cv.submitWorkSample(retail,0,"a",answers[retail][0]).ok,"flag");});
  test("stage two locked before foundation",()=>{const f=fixture(true,true),before=snapshot(f);assert(f.cv.submitWorkSample(retail,1,"a",answers[retail][1]).reason==="WORK_SAMPLE_STAGE_LOCKED"&&snapshot(f)===before,"order");});
  test("invalid and sparse answers rejected",()=>{const f=fixture(true,true),before=snapshot(f);for(const a of [["B"],Array(3),["B","C","D"]])assert(!f.cv.submitWorkSample(retail,0,"a",a).ok,"invalid");assert(snapshot(f)===before,"no write");});
  test("failed stage can be retried, partial score not enough",()=>{const f=fixture(true,true),r=f.cv.submitWorkSample(retail,0,"a",["B","C","B"]);assert(r.ok&&r.score===2&&!r.passed&&progress(f,retail).nextStage===0,"partial");assert(f.cv.submitWorkSample(retail,0,"b",answers[retail][0]).passed&&progress(f,retail).nextStage===1,"retry");});
  test("attempt retry idempotent and conflicting answers rejected",()=>{const f=fixture(true,true);assert(f.cv.submitWorkSample(retail,0,"a",answers[retail][0]).passed,"first");const before=snapshot(f);assert(f.cv.submitWorkSample(retail,0,"a",answers[retail][0]).replayed&&snapshot(f)===before,"replay");assert(f.cv.submitWorkSample(retail,0,"a",["A","A","A"]).reason==="WORK_SAMPLE_ATTEMPT_CONFLICT","conflict");});
  test("passed stage cannot mint further attempts",()=>{const f=fixture(true,true);f.cv.submitWorkSample(retail,0,"a",answers[retail][0]);assert(f.cv.submitWorkSample(retail,0,"b",answers[retail][0]).reason==="WORK_SAMPLE_STAGE_LOCKED","lock");});
  test("one stage cannot open application",()=>{const f=fixture(true,true);f.cv.submitWorkSample(retail,0,"a",answers[retail][0]);assert(!f.jobs.applyForNokJob(retail,100,"job").ok,"partial");});
  for(const id of [retail,cleaner,warehouse])test("no previous job required for "+id,()=>{const f=fixture(true,true);passSamples(f,id);assert(progress(f,id).completed&&f.cv.getView().routes.find(r=>r.id===id).workSamplePolicy,"profile");const r=f.jobs.applyForNokJob(id,100,"job");assert(r.ok&&!f.state.getActivePosition()&&f.state.getWallet().balance===42,"application");const accepted=f.jobs.acceptOffer(r.offer.offer_key);assert(accepted.ok&&f.state.getActivePosition().nok_salary_contract.jobId===id&&f.state.getWallet().balance===42,"contract");});
  test("different occupation cannot use sample",()=>{const f=fixture(true,true);passSamples(f,retail);assert(!f.jobs.applyForNokJob(cleaner,100,"job").ok,"wrong role");});
  test("automatic offers stay merit-only",()=>{const f=fixture(true,true);passSamples(f,retail);assert(!f.jobs.ensureNokStarterOffer().ok&&f.jobs.getOffers().length===0,"automatic");});
  test("formal qualification gate retained",()=>{const f=fixture(true,true);passSamples(f,retail);const tier=f.window.BADGES[0].tiers.find(t=>t.label==="Ekspeditør / butikkmedarbeider");tier.career_offer={...tier.career_offer,policy:"qualification_required",qualification_ids:["required"]};assert(!f.jobs.applyForNokJob(retail,100,"job").ok,"formal gate");});
  test("reentry lock retained",()=>{const f=fixture(true,true);passSamples(f,retail);f.state.setState({career_reentry_locks:{naeringsliv:{status:"locked",reason:"fired"}}});assert(f.jobs.applyForNokJob(retail,100,"job").reason==="JOB_GATE_BLOCKED","lock");});
  test("confirmed missing knowledge gate retained",()=>{const f=fixture(true,true);passSamples(f,retail);f.storage.setItem("quiz_progress",JSON.stringify({naeringsliv:{completed:[]}}));f.window.CivicationJobEligibilityRuntime.registerKnowledgeRequirements({categories:{naeringsliv:{mode:"required",requirements:[{type:"category_quiz_count",category:"naeringsliv",min_completed:1}]}}});assert(f.jobs.applyForNokJob(retail,100,"job").reason==="JOB_GATE_BLOCKED","knowledge");});
  test("acceptance rechecks evidence",()=>{const f=fixture(true,true);passSamples(f,retail);const r=f.jobs.applyForNokJob(retail,100,"job");assert(r.ok,"apply");f.state.setState({cv_work_samples_v1:[]});assert(!f.jobs.acceptOffer(r.offer.offer_key).ok&&!f.state.getActivePosition(),"acceptance");});
  test("corrupt order fails closed",()=>{const f=fixture(true,true);f.state.setState({cv_work_samples_v1:[{version:"cv-work-sample-v1",jobId:retail,stage:1,id:"fake",answers:answers[retail][1],passed:true}]});assert(!progress(f,retail).ok&&!f.jobs.applyForNokJob(retail,100,"job").ok,"history");});
  test("score recalculated from answers",()=>{const f=fixture(true,true);f.state.setState({cv_work_samples_v1:[{version:"cv-work-sample-v1",jobId:retail,stage:0,id:"fake",answers:["A","A","B"],score:3,passed:true}]});assert(!progress(f,retail).stages[0].passed&&!f.jobs.applyForNokJob(retail,100,"job").ok,"score");});
  test("no merits, skills, salary or job learning awarded",()=>{const f=fixture(true,true),before=JSON.stringify(f.state.getState()),wallet=JSON.stringify(f.state.getWallet());passSamples(f,warehouse);const after=f.state.getState();delete after.cv_work_samples_v1;assert(JSON.stringify(after)===before&&JSON.stringify(f.state.getWallet())===wallet&&f.storage.getItem("merits_by_category")===null&&!f.state.getActivePosition(),"no side effects");});
  test("JSON reload preserves sample",()=>{const f=fixture(true,true);passSamples(f,cleaner);const before=snapshot(f);const saved=JSON.parse(JSON.stringify(f.state.getState()));assert(f.cv.workSampleProgress(saved,cleaner).completed&&snapshot(f)===before,"reload projection");});
  test("silent storage failure not success",()=>{const f=fixture(true,true);f.state.setState=()=>{};assert(f.cv.submitWorkSample(retail,0,"a",answers[retail][0]).reason==="WORK_SAMPLE_SAVE_UNCONFIRMED","save");});
  test("attempt limit bounded",()=>{const f=fixture(true,true);for(let i=0;i<30;i++)assert(f.cv.submitWorkSample(retail,0,"fail"+i,["A","A","B"]).ok,"attempt");assert(f.cv.submitWorkSample(retail,0,"next",answers[retail][0]).reason==="WORK_SAMPLE_LIMIT","limit");});
  test("sample flag removed before acceptance blocks path",()=>{const f=fixture(true,true);passSamples(f,retail);const r=f.jobs.applyForNokJob(retail,100,"job");f.window.location.search="?civicationCVPilot=1";assert(r.ok&&!f.jobs.acceptOffer(r.offer.offer_key).ok,"flag");});

  const interviewAnswers={[retail]:["B","A","C"],[cleaner]:["A","C","B"],[warehouse]:["B","A","C"]};
  function passInterview(f,id){const r=f.cv.submitWorkSample(id,2,id+"-interview",interviewAnswers[id]);assert(r.ok&&r.passed,"interview "+JSON.stringify(r));}
  test("interview pilot requires all three flags",()=>{for(const f of [fixture(false,true,true),fixture(true,false,true),fixture(true,true,false)])assert(!f.cv.submitWorkSample(retail,2,"i",interviewAnswers[retail]).ok,"flags");});
  test("interview cannot precede either work-sample stage",()=>{const f=fixture(true,true,true),before=snapshot(f);assert(f.cv.submitWorkSample(retail,2,"i",interviewAnswers[retail]).reason==="WORK_SAMPLE_STAGE_LOCKED"&&snapshot(f)===before,"order");});
  test("prior two-stage receipts remain valid when interview pilot enabled",()=>{const f=fixture(true,true);passSamples(f,retail);const before=snapshot(f);f.window.location.search+="&civicationInterviewPilot=1";const p=progress(f,retail);assert(p.ok&&p.stages.length===3&&p.nextStage===2&&!p.completed&&snapshot(f)===before,"migration");});
  test("two stages not sufficient in interview pilot",()=>{const f=fixture(true,true,true);passSamples(f,retail);assert(progress(f,retail).nextStage===2&&!f.jobs.applyForNokJob(retail,100,"job").ok,"gate");});
  test("wrong interview answer yields feedback and permits retry",()=>{const f=fixture(true,true,true);passSamples(f,retail);const r=f.cv.submitWorkSample(retail,2,"i",["A","A","C"]);assert(r.ok&&!r.passed&&r.score===2&&progress(f,retail).nextStage===2,"fail");passInterview(f,retail);assert(progress(f,retail).completed,"retry");});
  for(const id of [retail,cleaner,warehouse])test("three-stage entry path "+id,()=>{const f=fixture(true,true,true);passSamples(f,id);passInterview(f,id);assert(progress(f,id).completed&&f.cv.getView().routes.find(r=>r.id===id).workSamplePolicy,"profile");const offer=f.jobs.applyForNokJob(id,100,"job");assert(offer.ok&&!f.state.getActivePosition(),"application");assert(f.jobs.acceptOffer(offer.offer.offer_key).ok&&f.state.getActivePosition().nok_salary_contract.jobId===id&&f.state.getWallet().balance===42,"contract");});
  test("interview receipt replay and conflict",()=>{const f=fixture(true,true,true);passSamples(f,retail);passInterview(f,retail);const before=snapshot(f);assert(f.cv.submitWorkSample(retail,2,retail+"-interview",interviewAnswers[retail]).replayed&&snapshot(f)===before,"retry");assert(f.cv.submitWorkSample(retail,2,retail+"-interview",["A","A","A"]).reason==="WORK_SAMPLE_ATTEMPT_CONFLICT","conflict");});
  test("interview stored in same evidence ledger with separate version",()=>{const f=fixture(true,true,true);passSamples(f,cleaner);passInterview(f,cleaner);const rows=f.state.getState().cv_work_samples_v1;assert(rows.length===3&&rows[0].version==="cv-work-sample-v1"&&rows[2].version==="cv-interview-v1"&&progress(f,cleaner).completed,"version");});
  test("wrong interview version fails closed",()=>{const f=fixture(true,true,true);passSamples(f,retail);const rows=f.state.getState().cv_work_samples_v1;f.state.setState({cv_work_samples_v1:[...rows,{version:"cv-work-sample-v1",jobId:retail,stage:2,id:"bad",answers:interviewAnswers[retail]}]});assert(!progress(f,retail).ok&&!f.jobs.applyForNokJob(retail,100,"job").ok,"version");});
  test("acceptance rechecks interview if enabled",()=>{const f=fixture(true,true,true);passSamples(f,retail);passInterview(f,retail);const r=f.jobs.applyForNokJob(retail,100,"job");assert(r.ok,"apply");f.state.setState({cv_work_samples_v1:f.state.getState().cv_work_samples_v1.slice(0,2)});assert(!f.jobs.acceptOffer(r.offer.offer_key).ok&&!f.state.getActivePosition(),"accept");});
  test("experience and quiz path unaffected by optional interview",()=>{const f=fixture(true,true,true);f.train("naer_ekspeditor",7);assert(f.jobs.applyForNokJob(retail,100,"a").ok,"experience");const g=fixture(true,true,true);g.storage.setItem("merits_by_category",JSON.stringify({naeringsliv:{points:5}}));assert(g.jobs.applyForNokJob(retail,100,"b").ok,"quiz");});
  test("completed interview creates no automatic offers or competence awards",()=>{const f=fixture(true,true,true),before=JSON.stringify(f.state.getState());passSamples(f,warehouse);passInterview(f,warehouse);const after=f.state.getState();delete after.cv_work_samples_v1;assert(JSON.stringify(after)===before&&!f.jobs.ensureNokStarterOffer().ok&&f.jobs.getOffers().length===0&&f.state.getWallet().balance===42,"no side effects");});
  test("formal gate and occupation separation retained after interview",()=>{const f=fixture(true,true,true);passSamples(f,retail);passInterview(f,retail);assert(!f.jobs.applyForNokJob(cleaner,100,"other").ok,"other");const tier=f.window.BADGES[0].tiers.find(t=>t.label==="Ekspeditør / butikkmedarbeider");tier.career_offer={...tier.career_offer,policy:"qualification_required",qualification_ids:["required"]};assert(!f.jobs.applyForNokJob(retail,100,"job").ok,"formal");});
  test("turning interview flag off preserves original two-stage opt-in behavior",()=>{const f=fixture(true,true,true);passSamples(f,retail);passInterview(f,retail);f.window.location.search="?civicationCVPilot=1&civicationWorkSamplePilot=1";assert(progress(f,retail).stages.length===2&&progress(f,retail).completed&&f.jobs.applyForNokJob(retail,100,"job").ok,"compatibility");});

  function dated(f,role,id,day,dateISO,source="planned"){
    const patch=f.window.CivicationJobLearningRuntime.recordJobLearningForAnsweredMail(f.state.getState(),{role_id:role,career_id:"naeringsliv"},{id,source_type:source},{day,gameDay:{dayIndex:day,dateISO}});
    if(patch)f.state.setState(patch);return patch;
  }
  const hist=(f,role="naer_ekspeditor")=>f.window.CivicationJobLearningRuntime.getDocumentedLearningHistory(f.state.getState(),role);
  test("legacy mail learning not backdated",()=>{const f=fixture();f.train("naer_ekspeditor",7);const before=snapshot(f),h=hist(f);assert(h.documentedCount===7&&h.datedCount===0&&h.undatedCount===7&&h.level==="documented_learning"&&snapshot(f)===before,"legacy");});
  test("three game dates are separate practice days",()=>{const f=fixture();for(let i=0;i<3;i++)dated(f,"naer_ekspeditor","d"+i,i+1,"2026-01-0"+(i+1));const h=hist(f);assert(h.practiceDays===3&&h.datedCount===3&&h.level==="multi_day_practice"&&h.firstDate==="2026-01-01"&&h.lastDate==="2026-01-03","days");});
  test("several mails same day are not several practice days",()=>{const f=fixture();for(let i=0;i<7;i++)dated(f,"naer_ekspeditor","d"+i,1,"2026-01-01");const h=hist(f);assert(h.documentedCount===7&&h.practiceDays===1&&h.level==="documented_learning","same day");});
  test("mastery requires profile threshold and multiple dates",()=>{const f=fixture();for(let i=0;i<6;i++)dated(f,"naer_ekspeditor","d"+i,1+i%3,"2026-01-0"+(1+i%3));const h=hist(f);assert(h.level==="documented_mastery"&&h.masteryThreshold===6&&h.practiceDays===3&&f.cv.getView().learning[0].history.level==="documented_mastery","mastery "+JSON.stringify(h));assert(!f.jobs.applyForNokJob(retail,100,"job").ok,"existing 7 step application gate unchanged");});
  test("replay cannot add second dated receipt",()=>{const f=fixture();dated(f,"naer_ekspeditor","same",1,"2026-01-01");const before=snapshot(f);assert(!dated(f,"naer_ekspeditor","same",2,"2026-01-02")&&snapshot(f)===before&&hist(f).practiceDays===1,"replay");});
  test("nonlearning mail cannot create evidence",()=>{const f=fixture(),before=snapshot(f);assert(!dated(f,"naer_ekspeditor","outcome",1,"2026-01-01","role_outcome")&&snapshot(f)===before,"outcome");});
  test("invalid date never becomes receipt",()=>{const f=fixture();dated(f,"naer_ekspeditor","bad",1,"2026-02-30");assert(hist(f).datedCount===0&&hist(f).undatedCount===1,"invalid");});
  test("orphan and conflicting dates excluded",()=>{const f=fixture();f.state.setState({job_learning_progress:{naer_ekspeditor:{steps:3,counted_mail_ids:["a","b","c"],dated_mail_receipts_v1:[{mailId:"a",dayIndex:1,dateISO:"2026-01-01"},{mailId:"a",dayIndex:2,dateISO:"2026-01-02"},{mailId:"b",dayIndex:3,dateISO:"2026-01-03"},{mailId:"c",dayIndex:3,dateISO:"2026-01-04"},{mailId:"orphan",dayIndex:4,dateISO:"2026-01-04"}]}}});assert(hist(f).datedCount===0&&hist(f).undatedCount===3,"conflict");});
  test("roles retain separate history",()=>{const f=fixture();dated(f,"naer_ekspeditor","a",1,"2026-01-01");dated(f,"naer_renholder","b",2,"2026-01-02");assert(hist(f).firstDate==="2026-01-01"&&hist(f,"naer_renholder").firstDate==="2026-01-02","roles");});
  test("new evidence preserves legacy undated evidence",()=>{const f=fixture();f.train("naer_ekspeditor",3);dated(f,"naer_ekspeditor","new",4,"2026-01-04");assert(hist(f).undatedCount===3&&hist(f).datedCount===1,"mixed");});
  test("dated receipts survive ordinary undated learning",()=>{const f=fixture();dated(f,"naer_ekspeditor","new",4,"2026-01-04");f.train("naer_ekspeditor",2);assert(hist(f).datedCount===1&&hist(f).undatedCount===2,"preserve");});
  test("calendar anchor uses game date and read is side effect free",()=>{const f=fixture();new Function("window","localStorage",read("js/Civication/core/civicationCalendar.js"))(f.window,f.storage);const cal=f.window.CivicationCalendar;cal.setClock({dayIndex:3,startDateISO:"2026-12-30"});const before=snapshot(f),day=cal.getCurrentGameDayAnchor();assert(day.dayIndex===3&&day.dateISO==="2027-01-01"&&snapshot(f)===before,"anchor");cal.setClock({dayIndex:"3"});assert(cal.getCurrentGameDayAnchor()===null,"invalid");});
  test("accepted and ended employment uses canonical game dates",()=>{const f=fixture(true,true);new Function("window","localStorage",read("js/Civication/core/civicationCalendar.js"))(f.window,f.storage);const cal=f.window.CivicationCalendar;cal.setClock({dayIndex:5,startDateISO:"2026-01-01"});passSamples(f,retail);const offer=f.jobs.applyForNokJob(retail,100,"job");assert(offer.ok&&f.jobs.acceptOffer(offer.offer.offer_key).ok,"accept");const active=f.state.getActivePosition();assert(active.started_game_day.dayIndex===5&&active.started_game_day.dateISO==="2026-01-05","start");cal.setClock({dayIndex:8});f.state.appendJobHistoryEnded(active,"ended");f.state.setActivePosition(null);const v=f.cv.getView().jobs[0];assert(v.startedGameDay.dayIndex===5&&v.endedGameDay.dayIndex===8&&v.endedGameDay.dateISO==="2026-01-08","end");});
  test("legacy job dates remain unknown not device dates",()=>{const f=fixture();f.state.setActivePosition({title:"Legacy",achieved_at:"2026-12-10T18:00:00Z"});assert(f.cv.getView().jobs[0].startedGameDay===null,"legacy");});
  test("invalid chronology not shown as confirmed end date",()=>{const f=fixture();f.storage.setItem("hg_job_history_v1",JSON.stringify([{title:"Legacy",started_game_day:{dayIndex:5,dateISO:"2026-01-05"},ended_game_day:{dayIndex:3,dateISO:"2026-01-03"}}]));assert(f.cv.getView().jobs[0].endedGameDay===null,"chronology");});

  const practiceAnswers={[retail]:["B","A","C"],[cleaner]:["A","C","B"],[warehouse]:["B","C","A"]};
  function practiceFixture(){
    const f=fixture();
    f.window.location.search+="&civicationPracticePilot=1";
    new Function("window","localStorage",read("js/Civication/core/civicationCalendar.js"))(f.window,f.storage);
    const cal=f.window.CivicationCalendar;
    cal.setClock({dayIndex:1,startDateISO:"2026-01-01",phase:"afternoon",currentMinutes:900});
    f.window.CivicationSpatialDayBridge={previewPrivateStoryTime(minutes){const c=cal.getClock();return {ok:true,day:c.dayIndex,start:c.currentMinutes,end:c.currentMinutes+minutes,phase:c.phase};}};
    return {...f,cal};
  }
  function nextPracticeDay(f){f.cal.setClock({dayIndex:f.cal.getClock().dayIndex+1,currentMinutes:900,phase:"afternoon"});}
  function passPractice(f,id){for(let i=0;i<3;i++){const q=f.cv.practiceQuote(id);assert(q.ok,"quote "+JSON.stringify(q));const r=f.cv.submitPractice(q,"practice-"+i,practiceAnswers[id][i]);assert(r.ok&&r.passed,"pass "+JSON.stringify(r));if(i<2)nextPracticeDay(f);}}
  test("practice quote is read only",()=>{const f=practiceFixture(),before=snapshot(f);assert(f.cv.practiceQuote(retail).ok&&snapshot(f)===before,"quote");});
  test("practice off by default",()=>{const f=practiceFixture();f.window.location.search="?civicationCVPilot=1";assert(!f.cv.practiceQuote(retail).ok,"flag");});
  test("busy time uses existing guard",()=>{const f=practiceFixture();f.window.CivicationSpatialDayBridge.previewPrivateStoryTime=()=>({ok:false,reason:"commitment"});const before=snapshot(f);assert(f.cv.practiceQuote(retail).reason==="commitment"&&snapshot(f)===before,"guard");});
  test("one atomic calendar write records time and evidence",()=>{const f=practiceFixture(),q=f.cv.practiceQuote(retail),before=JSON.stringify(f.state.getState()),wallet=JSON.stringify(f.state.getWallet());let writes=0;const set=f.cal.setClock;f.cal.setClock=p=>{writes++;return set(p);};const r=f.cv.submitPractice(q,"p","B");assert(r.ok&&r.passed&&writes===1&&f.cal.getClock().currentMinutes===930&&f.cv.practiceProgress(retail).stage===1&&JSON.stringify(f.state.getState())===before&&JSON.stringify(f.state.getWallet())===wallet,"atomic");});
  test("wrong practice answer consumes time but no progression",()=>{const f=practiceFixture();const r=f.cv.submitPractice(f.cv.practiceQuote(retail),"p","A");assert(r.ok&&!r.passed&&f.cv.practiceProgress(retail).stage===0&&f.cal.getClock().currentMinutes===930,"failed");});
  test("one practice across roles per day",()=>{const f=practiceFixture();f.cv.submitPractice(f.cv.practiceQuote(retail),"p","B");assert(f.cv.practiceQuote(cleaner).reason==="PRACTICE_DAY_USED","one day");});
  test("stale quote cannot charge time",()=>{const f=practiceFixture(),q=f.cv.practiceQuote(retail);f.cal.setClock({currentMinutes:910});const before=snapshot(f);assert(f.cv.submitPractice(q,"p","B").reason==="PRACTICE_STALE"&&snapshot(f)===before,"stale");});
  test("replay and conflict do not charge again",()=>{const f=practiceFixture(),q=f.cv.practiceQuote(retail);f.cv.submitPractice(q,"p","B");const before=snapshot(f);assert(f.cv.submitPractice(q,"p","B").replayed&&f.cv.submitPractice(q,"p","A").reason==="PRACTICE_ATTEMPT_CONFLICT"&&snapshot(f)===before,"retry");});
  test("practice denied with active employment",()=>{const f=practiceFixture();f.state.setActivePosition({title:"Arbeider"});assert(f.cv.practiceQuote(retail).reason==="ACTIVE_JOB","active");});
  test("practice receipt with wrong date excluded",()=>{const f=practiceFixture();f.cv.submitPractice(f.cv.practiceQuote(retail),"p","B");const rows=f.cal.getClock().cv_practice_receipts_v1;f.cal.setClock({cv_practice_receipts_v1:[{...rows[0],dateISO:"2026-01-02"}]});assert(!f.cv.practiceProgress(retail).ok&&!f.jobs.applyForNokJob(retail,100,"job").ok,"date");});
  for(const id of [retail,cleaner,warehouse])test("three distinct days practice opens "+id,()=>{const f=practiceFixture();passPractice(f,id);assert(f.cv.practiceProgress(id).completed&&f.cv.practiceProgress(id).minutes===90,"complete");assert(!f.jobs.ensureNokStarterOffer().ok,"no automatic offer");const r=f.jobs.applyForNokJob(id,100,"job");assert(r.ok&&!f.state.getActivePosition(),"explicit");assert(f.jobs.acceptOffer(r.offer.offer_key).ok&&f.state.getActivePosition().nok_salary_contract.jobId===id,"accepted");});
  test("practice cannot qualify a different role",()=>{const f=practiceFixture();passPractice(f,retail);assert(!f.jobs.applyForNokJob(cleaner,100,"job").ok,"other");});
  test("practice acceptance rechecks evidence",()=>{const f=practiceFixture();passPractice(f,retail);const r=f.jobs.applyForNokJob(retail,100,"job");f.cal.setClock({cv_practice_receipts_v1:[]});assert(r.ok&&!f.jobs.acceptOffer(r.offer.offer_key).ok,"recheck");});
  test("formal qualification gate remains",()=>{const f=practiceFixture();passPractice(f,retail);const tier=f.window.BADGES[0].tiers.find(t=>t.label==="Ekspeditør / butikkmedarbeider");tier.career_offer={...tier.career_offer,policy:"qualification_required",qualification_ids:["required"]};assert(!f.jobs.applyForNokJob(retail,100,"job").ok,"formal");});
  test("calendar silent write failure not successful",()=>{const f=practiceFixture(),q=f.cv.practiceQuote(retail);f.cal.setClock=()=>{};assert(f.cv.submitPractice(q,"p","B").reason==="PRACTICE_SAVE_UNCONFIRMED","write");});
  test("calendar rollover preserves receipt",()=>{const f=practiceFixture();f.cv.submitPractice(f.cv.practiceQuote(retail),"p","B");nextPracticeDay(f);assert(f.cv.practiceProgress(retail).stage===1&&!f.cv.practiceProgress(retail).todayUsed,"rollover");});

  function realPracticeBridge(){
    const f=practiceFixture(),cal=f.cal,clock=f.cal.getClock();
    const model={runtime:{calendar_day:clock.dayIndex,items:[]},phaseEnd:1000,work:false,trip:false,meet:false};
    Object.assign(f.window,{
      CivicationDailyMailBuilder:{inspect:()=>({runtime:model.runtime})},
      CivicationWorkdayRuntime:{getRuntime:()=>({active:model.work})},
      CivicationTravelState:{getActiveMapTrip:()=>model.trip,getCurrentLocation:()=>({placeId:"home"}),estimateMapTravelMinutes:()=>0},
      CivicationPlayerMeetForecast:{leisureArrivalWarning:()=>model.meet?{startMinute:920}:null}
    });
    cal.getCurrentPhaseEndMinute=()=>model.phaseEnd;
    new Function("window",read("js/Civication/systems/civicationSpatialDayBridge.js"))(f.window);
    return {...f,model};
  }
  test("actual bridge permits free practice window",()=>{const f=realPracticeBridge();assert(f.cv.practiceQuote(retail).ok,"window");});
  test("actual bridge blocks stale day queue",()=>{const f=realPracticeBridge();f.model.runtime.calendar_day=2;assert(f.cv.practiceQuote(retail).reason==="loading","queue");});
  test("actual bridge blocks active work",()=>{const f=realPracticeBridge();f.model.work=true;assert(f.cv.practiceQuote(retail).reason==="busy","work");});
  test("actual bridge blocks active trip",()=>{const f=realPracticeBridge();f.model.trip=true;assert(f.cv.practiceQuote(retail).reason==="busy","trip");});
  test("actual bridge blocks phase boundary",()=>{const f=realPracticeBridge();f.model.phaseEnd=920;assert(f.cv.practiceQuote(retail).reason==="phase","phase");});
  test("actual bridge blocks player appointment",()=>{const f=realPracticeBridge();f.model.meet=true;assert(f.cv.practiceQuote(retail).reason==="commitment","meet");});
  test("actual bridge blocks ongoing culture",()=>{const f=realPracticeBridge();f.cal.setClock({cultureEventProgress:{dayIndex:1}});assert(f.cv.practiceQuote(retail).reason==="busy","culture");});
  test("actual bridge practice quote through confirmed receipt",()=>{const f=realPracticeBridge(),q=f.cv.practiceQuote(retail);assert(q.ok&&f.cv.submitPractice(q,"actual-bridge","B").ok&&f.cal.getClock().currentMinutes===930&&f.cv.practiceProgress(retail).stage===1,"receipt");});

  function portfolioFixture(flag=true){
    const f=fixture(flag),window=f.window,storage=f.storage,document={readyState:"loading",addEventListener(){}};
    function load(p,asModule=false){const mod=asModule?{exports:{}}:undefined;new Function("window","localStorage","document","module","fetch","URLSearchParams","Event",read(p))(window,storage,document,mod,undefined,Query,class Event{constructor(type){this.type=type;}});return mod?.exports;}
    load("js/Civication/systems/civicationCareerRoleResolver.js");
    let day=1;
    window.CivicationCalendar={getClock:()=>({dayIndex:day})};
    const portfolio=load("js/Civication/academy/civicationWorkPortfolio.js",true).createPortfolio(window);
    window.CivicationWorkPortfolio=portfolio;
    load("js/Civication/systems/civicationWorkdayRuntime.js");
    return {...f,portfolio,work:window.CivicationWorkdayRuntime,setDay:n=>{day=n;}};
  }
  const position=(role="arbeider",brand="test_employer",start="2026-01-01T08:00:00Z")=>({career_id:"naeringsliv",role_key:role,title:role==="arbeider"?"Arbeider":role==="renholder"?"Renholder":"Ekspeditør / butikkmedarbeider",brand_id:brand,brand_name:brand,achieved_at:start});
  const shift=(f,day)=>{f.setDay(day);f.work.startWorkday(f.state.getActivePosition());f.work.completeWorkday();};
  const endJob=f=>{f.state.appendJobHistoryEnded(f.state.getActivePosition(),"ended");f.state.setActivePosition(null);};
  const attest=f=>f.portfolio.view(f.state.getState(),f.state.getActivePosition()).attestations;
  const history5=(f,p=position())=>{f.state.setActivePosition(p);for(let d=1;d<=5;d++)shift(f,d);endJob(f);};
  test("five actual workdays generate employment evidence and no merits",()=>{const f=portfolioFixture();history5(f);const v=attest(f);assert(v.length===1&&v[0].days.length===5&&v[0].referenceEligible&&!v[0].active&&f.storage.getItem("merits_by_category")===null,"attestation "+JSON.stringify(v));assert(f.cv.getView().portfolio.attestations[0].days.length===5,"CV");});
  test("first workday starts without evidence and completes only once",()=>{const f=portfolioFixture();f.state.setActivePosition(position());f.work.startWorkday();assert(attest(f)[0].days.length===0,"start");f.work.completeWorkday();f.work.completeWorkday();assert(attest(f)[0].days.length===1,"dedupe");});
  test("completion without started shift does not grant evidence",()=>{const f=portfolioFixture();f.state.setActivePosition(position());f.work.completeWorkday();assert(attest(f)[0].days.length===0,"no start");});
  test("changed employer or contract during shift cannot get credit",()=>{const f=portfolioFixture();f.state.setActivePosition(position());f.work.startWorkday();f.state.setActivePosition(position("arbeider","other"));f.work.completeWorkday();assert(attest(f)[0].days.length===0,"mismatch");});
  test("prior employer days are not transferred to next employment",()=>{const f=portfolioFixture();history5(f);f.state.setActivePosition(position("arbeider","other","2026-02-01T08:00:00Z"));shift(f,6);const v=attest(f);assert(v[0].days.length===1&&v[1].days.length===5,"separate employment");});
  test("re-hire at same employer has separate evidence",()=>{const f=portfolioFixture();history5(f);f.state.setActivePosition(position("arbeider","test_employer","2026-02-01T08:00:00Z"));shift(f,6);const v=attest(f);assert(v[0].days.length===1&&v[1].days.length===5,"rehire");});
  test("legacy completed dates do not create retroactive proof",()=>{const f=portfolioFixture();f.state.setActivePosition(position());f.state.setState({workday_runtime_v1:{completed_dates:{"calendar-day:1":true},workday_day_index:10}});assert(attest(f)[0].days.length===0,"legacy");});
  test("unidentified employer cannot create reference",()=>{const f=portfolioFixture();history5(f,position("arbeider",""));assert(attest(f)[0].days.length===5&&!attest(f)[0].referenceEligible,"unknown employer");assert(!f.jobs.applyForNokJob(warehouse,100,"ref").ok,"no reference");});
  test("five workdays can open explicit relevant application without mastery or quiz",()=>{const f=portfolioFixture();history5(f);const r=f.jobs.applyForNokJob(warehouse,50,"ref");assert(r.ok&&r.offer.points_at_offer===0,"apply "+JSON.stringify(r));assert(f.jobs.acceptOffer(r.offer.offer_key).ok,"accept");});
  test("four days or irrelevant previous role do not qualify",()=>{const f=portfolioFixture();f.state.setActivePosition(position());for(let d=1;d<=4;d++)shift(f,d);endJob(f);assert(!f.jobs.applyForNokJob(warehouse,100,"short").ok,"four");const g=portfolioFixture();history5(g);assert(!g.jobs.applyForNokJob(retail,100,"irrelevant").ok,"role");});
  test("reference route preserves hard policy and reentry locks",()=>{const f=portfolioFixture();history5(f);const t=f.window.BADGES[0].tiers.find(x=>x.label==="Lager- og driftsmedarbeider");t.career_offer={...t.career_offer,policy:"qualification_required",qualification_ids:["required"]};assert(!f.jobs.applyForNokJob(warehouse,100,"policy").ok,"policy");t.career_offer.policy="direct";f.state.setState({career_reentry_locks:{naeringsliv:{status:"locked"}}});assert(!f.jobs.applyForNokJob(warehouse,100,"lock").ok,"lock");});
  test("reference evidence rechecked at acceptance",()=>{const f=portfolioFixture();history5(f);const r=f.jobs.applyForNokJob(warehouse,100,"ref");assert(r.ok,"apply");f.state.setState({career_work_evidence_v1:[]});assert(!f.jobs.acceptOffer(r.offer.offer_key).ok,"recheck");});
  test("portfolio disabled with flag off",()=>{const f=portfolioFixture(false);history5(f);assert(attest(f)[0].days.length===0&&!f.jobs.applyForNokJob(warehouse,100,"ref").ok,"flag");});
  test("invalid evidence is not overwritten and workday still completes",()=>{const f=portfolioFixture();f.state.setActivePosition(position());f.state.setState({career_work_evidence_v1:[{version:999}]});shift(f,1);assert(f.work.isWorkdayCompletedToday()&&!f.portfolio.view(f.state.getState(),f.state.getActivePosition()).ok&&f.state.getState().career_work_evidence_v1[0].version===999,"invalid state");});
  test("read-only CV preserves canonical state",()=>{const f=portfolioFixture();history5(f);const before=snapshot(f);assert(f.cv.getView().ok&&snapshot(f)===before,"read only");});
  test("reference evidence does not automatically issue offers",()=>{const f=portfolioFixture();history5(f);assert(!f.jobs.ensureNokStarterOffer().ok&&f.jobs.getOffers().length===0,"auto");});

  test("retail and cleaner work certificates open their matching roles",()=>{for(const [role,id] of [["ekspeditor",retail],["renholder",cleaner]]){const f=portfolioFixture();history5(f,position(role));const r=f.jobs.applyForNokJob(id,100,"reference-"+role);assert(r.ok,"matching "+role+" "+JSON.stringify(r));}});
  test("current employment is not a completed reference",()=>{const f=portfolioFixture();f.state.setActivePosition(position());for(let d=1;d<=5;d++)shift(f,d);assert(attest(f)[0].days.length===5&&!attest(f)[0].referenceEligible,"active");});
  test("missing end date cannot qualify as a completed reference",()=>{const f=portfolioFixture();history5(f);const h=JSON.parse(f.storage.getItem("hg_job_history_v1"));delete h[0].ended_at;f.storage.setItem("hg_job_history_v1",JSON.stringify(h));assert(!attest(f)[0].referenceEligible&&!f.jobs.applyForNokJob(warehouse,100,"missing-end").ok,"end date");});
  test("wrong completion day cannot attach prior shift evidence",()=>{const f=portfolioFixture();f.state.setActivePosition(position());f.work.startWorkday();f.setDay(2);f.work.completeWorkday();assert(attest(f)[0].days.length===0,"wrong day");});

  function workplaceFixture(){
    const f=practiceFixture();
    f.window.location.search+="&civicationWorkplacePilot=1";
    const a={brandId:"test-shop",brandName:"Testbutikk",placeId:"test-place"},b={brandId:"test-shop-2",brandName:"Testbutikk 2",placeId:"test-place-2"};
    let options=[a,b],location={placeId:a.placeId,status:"arrived",dayIndex:1,calendarMinute:900},trip=false,opened=null;
    f.window.CivicationBrandAccess={getUnlockedBrandEmployers:({career_id,role_scope})=>career_id==="naeringsliv"&&role_scope==="ekspeditor"?options.map(x=>({brand_id:x.brandId,brand_name:x.brandName,place_id:x.placeId})):[]};
    f.window.CivicationTravelState={getCurrentLocation:()=>location,getActiveMapTrip:()=>trip};
    f.window.CivicationSpatialDayBridge.openPlannedPlace=ctx=>{opened=ctx;return true;};
    return {...f,a,b,setOptions:x=>{options=x;},setLocation:x=>{location=x;},setTrip:x=>{trip=x;},opened:()=>opened,
      arrive(w){location={placeId:w.placeId,status:"arrived",dayIndex:f.cal.getClock().dayIndex,calendarMinute:f.cal.getClock().currentMinutes};}};
  }
  const completeWorkplace=(f,w)=>{for(let i=0;i<3;i++){f.arrive(w);const q=f.cv.practiceQuote(retail,w);assert(q.ok,"quote "+JSON.stringify(q));assert(f.cv.submitPractice(q,"wp-"+i,practiceAnswers[retail][i]).passed,"submit");if(i<2)nextPracticeDay(f);}};
  test("workplace mode requires explicit additional flag",()=>{const f=workplaceFixture();f.window.location.search="?civicationCVPilot=1&civicationPracticePilot=1";assert(f.cv.workplaceOptions().length===0&&f.cv.practiceQuote(retail,f.a).reason==="WORKPLACE_DISABLED","flag");});
  test("workplace candidates use existing access registry only",()=>{const f=workplaceFixture(),before=snapshot(f);assert(f.cv.workplaceOptions().length===2&&f.cv.practiceQuote(retail,{brandId:"fake",brandName:"Fake",placeId:"fake"}).reason==="WORKPLACE_NOT_UNLOCKED"&&snapshot(f)===before,"access");});
  test("workplace requires actual arrival at right place and day",()=>{const f=workplaceFixture();assert(f.cv.practiceQuote(retail,f.a).ok&&!f.cv.practiceQuote(retail,f.b).ok,"place");nextPracticeDay(f);assert(f.cv.practiceQuote(retail,f.a).reason==="WORKPLACE_NOT_ARRIVED","day");f.arrive(f.a);assert(f.cv.practiceQuote(retail,f.a).ok,"arrival");});
  test("workplace refuses active travel or future arrival",()=>{const f=workplaceFixture();f.setTrip(true);assert(f.cv.practiceQuote(retail,f.a).reason==="WORKPLACE_NOT_ARRIVED","trip");f.setTrip(false);f.setLocation({placeId:f.a.placeId,status:"arrived",dayIndex:1,calendarMinute:950});assert(f.cv.practiceQuote(retail,f.a).reason==="WORKPLACE_NOT_ARRIVED","future");});
  test("workplace is only supported for retail",()=>{const f=workplaceFixture();assert(!f.cv.practiceQuote(cleaner,f.a).ok,"scope");});
  test("workplace uses canonical location and name, not supplied label",()=>{const f=workplaceFixture(),q=f.cv.practiceQuote(retail,{...f.a,brandName:"Invented"});assert(q.ok&&q.workplace.brandName===f.a.brandName,"canonical");});
  test("workplace map opens actual unlocked place only",()=>{const f=workplaceFixture();assert(f.cv.openWorkplace(f.a)&&f.opened().place_id===f.a.placeId&&!f.cv.openWorkplace({...f.a,placeId:"fake"}),"map");});
  test("workplace stale arrival prevents recording",()=>{const f=workplaceFixture(),q=f.cv.practiceQuote(retail,f.a);f.arrive(f.b);const before=snapshot(f);assert(!f.cv.submitPractice(q,"w","B").ok&&snapshot(f)===before,"stale");});
  test("workplace time guard still applies",()=>{const f=workplaceFixture();f.window.CivicationSpatialDayBridge.previewPrivateStoryTime=()=>({ok:false,reason:"commitment"});assert(f.cv.practiceQuote(retail,f.a).reason==="commitment","time");});
  test("general and workplace practice are independent, daily limit shared",()=>{const f=workplaceFixture();assert(f.cv.submitPractice(f.cv.practiceQuote(retail,f.a),"w","B").passed,"pass");assert(f.cv.practiceProgress(retail).stage===0&&f.cv.practiceProgress(retail,f.a).stage===1&&f.cv.practiceQuote(retail).reason==="PRACTICE_DAY_USED","separate");});
  test("practice stages do not transfer between workplaces",()=>{const f=workplaceFixture();f.cv.submitPractice(f.cv.practiceQuote(retail,f.a),"w","B");nextPracticeDay(f);f.arrive(f.b);assert(f.cv.practiceQuote(retail,f.b).stage===0&&f.cv.practiceProgress(retail,f.a).stage===1,"separate");});
  test("three dated workplace exercises allow ordinary explicit application",()=>{const f=workplaceFixture();completeWorkplace(f,f.a);assert(f.cv.workplaceHistory()[0].progress.completed&&f.cv.practiceProgress(retail).stage===0&&f.cv.getView().routes.find(r=>r.id===retail).practicePolicy,"CV");const r=f.jobs.applyForNokJob(retail,100,"wp-job");assert(r.ok&&!f.state.getActivePosition()&&f.state.getWallet().balance===42,"apply");assert(f.jobs.acceptOffer(r.offer.offer_key).ok,"accept");});
  test("workplace access revoked before acceptance blocks workplace-only route",()=>{const f=workplaceFixture();completeWorkplace(f,f.a);const r=f.jobs.applyForNokJob(retail,100,"wp-job");f.setOptions([f.b]);assert(r.ok&&f.cv.workplaceHistory()[0].progress.completed&&!f.jobs.acceptOffer(r.offer.offer_key).ok,"recheck");});
  test("workplace receipt replay and conflicting context",()=>{const f=workplaceFixture(),q=f.cv.practiceQuote(retail,f.a);f.cv.submitPractice(q,"w","B");const before=snapshot(f);assert(f.cv.submitPractice(q,"w","B").replayed&&f.cv.submitPractice({...q,workplace:f.b},"w","B").reason==="PRACTICE_ATTEMPT_CONFLICT"&&snapshot(f)===before,"idempotent");});
  test("workplace history keeps original general receipts",()=>{const f=workplaceFixture();f.cv.submitPractice(f.cv.practiceQuote(retail),"g","B");nextPracticeDay(f);f.arrive(f.a);f.cv.submitPractice(f.cv.practiceQuote(retail,f.a),"w","B");assert(f.cv.practiceProgress(retail).stage===1&&f.cv.practiceProgress(retail,f.a).stage===1&&f.cal.getClock().cv_practice_receipts_v1.length===2,"legacy");});
  test("workplace course cannot award real employment or workday proof",()=>{const f=workplaceFixture(),before=JSON.stringify(f.state.getState());completeWorkplace(f,f.a);assert(JSON.stringify(f.state.getState())===before&&!f.state.getActivePosition()&&f.state.getWallet().balance===42&&!f.jobs.ensureNokStarterOffer().ok,"no fabricated employment");});

  function actualWorkplaceRegistry(){
    const f=workplaceFixture();
    f.window.HGBrands={all:[
      {id:f.a.brandId,name:f.a.brandName,sector:"retail",place_ids:[f.a.placeId]},
      {id:f.b.brandId,name:f.b.brandName,sector:"retail",place_ids:[f.b.placeId]},
      {id:"archive",name:"Arkiv",brand_type:"archive",sector:"retail",place_ids:[f.a.placeId]},
      {id:"industrial",name:"Annen bransje",sector:"industrial",place_ids:[f.a.placeId]}]};
    new Function("window",read("js/Civication/systems/civicationBrandAccess.js"))(f.window);
    return f;
  }
  test("actual BrandAccess has no candidates before unlock",()=>{const f=actualWorkplaceRegistry();assert(f.cv.workplaceOptions().length===0,"locked");});
  test("actual BrandAccess excludes locked irrelevant and archive employers",()=>{const f=actualWorkplaceRegistry();f.storage.setItem("visited_places",JSON.stringify([f.a.placeId]));const options=f.cv.workplaceOptions();assert(options.length===1&&options[0].brandId===f.a.brandId,"registry");});
  test("actual BrandAccess unlock enables place-bound quote",()=>{const f=actualWorkplaceRegistry();f.storage.setItem("visited_places",JSON.stringify([f.a.placeId]));assert(f.cv.practiceQuote(retail,f.a).ok,"quote");});
  test("actual BrandAccess revocation invalidates pending quote",()=>{const f=actualWorkplaceRegistry();f.storage.setItem("visited_places",JSON.stringify([f.a.placeId]));const q=f.cv.practiceQuote(retail,f.a);f.storage.setItem("visited_places","[]");const before=snapshot(f);assert(q.ok&&!f.cv.submitPractice(q,"revoked","B").ok&&snapshot(f)===before,"revoked");});

  function networkFixture(){
    const f=fixture(),doc={readyState:"loading",addEventListener(){}};
    const catalog=JSON.parse(read("data/Civication/npcs/naeringsliv.json"));
    const rows=catalog.npcs.map(n=>({...n,category:catalog.category}));
    f.window.CivicationNPCs={lookup:id=>rows.find(n=>n.id===id)||null};
    new Function("window","document","localStorage","Event",read("js/Civication/systems/day/dayNpcCharacterThreads.js"))(f.window,doc,f.storage,class Event{constructor(type){this.type=type;}});
    const threads=f.window.CivicationNpcCharacterThreads;
    return {...f,threads,rows};
  }
  function reaction(f,id,event="s1",name="Navn i gammel lagring"){
    return f.threads.updateCharacterThreadFromReaction({personId:id,personName:name,personType:"test",story_event_id:event,subject:"Arbeidsoppgave",title:"Tilbakemelding",line:"Neste arbeidssteg",trustDelta:1});
  }
  test("empty network does not turn catalog into contacts",()=>{const f=networkFixture(),before=snapshot(f);assert(f.cv.getView().network.contacts.length===0&&snapshot(f)===before,"empty");});
  test("actual character thread unlocks canonical professional contact",()=>{const f=networkFixture();reaction(f,"solveig_kollega");const before=snapshot(f),n=f.cv.getView().network.contacts[0];assert(n.id==="npc:solveig_kollega"&&n.name==="Solveig Andresen"&&n.title==="Operatør, samme linje"&&n.encounters===1&&n.kind==="fictional_npc"&&!n.referenceGranted&&snapshot(f)===before,"actual thread");});
  test("same story event cannot inflate contact encounters",()=>{const f=networkFixture();reaction(f,"solveig_kollega");reaction(f,"solveig_kollega");assert(f.cv.professionalNetwork().contacts[0].encounters===1,"replay");});
  test("different events update same professional contact",()=>{const f=networkFixture();reaction(f,"solveig_kollega");reaction(f,"solveig_kollega","s2");assert(f.cv.professionalNetwork().contacts.length===1&&f.cv.professionalNetwork().contacts[0].encounters===2,"same ID");});
  test("same display name is not canonical identity",()=>{const f=networkFixture();reaction(f,"unknown-id","s1","Solveig Andresen");assert(f.cv.professionalNetwork().contacts.length===0,"name matching forbidden");});
  test("history simulation and player identifiers not treated as professional NPC",()=>{const f=networkFixture();reaction(f,"hg-sim:edvard_munch");reaction(f,"player:example","s2");assert(f.cv.professionalNetwork().contacts.length===0,"identity separation");});
  test("role history without recorded encounter does not count",()=>{const f=networkFixture();f.storage.setItem("hg_civi_npc_character_threads_v1",JSON.stringify({characters:{inger_avdelingsleder:{id:"inger_avdelingsleder",appearances:0,beats:[],role_history:[{event_id:"r",from:"a",to:"b"}]}}}));assert(f.cv.professionalNetwork().contacts.length===0,"no meeting");});
  test("professional contacts not limited to active top-four threads",()=>{const f=networkFixture();for(const n of f.rows.slice(0,6))reaction(f,n.id);assert(f.cv.professionalNetwork().contacts.length===6,"all encountered");});
  test("professional contacts never grant offer or employment",()=>{const f=networkFixture();for(let i=0;i<6;i++)reaction(f,"inger_avdelingsleder","s"+i);const before=snapshot(f);assert(!f.jobs.applyForNokJob(retail,100,"contact").ok&&!f.jobs.ensureNokStarterOffer().ok&&!f.state.getActivePosition()&&f.cv.professionalNetwork().contacts[0].referenceGranted===false,"no gate");});
  test("missing catalog and malformed thread store fail without creating contacts",()=>{const f=networkFixture();reaction(f,"solveig_kollega");delete f.window.CivicationNPCs;assert(f.cv.professionalNetwork().contacts.length===0,"catalog");f.window.CivicationNpcCharacterThreads={getState:()=>{throw Error("unavailable");}};assert(!f.cv.professionalNetwork().ok&&f.cv.getView().ok,"isolated failure");});
  test("practice network records only completed attempts and no fictive person",()=>{const f=workplaceFixture();assert(f.cv.professionalNetwork().workplaces.length===0,"no mere access");f.cv.submitPractice(f.cv.practiceQuote(retail,f.a),"w","B");const before=snapshot(f),v=f.cv.professionalNetwork();assert(v.workplaces.length===1&&v.workplaces[0].brandId===f.a.brandId&&v.workplaces[0].passed===1&&v.workplaces[0].minutes===30&&v.contacts.length===0&&snapshot(f)===before,"practice");});
  test("practice network keeps separate sites after access changes",()=>{const f=workplaceFixture();f.cv.submitPractice(f.cv.practiceQuote(retail,f.a),"w","B");nextPracticeDay(f);f.arrive(f.b);f.cv.submitPractice(f.cv.practiceQuote(retail,f.b),"w2","B");f.setOptions([]);const v=f.cv.professionalNetwork();assert(v.workplaces.length===2&&v.workplaces.every(w=>w.passed===1)&&v.contacts.length===0,"historic sites");});
  return log;
}
const results=runSuite(p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8'),URLSearchParams); for(const r of results)console.log((r.ok?'PASS ':'FAIL ')+r.name+(r.error?' '+r.error:'')); if(results.some(r=>!r.ok))process.exitCode=1;
