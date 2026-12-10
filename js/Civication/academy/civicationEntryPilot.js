'use strict';
(function(root){
const catalog=[
  {
    "id": "retail_assistant_tariff_1",
    "title": "Ekspeditør / butikkmedarbeider",
    "scene": "En kunde har fått feil pris på en vare. Det er kø, og du har ikke myndighet til å endre prisen selv.",
    "actions": [
      [
        "check",
        "Kontroller vare, kvittering og oppgitt pris."
      ],
      [
        "explain",
        "Forklar rolig hva du har funnet og hva du kan gjøre."
      ],
      [
        "refer",
        "Be ansvarlig medarbeider avklare korrigeringen."
      ],
      [
        "guess",
        "Lov rabatt før du har avklart pris eller myndighet."
      ],
      [
        "ignore",
        "Be kunden gå uten å undersøke feilen."
      ]
    ],
    "order": [
      "check",
      "explain",
      "refer"
    ],
    "interview": [
      [
        "En kunde er irritert. Hva gjør du?",
        [
          "Lytter, avklarer problemet og forklarer neste steg.",
          "Lover en løsning jeg ikke har myndighet til."
        ],
        0
      ],
      [
        "Du oppdager et avvik i kassen. Hva gjør du?",
        [
          "Venter til neste uke.",
          "Varsler ansvarlig og følger registreringsrutinen."
        ],
        1
      ]
    ]
  },
  {
    "id": "cleaner_day_virke_2026",
    "title": "Renholder",
    "scene": "Du finner en våt inngang med risiko for at noen sklir. Du har ansvar for området og tilgang til ordinært renholdsutstyr.",
    "actions": [
      [
        "clean",
        "Rengjør etter den avtalte metoden."
      ],
      [
        "secure",
        "Sikre området og varsle om risikoen."
      ],
      [
        "inspect",
        "Kontroller at gulvet er trygt før området åpnes."
      ],
      [
        "rush",
        "Åpne området uten kontroll."
      ],
      [
        "mix",
        "Bruk tilfeldige rengjøringsmidler uten å sjekke rutinen."
      ]
    ],
    "order": [
      "secure",
      "clean",
      "inspect"
    ],
    "interview": [
      [
        "Du kjenner ikke rutinen for et nytt middel. Hva gjør du?",
        [
          "Spør ansvarlig og følg produktets instrukser.",
          "Prøver en sterkere blanding."
        ],
        0
      ],
      [
        "To oppgaver kolliderer. Hva gjør du?",
        [
          "Utsetter en sikkerhetskritisk oppgave uten å varsle.",
          "Prioriterer risiko og avklarer resten med ansvarlig."
        ],
        1
      ]
    ]
  },
  {
    "id": "warehouse_virke_2026",
    "title": "Lager- og driftsmedarbeider",
    "scene": "En leveranse stemmer ikke med følgeseddelen. Varene er ikke registrert på lageret ennå.",
    "actions": [
      [
        "record",
        "Registrer avviket og informer ansvarlig."
      ],
      [
        "count",
        "Sammenlign antall og vareidentitet med følgeseddelen."
      ],
      [
        "release",
        "Frigi bare kontrollerte varer etter avklaring."
      ],
      [
        "assume",
        "Registrer forventet antall uten kontroll."
      ],
      [
        "hide",
        "Legg til side avviket uten dokumentasjon."
      ]
    ],
    "order": [
      "count",
      "record",
      "release"
    ],
    "interview": [
      [
        "Du finner en skadet pakke. Hva gjør du?",
        [
          "Sender pakken videre uten merknad.",
          "Sikrer varen og melder avvik etter rutinen."
        ],
        1
      ],
      [
        "En oppgave krever utstyr du ikke er opplært i. Hva gjør du?",
        [
          "Ber om opplæring og avklaring før bruk.",
          "Bruker utstyret på egen hånd for å spare tid."
        ],
        0
      ]
    ]
  }
];
function createEntry(root){
 const key="career_entry_pilot_v1", version=1;
 const enabled=()=>new URLSearchParams(root.location?.search||"").get("civicationCVPilot")==="1";
 const lookup=id=>catalog.find(r=>r.id===id);
 const validOrder=(r,a)=>Array.isArray(a)&&a.length===3&&new Set(a).size===3&&[...a].every(v=>r.actions.some(x=>x[0]===v));
 const validInterview=(r,a)=>Array.isArray(a)&&a.length===r.interview.length&&[...a].every((v,i)=>Number.isInteger(v)&&v>=0&&v<r.interview[i][1].length);
 const practicePassed=(r,a)=>validOrder(r,a)&&a.every((v,i)=>v===r.order[i]);
 const interviewPassed=(r,a)=>validInterview(r,a)&&a.every((v,i)=>v===r.interview[i][2]);
 function rows(state){
  const raw=state?.[key];if(raw===undefined)return [];
  if(!Array.isArray(raw)||raw.length>catalog.length||new Set(raw.map(x=>x?.jobId)).size!==raw.length||raw.some(x=>{const r=lookup(x?.jobId);return !r||x.version!==version||!validOrder(r,x.order)||(x.interview!==null&&(!practicePassed(r,x.order)||!validInterview(r,x.interview)));}))return null;
  return raw;
 }
 function result(state,id){
  const r=lookup(id),entries=rows(state);if(!r||!entries)return {ok:false,reason:"INVALID_STATE"};
  const row=entries.find(x=>x.jobId===id),p=!!row&&practicePassed(r,row.order),i=p&&interviewPassed(r,row.interview);
  return {ok:true,practicePassed:p,interviewPassed:i,passed:p&&i};
 }
 function write(id,stage,answers){
  if(!enabled())return {ok:false,reason:"PILOT_DISABLED"};
  const r=lookup(id),host=root.CivicationState;
  if(!r||!host?.getState||!host?.setState)return {ok:false,reason:"NOT_READY"};
  try{
   const state=host.getState(),existing=rows(state);
   if(!existing)return {ok:false,reason:"INVALID_STATE"};
   const old=existing.find(x=>x.jobId===id),before=result(state,id);
   if(stage==="practice"&&!validOrder(r,answers)||stage==="interview"&&!validInterview(r,answers))return {ok:false,reason:"INVALID_ANSWERS"};
   if(stage==="interview"&&!before.practicePassed)return {ok:false,reason:"PRACTICE_REQUIRED"};
   if(before.passed||stage==="practice"&&before.practicePassed)return {...before,replayed:true};
   const next=stage==="practice"?{jobId:id,version,order:[...answers],interview:null}:{...old,interview:[...answers]};
   host.setState({[key]:[...existing.filter(x=>x.jobId!==id),next]});
   const saved=rows(host.getState());
   if(!saved||JSON.stringify(saved.find(x=>x.jobId===id))!==JSON.stringify(next))return {ok:false,reason:"SAVE_NOT_CONFIRMED"};
   return result(host.getState(),id);
  }catch{return {ok:false,reason:"SAVE_FAILED"};}
 }
 return {enabled,result,submitPractice:(id,a)=>write(id,"practice",a),submitInterview:(id,a)=>write(id,"interview",a),passed:(state,id)=>enabled()&&result(state,id).passed===true};
}
function install(root,api){
 if(!api.enabled())return;
 const d=root.document,anchor=d?.getElementById("civiLifestorySection");if(!anchor||d.getElementById("civiEntryPilot"))return;
 const el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const section=el("section"),toggle=el("button","Arbeidsprøver og jobbintervju"),panel=el("div"),status=el("p"),content=el("div");
 section.id="civiEntryPilot";panel.id="civiEntryPilotContent";panel.hidden=true;toggle.type="button";toggle.className="civi-btn";toggle.setAttribute("aria-controls",panel.id);toggle.setAttribute("aria-expanded","false");status.setAttribute("aria-live","polite");
 panel.append(content,status);section.append(toggle,panel);anchor.append(section);
 const select=el("select");select.setAttribute("aria-label","Velg stilling");for(const r of catalog){const o=el("option",r.title);o.value=r.id;select.append(o);}
 panel.insertBefore(select,content);
 let busy=false;
 function render(){
  const r=catalog.find(x=>x.id===select.value)||catalog[0],state=root.CivicationState?.getState?.(),v=api.result(state,r.id);content.replaceChildren();
  content.append(el("h3",r.title),el("p","Spilløvelse, ikke formell autorisasjon. Arbeidsprøven og det simulerte intervjuet kan åpne en alternativ søknadsvei."));
  if(!root.CivicationState||!v.ok){content.append(el("p","Spilltilstanden kan ikke leses."));return;}
  const button=(t,fn)=>{const b=el("button",t);b.type="button";b.className="civi-btn";b.addEventListener("click",fn);return b;};
  if(!v.practicePassed){
   content.append(el("h4","Arbeidsprøve"),el("p",r.scene),el("p","Velg tre handlinger i riktig arbeidsrekkefølge."));
   const chosen=[],list=el("ol"),choices=el("div");content.append(list,choices);
   const send=button("Lever arbeidsprøven",()=>{if(chosen.length!==3)return;const a=api.submitPractice(r.id,chosen);status.textContent=a.ok?(a.practicePassed?"Arbeidsprøve bestått.":"Prøv igjen: vurder risiko, kontroll og ansvar i riktig rekkefølge."):"Ikke lagret: "+a.reason;render();});send.disabled=true;
   const buttons=r.actions.map(([id,label])=>{const b=button(label,()=>{if(chosen.length>=3||chosen.includes(id))return;chosen.push(id);list.append(el("li",label));b.disabled=true;send.disabled=chosen.length!==3;});choices.append(b);return b;});
   content.append(button("Start rekkefølgen på nytt",()=>{chosen.length=0;list.replaceChildren();buttons.forEach(b=>b.disabled=false);send.disabled=true;}),send);
  }else if(!v.interviewPassed){
   content.append(el("p","Arbeidsprøve bestått."),el("h4","Simulert jobbintervju"));
   const f=el("form");r.interview.forEach(([q,opts],i)=>{const field=el("fieldset");field.append(el("legend",q));opts.forEach((t,j)=>{const label=el("label"),input=el("input");input.type="radio";input.name="entry-"+i;input.value=String(j);input.required=true;label.append(input,d.createTextNode(" "+t));field.append(label,el("br"));});f.append(field);});
   const send=el("button","Lever intervju");send.type="submit";send.className="civi-btn";f.append(send);f.addEventListener("submit",e=>{e.preventDefault();const a=r.interview.map((_,i)=>f.querySelector('input[name="entry-'+i+'"]:checked')?.value);if(a.some(x=>x===undefined))return;const res=api.submitInterview(r.id,a.map(Number));status.textContent=res.ok?(res.passed?"Begge vurderinger bestått.":"Intervju ikke bestått. Vurder ansvar og sikkerhet i svarene."):"Ikke lagret: "+res.reason;render();});content.append(f);
  }else{
   content.append(el("p","Arbeidsprøve og intervju bestått. Resultatene er registrert i spilltilstanden."));
   const route=root.CivicationCVPilot?.getView?.()?.routes?.find(x=>x.id===r.id);
   if(!route?.entryCanApply){content.append(el("p","Søknad ikke tilgjengelig nå. Kroneøkonomi, øvrige jobbvilkår og ledig spillerstatus må være oppfylt."));return;}
   for(const percent of route.percents)content.append(button("Søk – "+percent+" %",()=>{if(busy)return;busy=true;try{const jobs=root.CivicationJobs,id=jobs?.createNokApplicationRequest?.();const a=id?jobs.applyForNokJob(r.id,percent,id):null;status.textContent=a?.ok?"Søknad registrert. Se eksisterende jobbtilbud.":"Søknad ikke godkjent: "+(a?.reason||"ikke tilgjengelig");}catch{status.textContent="Søknaden kunne ikke bekreftes. Kontroller jobbtilbud.";}finally{busy=false;render();}}));
  }
 }
 toggle.addEventListener("click",()=>{panel.hidden=!panel.hidden;toggle.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)render();});select.addEventListener("change",render);
 root.addEventListener("civi:booted",()=>{if(!panel.hidden&&!busy)render();});
}
if(typeof module!=='undefined'&&module.exports){module.exports={createEntry};}else{const api=createEntry(root);root.CivicationEntryPilot=api;install(root,api);}
})(typeof window!=='undefined'?window:globalThis);
