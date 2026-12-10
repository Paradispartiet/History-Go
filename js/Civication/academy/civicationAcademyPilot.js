'use strict';
// Fase 13: eksplisitt opt-in, lokal øving. Ikke autoritativ sertifisering.
(function(root){
const lesson={
  "version": "12.0.0-prototype",
  "id": "MOD-0001",
  "modelId": "SAM-0001",
  "title": "Bærekraft som generasjonsrettferdighet",
  "goal": "Forklar idégrunnlaget; avgrens problemet; begrunn én evalueringsindikator for bærekraft som generasjonsrettferdighet.",
  "problem": "Hvordan ivareta dagens behov uten å undergrave fremtidige generasjoners livsvilkår?",
  "core": "Rettferdighet innenfor og mellom generasjoner, solidaritet og økologiske grenser vurderes sammen.",
  "development": "Langhelles artikler fra 1999 og 2000 om bærekraftens etikk og sosial rettferdighet.",
  "solution": "Normativ konsekvensanalyse: kartlegg hvem som får nytte, hvem som bærer kostnader og hvilke naturgrenser som berøres.",
  "evidence": "To fagartikler; normativ argumentasjon, ikke målt reformeffekt.",
  "indicators": "Fordelingsvirkninger over tid; naturbelastning; eksplisitte antakelser om fremtidige behov.",
  "sourceIds": [
    "PUB-0001",
    "PUB-0002",
    "RES-0001"
  ],
  "questions": [
    {
      "id": "TEST-0001",
      "question": "Hvilken modell er i biblioteket primært knyttet til følgende problem? Hvordan ivareta dagens behov uten å undergrave fremtidige generasjoners livsvilkår?",
      "options": [
        "Empati og økologisk ansvar",
        "Bærekraft som generasjonsrettferdighet",
        "Naturgoder og biologisk mangfold",
        "Økosystemenes stoffkretsløp"
      ],
      "correct": "B",
      "explanation": "Bærekraft som generasjonsrettferdighet: Rettferdighet innenfor og mellom generasjoner, solidaritet og økologiske grenser vurderes sammen."
    },
    {
      "id": "TEST-0002",
      "question": "Hvilken fremgangsmåte er knyttet til «Bærekraft som generasjonsrettferdighet» i katalogen?",
      "options": [
        "Utform etiske drøftinger som synliggjør berørte menneskers perspektiver og økologiske konsekvenser.",
        "Normativ konsekvensanalyse: kartlegg hvem som får nytte, hvem som bærer kostnader og hvilke naturgrenser som berøres.",
        "Kartlegg konkrete miljøproblemer, vurder tiltak og følg opp ansvarlige aktører med åpen dokumentasjon.",
        "Kartlegg årsaker og test restaurering med kontrollområder og overvåking."
      ],
      "correct": "B",
      "explanation": "Fremgangsmåten følger modellens idégrunnlag: Rettferdighet innenfor og mellom generasjoner, solidaritet og økologiske grenser vurderes sammen."
    },
    {
      "id": "TEST-0003",
      "question": "Hvilket indikatorsett er foreslått spesielt for «Bærekraft som generasjonsrettferdighet»?",
      "options": [
        "Fordelingsvirkninger over tid; naturbelastning; eksplisitte antakelser om fremtidige behov.",
        "Bredde i vurderte perspektiver; eksplisitt begrunnelse av verdikonflikter; naturkonsekvenser.",
        "Scenariointervaller; følsomhet for antakelser; etterprøving mot observerte data.",
        "Naturtilstand; arealendring; forståelse før og etter formidling."
      ],
      "correct": "A",
      "explanation": "Dette er modellens foreslåtte indikatorer, ikke dokumentert effekt. Erfaringsgrunnlag: To fagartikler; normativ argumentasjon, ikke målt reformeffekt."
    }
  ]
};
function createPractice(lesson,host) {
  const key="academy_practice_v1";
  const fail=reason=>({ok:false,reason});
  const validAnswers=a=>Array.isArray(a)&&a.length===lesson.questions.length&&[...a].every(x=>["A","B","C","D"].includes(x));
  const validId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
  function read(){
    if(typeof host?.getState!=="function"||typeof host?.setState!=="function")return fail("HOST_NOT_READY");
    try{
      const raw=host.getState()[key];
      if(raw===undefined)return {ok:true,attempts:[]};
      if(!Array.isArray(raw)||raw.length!==1||raw[0]?.version!==lesson.version||raw[0]?.moduleId!==lesson.id||!Array.isArray(raw[0]?.attempts))return fail("VERSION_OR_STATE");
      const rows=raw[0].attempts;
      if(rows.length>100||rows.some(a=>!validId(a?.id)||!validAnswers(a?.answers))||new Set(rows.map(a=>a.id)).size!==rows.length)return fail("VERSION_OR_STATE");
      return {ok:true,attempts:rows.map(a=>({id:a.id,answers:[...a.answers]}))};
    }catch{return fail("STORAGE_UNAVAILABLE");}
  }
  function grade(answers){
    const feedback=lesson.questions.map((q,i)=>({id:q.id,correct:answers[i]===q.correct,explanation:q.explanation}));
    const score=feedback.filter(x=>x.correct).length;
    return {score,total:lesson.questions.length,passed:score>=2,feedback};
  }
  function progress(){
    const r=read();if(!r.ok)return r;
    const last=r.attempts[r.attempts.length-1];
    return {ok:true,attemptCount:r.attempts.length,latest:last?grade(last.answers):null,practiceOnly:true};
  }
  function submit(id,answers){
    if(!validId(id)||!validAnswers(answers))return fail("INVALID_ATTEMPT");
    const r=read();if(!r.ok)return r;
    const old=r.attempts.find(x=>x.id===id);
    if(old)return old.answers.every((x,i)=>x===answers[i])?{ok:true,replayed:true,...grade(old.answers)}:fail("ATTEMPT_CONFLICT");
    if(r.attempts.length>=100)return fail("PRACTICE_LIMIT");
    try {
      host.setState({[key]:[{version:lesson.version,moduleId:lesson.id,attempts:[...r.attempts,{id,answers:[...answers]}]}]});
      const saved=read();
      if(!saved.ok||!saved.attempts.some(a=>a.id===id&&a.answers.every((x,i)=>x===answers[i])))return fail("SAVE_NOT_CONFIRMED");
    }catch{return fail("STORAGE_UNAVAILABLE");}
    return {ok:true,replayed:false,...grade(answers)};
  }
  return {progress,submit};
}
function installPilot(root,lesson,createPractice){
  if(new URLSearchParams(root.location.search).get("civicationAcademyPilot")!=="1")return;
  const d=root.document,anchor=d.getElementById("civiLifestorySection");
  if(!anchor||d.getElementById("civiAcademyPilot"))return;
  const el=(tag,text)=>{const n=d.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const section=el("section");section.id="civiAcademyPilot";section.setAttribute("aria-label","Samfunnsakademiet – øvingspilot");
  const toggle=el("button","Samfunnsakademiet – øvingspilot");toggle.type="button";toggle.className="civi-btn";toggle.setAttribute("aria-expanded","false");toggle.setAttribute("aria-controls","civiAcademyPilotContent");
  const content=el("div");content.id="civiAcademyPilotContent";content.hidden=true;
  section.append(toggle,content);anchor.append(section);
  const heading=el("h3",lesson.title),note=el("p","Lokal øving. Ingen spilltid, penger, samlekort, skillpoeng eller formell sertifisering endres. Resultatet kan ikke gi yrkesadgang.");
  const status=el("p");status.setAttribute("aria-live","polite");
  const form=el("form"),feedback=el("div");feedback.setAttribute("aria-live","polite");
  const send=el("button","Lever øvingsprøven");send.type="submit";send.className="civi-btn";
  const retry=el("button","Nytt forsøk");retry.type="button";retry.className="civi-btn";retry.hidden=true;
  content.append(heading,note,status);
  for(const [label,value] of [["Læringsmål",lesson.goal],["Problem",lesson.problem],["Idégrunnlag",lesson.core],["Faglig utvikling",lesson.development],["Løsningsmodell",lesson.solution],["Erfaringsgrunnlag",lesson.evidence],["Indikatorer",lesson.indicators],["Registerreferanser",lesson.sourceIds.join(", ")]])content.append(el("h4",label),el("p",value));
  content.append(form,feedback);
  for(const [i,q] of lesson.questions.entries()){
    const field=el("fieldset");field.append(el("legend",q.question));
    for(const [j,option] of q.options.entries()){
      const label=el("label"),radio=el("input");radio.type="radio";radio.name="civi-academy-q"+i;radio.value="ABCD"[j];radio.required=true;label.append(radio,d.createTextNode(" "+option));field.append(label,el("br"));
    }
    form.append(field);
  }
  form.append(send,retry);
  let attemptId=null,completed=false,busy=false;
  function service(){return createPractice(lesson,root.CivicationState);}
  function refresh(){
    const p=service().progress();
    status.textContent=!p.ok?"Øvingslagring er ikke tilgjengelig. Prøv igjen når Civication er lastet.":p.latest?"Siste øvingsresultat: "+p.latest.score+"/"+p.latest.total+"; "+p.attemptCount+" forsøk.":"Ingen tidligere øvingsforsøk.";
    send.disabled=completed||!p.ok;
  }
  toggle.addEventListener("click",()=>{content.hidden=!content.hidden;toggle.setAttribute("aria-expanded",String(!content.hidden));if(!content.hidden)refresh();});
  root.addEventListener("civi:booted",()=>{if(!content.hidden)refresh();});
  form.addEventListener("submit",event=>{
    event.preventDefault();if(busy||completed)return;
    const answers=lesson.questions.map((_,i)=>form.querySelector('input[name="civi-academy-q'+i+'"]:checked')?.value);
    if(answers.some(x=>!x))return;
    if(!attemptId){if(typeof root.crypto?.randomUUID!=="function"){feedback.textContent="Sikker forsøks-ID er ikke tilgjengelig.";return;}attemptId=root.crypto.randomUUID();}
    busy=true;send.disabled=true;
    try{
      const result=service().submit(attemptId,answers);
      feedback.replaceChildren();
      if(!result.ok){feedback.textContent="Prøven ble ikke bekreftet: "+result.reason;retry.hidden=false;return;}
      completed=true;retry.hidden=false;
      feedback.append(el("p",result.score+"/"+result.total+" riktige – "+(result.passed?"bestått øvingsprøve":"øv videre")));
      for(const f of result.feedback)feedback.append(el("p",(f.correct?"Riktig: ":"Ikke riktig: ")+f.explanation));
    }finally{busy=false;refresh();}
  });
  retry.addEventListener("click",()=>{form.reset();feedback.replaceChildren();completed=false;attemptId=null;retry.hidden=true;refresh();});
}
if(typeof module!=='undefined'&&module.exports){module.exports={lesson,createPractice};}else{installPilot(root,lesson,createPractice);}
})(typeof window!=='undefined'?window:globalThis);
