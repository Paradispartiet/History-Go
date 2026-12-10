'use strict';
// Read-only CV projection and explicit experience application pilot. Existing state and jobs remain owners.
(function(root){
function createCV(root){
  const rec=x=>x&&typeof x==="object"&&!Array.isArray(x)?x:{};
  const str=x=>typeof x==="string"?x.trim().slice(0,240):"";
  const read=(key,fallback)=>{try{const raw=root.localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}catch{return fallback;}};
  const history=()=>{const rows=read("hg_job_history_v1",[]);return Array.isArray(rows)?rows.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[];};
  const jobView=(x,active)=>({title:str(x.title),employer:str(x.brand_name),careerId:str(x.career_id),started:str(x.achieved_at),ended:active?"":str(x.ended_at),status:active?"active":"ended"});
  const enabled=()=>new URLSearchParams(root.location?.search||"").get("civicationCVPilot")==="1";
  const routes=[
    {jobId:"retail_assistant_tariff_1",title:"Ekspeditør / butikkmedarbeider",threshold:5,roles:[{id:"naer_ekspeditor",min:7}]},
    {jobId:"cleaner_day_virke_2026",title:"Renholder",threshold:8,roles:[{id:"naer_renholder",min:7}]},
    {jobId:"warehouse_virke_2026",title:"Lager- og driftsmedarbeider",threshold:10,roles:[{id:"naer_lager_og_driftsmedarbeider",min:7},{id:"naer_arbeider",min:8}]}
  ];
  function evidence(state,requirement){
    const e=rec(rec(state.job_learning_progress)[requirement.id]);
    const ids=Array.isArray(e.counted_mail_ids)?[...new Set(e.counted_mail_ids.filter(x=>typeof x==="string"&&x.trim()))]:[];
    return e.mastered===true&&Number.isSafeInteger(e.steps)&&e.steps>=requirement.min&&ids.length>=requirement.min;
  }
  function experienceRoute(state,offer){
    const route=routes.find(r=>r.jobId===offer?.nok_job_id&&r.title===offer?.title&&r.threshold===offer?.threshold&&offer?.career_id==="naeringsliv");
    if(!route||!state||!root.CivicationJobLearningRuntime)return false;
    return route.roles.some(r=>evidence(state,r));
  }
  // Only an explicit application to an existing direct-policy role may use the pilot.
  function allowsAlternative(state,offer,qualifies){
    if(!enabled()||typeof offer?.nok_application_id!=="string"||!offer.nok_application_id.trim()||offer.nok_application_id.length>128||!routes.some(r=>r.jobId===offer?.nok_job_id&&r.title===offer?.title&&r.threshold===offer?.threshold&&offer?.career_id==="naeringsliv")||!qualifies)return false;
    try{
      const badge=Array.isArray(root.BADGES)?root.BADGES.find(x=>x?.id==="naeringsliv"):null;
      if(!badge||badge.career_contract_overlay!=="data/Civication/badgeCareerContracts/naeringsliv.json"||badge.career_contract_overlay_error)return false;
      const tier=Array.isArray(badge.tiers)?badge.tiers.find(x=>x?.label===offer.title&&x.threshold===offer.threshold):null;
      const contract=tier?.career_unlock||tier?.career_offer;
      if(contract?.policy!=="direct"||contract.title!==offer.title)return false;
      const gate=root.evaluateCareerOfferPolicy?.(offer);
      return gate?.ok===true&&gate.policy==="direct";
    }catch{return false;}
  }
  function allowsExperience(state,offer){return allowsAlternative(state,offer,experienceRoute(state,offer));}
  function allowsEntry(state,offer){return allowsAlternative(state,offer,root.CivicationEntryPilot?.passed?.(state,offer?.nok_job_id)===true);}
  function allowsReference(state,offer){return allowsAlternative(state,offer,root.CivicationWorkPortfolio?.referenceRoute?.(state,offer)===true);}
  function getView(){
    const host=root.CivicationState;
    if(typeof host?.getState!=="function"||typeof host?.getActivePosition!=="function")return {ok:false,reason:"state_unavailable"};
    try{
      const state=rec(host.getState()),active=host.getActivePosition();
      const skills=root.CivicationSkills?.getViewModel?.(state);
      const learning=root.CivicationJobLearningRuntime?.getCareerLearningSignals?.(state,active);
      const merits=rec(read("merits_by_category",{})),quiz=rec(read("quiz_progress",{}));
      const knowledge=Array.from(new Set([...Object.keys(merits),...Object.keys(quiz)])).sort().map(id=>{
        const p=merits[id]?.points,q=quiz[id]?.completed;
        return {id:str(id),points:typeof p==="number"&&Number.isFinite(p)&&p>=0?p:null,completed:Array.isArray(q)?new Set(q.filter(x=>typeof x==="string"&&x.trim())).size:null};
      }).filter(x=>x.id&&(x.points!==null||x.completed!==null));
      const jobs=[...(active&&typeof active==="object"?[jobView(active,true)]:[]),...history().map(x=>jobView(x,false))].filter(x=>x.title);
      const progress=Object.entries(rec(state.job_learning_progress)).map(([id,e])=>({id:str(id),steps:Number.isSafeInteger(e?.steps)&&e.steps>=0?e.steps:null,mastered:e?.mastered===true,documented:Array.isArray(e?.counted_mail_ids)?new Set(e.counted_mail_ids.filter(x=>typeof x==="string"&&x.trim())).size:null})).filter(x=>x.id&&x.steps!==null);
      const practice=Array.isArray(state.academy_practice_v1)&&state.academy_practice_v1.length===1?state.academy_practice_v1[0]:null;
      const academy=practice?.version==="12.0.0-prototype"&&practice.moduleId==="MOD-0001"&&Array.isArray(practice.attempts)?{moduleId:practice.moduleId,attempts:practice.attempts.filter(x=>typeof x?.id==="string"&&Array.isArray(x.answers)&&x.answers.length===3&&[...x.answers].every(a=>["A","B","C","D"].includes(a))).length,practiceOnly:true}:null;
      const nok=host.getWallet?.()?.nok_v1;
      const available=nok?.active===true&&nok.version===1?root.CivicationNokBudget?.getSalaryJobs?.(nok.config)||[]:[];
      const routeViews=routes.map(r=>{
        const job=available.find(j=>j.id===r.jobId&&j.roleTitle===r.title&&j.careerId==="naeringsliv"&&j.minimumOfferThreshold===r.threshold);
        const offer={career_id:"naeringsliv",title:r.title,threshold:r.threshold,nok_job_id:r.jobId,nok_application_id:"cv-preview"};
        const exp=experienceRoute(state,offer),allowed=allowsExperience(state,offer),entry=root.CivicationEntryPilot?.result?.(state,r.jobId),entryAllowed=allowsEntry(state,offer),referenceAllowed=allowsReference(state,offer);
        let gate=null;try{gate=root.CivicationJobEligibilityRuntime?.getJobOfferEligibility?.(state,offer,{active:null});}catch{}
        const points=merits.naeringsliv?.points;
        return {id:r.jobId,title:r.title,threshold:r.threshold,experience:exp,experiencePolicy:allowed,referenceEligible:referenceAllowed,referenceCanApply:!!job&&!active&&!state.career?.activeJob&&referenceAllowed&&gate?.eligible===true,entryPassed:entry?.passed===true,entryPracticePassed:entry?.practicePassed===true,entryCanApply:!!job&&!active&&!state.career?.activeJob&&entryAllowed&&gate?.eligible===true,quizReady:typeof points==="number"&&Number.isFinite(points)&&points>=r.threshold,canApply:!!job&&!active&&!state.career?.activeJob&&allowed&&gate?.eligible===true,percents:job?(job.offerEmploymentPercents||[job.offerEmploymentPercent]).filter(x=>typeof x==="number"&&x>0&&x<=100):[]};
      });
      return {ok:true,jobs,knowledge,portfolio:root.CivicationWorkPortfolio?.view?.(state,active)||null,skills:Array.isArray(skills?.skills)?skills.skills.filter(s=>s.measured===true&&typeof s.score==="number"&&Number.isFinite(s.score)).map(s=>({id:str(s.id),label:str(s.label),score:s.score})):[],learning:progress,transferable:Array.isArray(learning?.unlockedSkills)?learning.unlockedSkills.map(str).filter(Boolean):[],academy,routes:routeViews};
    }catch{return {ok:false,reason:"state_unavailable"};}
  }
  return {enabled,getView,allowsExperience,allowsEntry,allowsReference,experienceRoute};
}
function install(root,api){
  if(!api.enabled())return;
  const d=root.document,anchor=d?.getElementById("civiLifestorySection");
  if(!anchor||d.getElementById("civiCVPilot"))return;
  const el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
  const section=el("section");section.id="civiCVPilot";
  const toggle=el("button","Min CV – karrierepilot");toggle.type="button";toggle.className="civi-btn";toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-controls","civiCVPilotContent");
  const panel=el("div");panel.id="civiCVPilotContent";panel.hidden=true;
  const content=el("div"),status=el("p");status.setAttribute("aria-live","polite");
  panel.append(content,status);section.append(toggle,panel);anchor.append(section);
  let submitting=false;
  function render(){
    const v=api.getView();content.replaceChildren();
    content.append(el("h3","Min CV"),el("p","Spillkompetanse fra eksisterende registre. Øvingsprøver er ikke sertifikater. Ingen personlige opplysninger sendes ut av spillet fra denne flaten."));
    if(!v.ok){content.append(el("p","Spilltilstanden er ikke tilgjengelig ennå."));return;}
    function group(title,items,empty){content.append(el("h4",title));if(!items.length){content.append(el("p",empty));return;}const list=el("ul");for(const item of items)list.append(el("li",item));content.append(list);}
    group("Arbeidshistorikk",v.jobs.map(j=>[j.title,j.employer,j.status==="active"?"Aktiv":"Avsluttet",j.started,j.ended].filter(Boolean).join(" · ")),"Ingen registrerte stillinger.");
    group("Arbeidsforholdsbevis",v.portfolio?.ok?v.portfolio.attestations.map(a=>[a.title,a.employerName||"Arbeidsgiver ikke navngitt",a.days.length?a.days.length+" dokumenterte arbeidsdager":"Ingen arbeidsdager registrert i denne piloten",a.referenceEligible?"Grunnlag for spillreferanse (ikke signert attest)":"",a.active?"Aktiv":"Avsluttet"].filter(Boolean).join(" · ")):[],"Ingen arbeidsforholdsbevis tilgjengelig.");
    group("History Go – kunnskap",v.knowledge.map(k=>k.id+" · "+(k.points===null?"meritter ukjent":k.points+" meritter")+" · "+(k.completed===null?"quiz ukjent":k.completed+" quiz")),"Ingen registrert kunnskapsprogresjon.");
    group("Praktiske ferdigheter",v.skills.map(s=>s.label+": "+s.score+"/100"),"Ingen målte ferdigheter ennå.");
    group("Jobblæring",v.learning.map(x=>x.id+" · "+x.steps+" læringssteg"+(x.mastered?" · registrert mestret":"")+(x.documented===null?"":" · "+x.documented+" dokumenterte jobbmailer")),"Ingen registrert jobblæring.");
    group("Overførbar kompetanse",v.transferable,"Ingen registrert overførbar kompetanse.");
    group("Samfunnsakademiet",v.academy?[v.academy.moduleId+" · "+v.academy.attempts+" øvingsforsøk (ikke sertifikat)"]:[],"Ingen registrert akademiøving.");
    content.append(el("h4","Alternative karriereveier"),el("p","Prøveordning: søk med dokumentert jobblæring eller bestått arbeidsprøve og simulert intervju. Alle øvrige jobbkrav gjelder."));
    for(const r of v.routes){
      const block=el("div");block.append(el("h5",r.title),el("p","Quizvei: "+(r.quizReady?"merittgrense oppfylt":"merittgrense ikke bekreftet")+". Erfaringsvei: "+(r.experience?"dokumentert rollemestring":"relevant dokumentasjon mangler")+"."));
      block.append(el("p","Inngangsvei: "+(r.entryPassed?"arbeidsprøve og intervju bestått":r.entryPracticePassed?"arbeidsprøve bestått, intervju gjenstår":"arbeidsprøve og intervju gjenstår")+". Åpne Arbeidsprøver og jobbintervju i Min dag."));
      block.append(el("p","Arbeidsforholdsvei: "+(r.referenceEligible?"dokumentert tidligere arbeidsforhold":"relevant bevis mangler")+". "));
      if(r.experience&&!r.canApply)block.append(el("p","Søknad ikke tilgjengelig nå: kontroller jobbstatus, kroneøkonomi og øvrige jobbvilkår."));
      if(r.canApply||r.referenceCanApply)for(const percent of r.percents){
        const button=el("button",(r.canApply?"Søk med jobblæring – ":"Søk med arbeidsforholdsbevis – ")+percent+" %");button.type="button";button.className="civi-btn";
        button.addEventListener("click",()=>{
          if(submitting)return;
          const jobs=root.CivicationJobs;let id;
          try{id=jobs?.createNokApplicationRequest?.();}catch{}
          if(!id||typeof jobs?.applyForNokJob!=="function"){status.textContent="Søknadssystemet er ikke tilgjengelig.";return;}
          submitting=true;button.disabled=true;
          try{const result=jobs.applyForNokJob(r.id,percent,id);status.textContent=result?.ok?"Søknad registrert. Se eksisterende jobbtilbud.":("Søknaden ble ikke godkjent: "+(result?.reason||"ukjent feil"));}
          catch{status.textContent="Søknaden kunne ikke bekreftes. Kontroller jobbtilbud før nytt forsøk.";}
          finally{submitting=false;render();}
        });block.append(button);
      }
      content.append(block);
    }
  }
  toggle.addEventListener("click",()=>{panel.hidden=!panel.hidden;toggle.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)render();});
  for(const name of ["civi:booted","civi:dataReady","updateProfile"])root.addEventListener(name,()=>{if(!panel.hidden&&!submitting)render();});
}
if(typeof module!=='undefined'&&module.exports){module.exports={createCV};}else{const api=createCV(root);root.CivicationCVPilot=api;install(root,api);}
})(typeof window!=='undefined'?window:globalThis);
