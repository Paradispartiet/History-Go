'use strict';
// Read-only CV projection and explicit experience application pilot. Existing state and jobs remain owners.
(function(root){
function createCV(root){
  const rec=x=>x&&typeof x==="object"&&!Array.isArray(x)?x:{};
  const str=x=>typeof x==="string"?x.trim().slice(0,240):"";
  const read=(key,fallback)=>{try{const raw=root.localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw);}catch{return fallback;}};
  const history=()=>{const rows=read("hg_job_history_v1",[]);return Array.isArray(rows)?rows.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[];};
  const gameDay=value=>{
    if(!Number.isSafeInteger(value?.dayIndex)||value.dayIndex<1||typeof value.dateISO!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value.dateISO))return null;
    const date=new Date(value.dateISO+"T00:00:00.000Z");
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value.dateISO?{dayIndex:value.dayIndex,dateISO:value.dateISO}:null;
  };
  const jobView=(x,active)=>{
    const startedGameDay=gameDay(x.started_game_day),endedGameDay=active?null:gameDay(x.ended_game_day);
    const validEnd=endedGameDay&&startedGameDay&&(endedGameDay.dayIndex<startedGameDay.dayIndex||endedGameDay.dateISO<startedGameDay.dateISO)?null:endedGameDay;
    return {title:str(x.title),employer:str(x.brand_name),careerId:str(x.career_id),started:str(x.achieved_at),ended:active?"":str(x.ended_at),
      startedGameDay,endedGameDay:validEnd,status:active?"active":"ended"};
  };
  const enabled=()=>new URLSearchParams(root.location?.search||"").get("civicationCVPilot")==="1";
  const routes=[
    {jobId:"retail_assistant_tariff_1",title:"Ekspeditør / butikkmedarbeider",threshold:5,roles:[{id:"naer_ekspeditor",min:7}]},
    {jobId:"cleaner_day_virke_2026",title:"Renholder",threshold:8,roles:[{id:"naer_renholder",min:7}]},
    {jobId:"warehouse_virke_2026",title:"Lager- og driftsmedarbeider",threshold:10,roles:[{id:"naer_lager_og_driftsmedarbeider",min:7},{id:"naer_arbeider",min:8}]}
  ];

  // Local opt-in work sample, not a professional credential.
  const samples={
  "retail_assistant_tariff_1": [
    [
      "Grunnforståelse",
      [
        [
          "En kunde spør etter en vare du ikke kjenner. Hva gjør du?",
          [
            "Gjetter plasseringen",
            "Undersøker vareinformasjon eller spør en kollega",
            "Avviser kunden"
          ],
          1,
          "Kontroller informasjon før du svarer."
        ],
        [
          "Hylleprisen og kasseprisen er ulike. Hva gjør du?",
          [
            "Overser forskjellen",
            "Endrer alle priser selv",
            "Kontrollerer pris og følger butikkens avviksrutine"
          ],
          2,
          "Avklar prisavvik med ansvarlig rutine."
        ],
        [
          "En vare er skadet. Hva gjør du?",
          [
            "Tar den ut av salg og melder fra etter rutinen",
            "Lar den stå",
            "Skjuler skaden"
          ],
          0,
          "Skadet vare håndteres etter rutinen."
        ]
      ]
    ],
    [
      "Situasjonsprøve",
      [
        [
          "To kunder trenger hjelp samtidig. Hva gjør du?",
          [
            "Ignorerer den første",
            "Bekrefter begge og avklarer rekkefølgen",
            "Avslutter begge samtaler"
          ],
          1,
          "Synliggjør køen og avklar forventninger."
        ],
        [
          "En kunde ønsker retur, men du er usikker på vilkårene.",
          [
            "Kontrollerer vilkårene og spør ansvarlig ved tvil",
            "Lover alltid kontant refusjon",
            "Avslår uten å undersøke"
          ],
          0,
          "Retur håndteres etter vilkår og fullmakt."
        ],
        [
          "En bestilling er uavklart ved vaktskifte.",
          [
            "Venter en uke",
            "Sletter bestillingen",
            "Overleverer status og neste handling"
          ],
          2,
          "Presis overlevering sikrer oppfølging."
        ]
      ]
    ]
  ],
  "cleaner_day_virke_2026": [
    [
      "Grunnforståelse",
      [
        [
          "Gulvet er vått der folk går. Hva prioriterer du?",
          [
            "Sikrer området og følger renholdsrutinen",
            "Skjuler problemet",
            "Lar området være åpent uten varsel"
          ],
          0,
          "Sikre ferdsel før arbeidet fortsetter."
        ],
        [
          "Du er usikker på hvilket middel en overflate tåler.",
          [
            "Prøver et tilfeldig middel",
            "Blander tilgjengelige midler",
            "Sjekker produkt- og overflateinstruksjonene"
          ],
          2,
          "Bruk godkjent middel og metode."
        ],
        [
          "En klut er brukt på toalettet. Hva gjør du før et annet område?",
          [
            "Bruker den uten skifte",
            "Bytter til ren, riktig klut etter rutinen",
            "Skyller den kort og bruker den overalt"
          ],
          1,
          "Riktig utstyr forebygger kryssforurensning."
        ]
      ]
    ],
    [
      "Situasjonsprøve",
      [
        [
          "En uventet oppgave gjør at du ikke rekker planen.",
          [
            "Krysser av alt som ferdig",
            "Avklarer prioriteringer og dokumenterer restarbeid",
            "Slutter å følge planen"
          ],
          1,
          "Synliggjør utført arbeid og restarbeid."
        ],
        [
          "Du oppdager en skade på inventaret.",
          [
            "Skjuler skaden",
            "Registrerer den som ferdig renhold",
            "Melder fra og følger avviksrutinen"
          ],
          2,
          "Skader meldes og dokumenteres."
        ],
        [
          "Hva kontrollerer du før området åpnes igjen?",
          [
            "At arbeid er avsluttet, utstyr fjernet og ferdsel trygg",
            "Bare lukten",
            "Bare om tiden er ute"
          ],
          0,
          "Sluttkontroll gjelder utførelse og sikker ferdsel."
        ]
      ]
    ]
  ],
  "warehouse_virke_2026": [
    [
      "Grunnforståelse",
      [
        [
          "Antall mottatte varer avviker fra følgeseddelen.",
          [
            "Endrer følgeseddelen uten spor",
            "Registrerer avviket og avklarer mottaket",
            "Setter alt inn uten kontroll"
          ],
          1,
          "Registrer avvik før mottak godkjennes."
        ],
        [
          "En vare står i feil lagerplass.",
          [
            "Fjerner etiketten",
            "Lar den stå uten registrering",
            "Kontrollerer plassering og korrigerer etter rutinen"
          ],
          2,
          "Plassering og lagerregister må samsvare."
        ],
        [
          "En pakke er skadet ved mottak.",
          [
            "Skiller den ut og melder avvik",
            "Sender den videre",
            "Legger den blant uskadede varer"
          ],
          0,
          "Skadet vare håndteres separat."
        ]
      ]
    ],
    [
      "Situasjonsprøve",
      [
        [
          "To plukkordrer har ulik frist.",
          [
            "Følger bekreftet prioritering og avklarer uklarheter",
            "Velger alltid den største",
            "Plukker uten å se på ordren"
          ],
          0,
          "Følg avtalt prioritering."
        ],
        [
          "Varen på plukklisten mangler.",
          [
            "Registrerer en annen vare som plukket",
            "Kontrollerer register og melder mangel",
            "Avslutter som komplett"
          ],
          1,
          "Kontroller og dokumenter mangel."
        ],
        [
          "Hva kontrolleres ved overlevering av ferdig ordre?",
          [
            "Bare kolliantall",
            "Bare kundenavn",
            "Riktig vare, antall, merking og registrert status"
          ],
          2,
          "Kontrollpunktene reduserer feil."
        ]
      ]
    ]
  ]
};
  // Interview is an optional, separately enabled local third-stage pilot.
  const interviews={
  "retail_assistant_tariff_1": [
    "Intervju – kundeservice",
    [
      [
        "Intervjueren spør om en vanskelig kundesituasjon. Du har ikke arbeidet i butikk før. Hva svarer du?",
        [
          "Finner på en erfaring fra butikk",
          "Forteller ærlig om en relevant situasjon fra hverdagen og hva du lærte",
          "Sier at erfaring ikke har betydning"
        ],
        1,
        "Gi et ærlig, konkret eksempel og beskriv hva du lærte."
      ],
      [
        "Arbeidsgiveren spør hvordan du lærer et nytt kassasystem.",
        [
          "Ber om opplæring, øver etter rutinen og spør ved tvil",
          "Lover å mestre det uten opplæring",
          "Bruker en kollegas innlogging"
        ],
        0,
        "Opplæring og egen autorisert tilgang er viktig."
      ],
      [
        "Du får spørsmål om vakter du ikke vet om du kan ta.",
        [
          "Lover alle vakter",
          "Avslår alt uten å undersøke",
          "Oppgir faktisk tilgjengelighet og avklarer forventninger"
        ],
        2,
        "Vær presis om tilgjengelighet og avklar arbeidstiden."
      ]
    ]
  ],
  "cleaner_day_virke_2026": [
    "Intervju – renhold",
    [
      [
        "Intervjueren spør hvordan du sikrer kvalitet uten tidligere renholdsjobb.",
        [
          "Beskriver hvordan du følger opplæring, sjekkliste og sluttkontroll",
          "Påstår at du har hatt en jobb du ikke har hatt",
          "Sier at kvalitet ikke kan kontrolleres"
        ],
        0,
        "Beskriv en konkret, ærlig arbeidsmetode."
      ],
      [
        "Arbeidsgiveren spør hvordan du håndterer et avvik du ikke kan løse selv.",
        [
          "Skjuler avviket",
          "Venter uten å informere noen",
          "Sikrer situasjonen, melder fra og avklarer videre arbeid"
        ],
        2,
        "Sikkerhet og avviksmelding går foran å improvisere."
      ],
      [
        "Du blir spurt om hvilke arbeidsoppgaver du trenger opplæring i.",
        [
          "Sier at du aldri trenger opplæring",
          "Nevner reelle behov og ber om gjennomgang av arbeidsrutiner",
          "Sier det er kollegenes ansvar alene"
        ],
        1,
        "Å avklare behov for opplæring er ansvarlig."
      ]
    ]
  ],
  "warehouse_virke_2026": [
    "Intervju – lager og drift",
    [
      [
        "Du blir bedt om å beskrive hvordan du arbeider nøyaktig.",
        [
          "Sier bare at du er rask",
          "Gir et konkret eksempel på kontroll og hvordan du retter feil",
          "Lover at feil aldri oppstår"
        ],
        1,
        "Et konkret eksempel gir bedre grunnlag for vurdering."
      ],
      [
        "Intervjueren spør om du har opplæring i utstyr du aldri har brukt.",
        [
          "Sier ærlig at du trenger opplæring og bruker det først når du har tillatelse",
          "Påstår å ha godkjenning",
          "Tilbyr å prøve alene med en gang"
        ],
        0,
        "Ikke påstå kompetanse du ikke har; følg opplæring og tillatelser."
      ],
      [
        "Arbeidsgiveren spør hvordan du håndterer høyt tempo og motstridende oppgaver.",
        [
          "Dropper kvalitetskontroll",
          "Prioriterer selv uten å avklare",
          "Avklarer prioriteringer og beholder nødvendige kontroller"
        ],
        2,
        "Avklar prioriteringer og bevar kvaliteten."
      ]
    ]
  ]
};
  const sampleKey="cv_work_samples_v1",sampleVersion="cv-work-sample-v1",interviewVersion="cv-interview-v1";
  const samplesEnabled=()=>enabled()&&new URLSearchParams(root.location?.search||"").get("civicationWorkSamplePilot")==="1";
  const interviewsEnabled=()=>samplesEnabled()&&new URLSearchParams(root.location?.search||"").get("civicationInterviewPilot")==="1";
  const stageFor=(jobId,index)=>index===2?interviews[jobId]:samples[jobId]?.[index];
  const versionFor=index=>index===2?interviewVersion:sampleVersion;
  const validAttemptId=id=>typeof id==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(id);
  const knownJob=id=>Object.prototype.hasOwnProperty.call(samples,id);
  const validAnswers=(stage,answers)=>!!stage&&Array.isArray(answers)&&answers.length===stage[1].length&&[...answers].every(x=>["A","B","C"].includes(x));
  function grade(stage,answers){
    const feedback=stage[1].map((q,i)=>({correct:answers[i]==="ABC"[q[2]],explanation:q[3]}));
    const score=feedback.filter(x=>x.correct).length;
    return {score,total:feedback.length,passed:score===feedback.length,feedback};
  }
  function sampleRecords(state){
    const raw=state?.[sampleKey];
    if(raw===undefined)return [];
    if(!Array.isArray(raw)||raw.length>270)return null;
    const ids=new Set(),passed=new Set(),counts=new Map();
    for(const r of raw){
      if(!r||![0,1,2].includes(r.stage)||r.version!==versionFor(r.stage)||!validAttemptId(r.id)||ids.has(r.id)||!knownJob(r.jobId)||!validAnswers(stageFor(r.jobId,r.stage),r.answers))return null;
      const key=r.jobId+":"+r.stage;
      counts.set(key,(counts.get(key)||0)+1);
      if(counts.get(key)>30||passed.has(key)||(r.stage>0&&!passed.has(r.jobId+":"+(r.stage-1))))return null;
      ids.add(r.id);
      if(grade(stageFor(r.jobId,r.stage),r.answers).passed)passed.add(key);
    }
    return raw;
  }
  function workSampleProgress(state,jobId){
    if(!knownJob(jobId))return null;
    const rows=sampleRecords(state);
    if(!rows)return {ok:false,reason:"WORK_SAMPLE_HISTORY_INVALID"};
    const stages=(interviewsEnabled()?[...samples[jobId],interviews[jobId]]:samples[jobId]).map((stage,i)=>{
      const records=rows.filter(r=>r.jobId===jobId&&r.stage===i);
      return {index:i,title:stage[0],attempts:records.length,passed:records.some(r=>grade(stage,r.answers).passed)};
    });
    const next=stages.find(s=>!s.passed);
    return {ok:true,stages,completed:!next,nextStage:next?.index??null,questions:next?stageFor(jobId,next.index)[1].map(q=>({question:q[0],options:[...q[1]]})):[]};
  }
  function submitWorkSample(jobId,stage,id,answers){
    const fail=reason=>({ok:false,reason}),host=root.CivicationState;
    if(!samplesEnabled()||typeof host?.getState!=="function"||typeof host?.setState!=="function")return fail("WORK_SAMPLE_NOT_READY");
    if(!knownJob(jobId)||![0,1,2].includes(stage)||(stage===2&&!interviewsEnabled())||!validAttemptId(id)||!validAnswers(stageFor(jobId,stage),answers))return fail("INVALID_WORK_SAMPLE");
    try{
      const state=host.getState(),rows=sampleRecords(state);
      if(!rows)return fail("WORK_SAMPLE_HISTORY_INVALID");
      const old=rows.find(r=>r.id===id);
      if(old)return old.jobId===jobId&&old.stage===stage&&old.answers.every((x,i)=>x===answers[i])?{ok:true,replayed:true,...grade(stageFor(jobId,stage),answers)}:fail("WORK_SAMPLE_ATTEMPT_CONFLICT");
      const progress=workSampleProgress(state,jobId);
      if(!progress?.ok||progress.nextStage!==stage)return fail("WORK_SAMPLE_STAGE_LOCKED");
      if(progress.stages[stage].attempts>=30||rows.length>=270)return fail("WORK_SAMPLE_LIMIT");
      host.setState({[sampleKey]:[...rows,{version:versionFor(stage),id,jobId,stage,answers:[...answers]}]});
      const saved=sampleRecords(host.getState());
      if(!saved?.some(r=>r.id===id&&r.jobId===jobId&&r.stage===stage&&r.answers.every((x,i)=>x===answers[i])))return fail("WORK_SAMPLE_SAVE_UNCONFIRMED");
      return {ok:true,replayed:false,...grade(stageFor(jobId,stage),answers)};
    }catch{return fail("WORK_SAMPLE_STORAGE_UNAVAILABLE");}
  }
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
  function explicitDirectPolicy(offer){
    if(!enabled()||typeof offer?.nok_application_id!=="string"||!offer.nok_application_id.trim()||offer.nok_application_id.length>128)return false;
    if(!routes.some(r=>r.jobId===offer?.nok_job_id&&r.title===offer?.title&&r.threshold===offer?.threshold&&offer?.career_id==="naeringsliv"))return false;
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

  // Local simulated practice; time and evidence share the existing calendar write.
  const practiceExercises={
  "retail_assistant_tariff_1": [
    [
      "Varemottak",
      "Du har en liste på 12 varer. To av varene er skadet. Hvordan avslutter du mottaket?",
      [
        "Registrerer 12 salgbare varer",
        "Registrerer 10 salgbare og to avvik, og følger opp skadene",
        "Avslutter uten å registrere"
      ],
      1,
      "Registrer faktisk antall og avvik."
    ],
    [
      "Kundebehandling",
      "En kunde har et spørsmål om et produkt og en annen venter ved kassen. Velg arbeidsrekkefølge.",
      [
        "Avklarer behov, sikrer kassebetjening og finner bekreftet produktinformasjon",
        "Gjetter produktinformasjonen",
        "Forlater begge uten beskjed"
      ],
      0,
      "Avklar behov og bruk korrekt informasjon."
    ],
    [
      "Vaktoverlevering",
      "Du skal overlevere to uavklarte bestillinger til neste vakt.",
      [
        "Merker dem som ferdige",
        "Overlater en muntlig beskjed uten status",
        "Lager en presis oversikt over status, ansvar og neste handling"
      ],
      2,
      "Overlevering må være etterprøvbar."
    ]
  ],
  "cleaner_day_virke_2026": [
    [
      "Arbeidsplan",
      "To rom skal rengjøres, ett med vått gulv og ferdsel. Hva gjør du?",
      [
        "Sikrer ferdsel, følger riktig metode og dokumenterer oppgavene",
        "Begynner uten å sikre området",
        "Krysser av begge som ferdige"
      ],
      0,
      "Sikkerhet og faktisk utførelse først."
    ],
    [
      "Utstyrsvalg",
      "Du får et rom med ukjent overflate og et rengjøringsmiddel uten avklart bruksområde.",
      [
        "Blander det med et annet middel",
        "Tester tilfeldig på hele overflaten",
        "Kontrollerer instrukser og avklarer godkjent metode"
      ],
      2,
      "Følg godkjente instrukser."
    ],
    [
      "Sluttkontroll",
      "En oppgave gjenstår ved slutten av økten.",
      [
        "Registrerer alt som fullført",
        "Kontrollerer ferdig arbeid og melder tydelig fra om restoppgaven",
        "Skjuler restoppgaven"
      ],
      1,
      "En sluttkontroll skal vise hva som faktisk er utført."
    ]
  ],
  "warehouse_virke_2026": [
    [
      "Mottak",
      "Følgeseddelen sier 20 kolli, men du teller 19.",
      [
        "Godkjenner 20",
        "Registrerer 19 og avklarer avvik før godkjenning",
        "Endrer bestillingen selv"
      ],
      1,
      "Registrer faktisk mottak."
    ],
    [
      "Plukkoppdrag",
      "En plukkordre inneholder to like produkter med forskjellige varenummer.",
      [
        "Velger det som ligger nærmest",
        "Plukker uten å sjekke nummer",
        "Kontrollerer varenummer og antall mot ordren"
      ],
      2,
      "Identitet og antall må stemme."
    ],
    [
      "Utlevering",
      "En ferdig ordre mangler bekreftet merking.",
      [
        "Stopper utlevering og avklarer merking og status",
        "Sender ordren uten merking",
        "Registrerer den levert uten kontroll"
      ],
      0,
      "Bekreft merking før utlevering."
    ]
  ]
};
  const practiceEnabled=()=>enabled()&&new URLSearchParams(root.location?.search||"").get("civicationPracticePilot")==="1";
  const workplaceEnabled=()=>practiceEnabled()&&new URLSearchParams(root.location?.search||"").get("civicationWorkplacePilot")==="1";
  const RETAIL_PRACTICE_JOB="retail_assistant_tariff_1";
  const validWorkplace=x=>x&&[x.brandId,x.placeId,x.brandName].every(v=>typeof v==="string"&&v.trim()===v&&v.length>0&&v.length<=240);
  const workplaceKey=x=>x?JSON.stringify([x.brandId,x.placeId]):"";
  const courseKey=(jobId,workplace)=>JSON.stringify([jobId,workplaceKey(workplace)]);
  function workplaceOptions(){
    if(!workplaceEnabled())return [];
    try{
      const items=root.CivicationBrandAccess?.getUnlockedBrandEmployers?.({career_id:"naeringsliv",role_scope:"ekspeditor"});
      if(!Array.isArray(items))return [];
      const seen=new Set();
      return items.map(x=>({brandId:x?.brand_id,brandName:x?.brand_name,placeId:x?.place_id}))
        .filter(x=>validWorkplace(x)&&!seen.has(workplaceKey(x))&&seen.add(workplaceKey(x)));
    }catch{return [];}
  }
  function arrivedWorkplace(w,clock){
    if(!validWorkplace(w)||!clock)return false;
    const location=root.CivicationTravelState?.getCurrentLocation?.();
    return location?.status==="arrived"&&location.placeId===w.placeId&&location.dayIndex===clock.dayIndex
      &&Number.isInteger(location.calendarMinute)&&location.calendarMinute>=0&&location.calendarMinute<=clock.currentMinutes
      &&!root.CivicationTravelState?.getActiveMapTrip?.();
  }
  const PRACTICE_MINUTES=30, PRACTICE_LIMIT=90;
  const practiceKey="cv_practice_receipts_v1";
  function practiceRecords(clock){
    const raw=clock?.[practiceKey];
    if(raw===undefined)return [];
    if(!Array.isArray(raw)||raw.length>PRACTICE_LIMIT)return null;
    const ids=new Set(),days=new Set(),stages=new Map();
    for(const r of raw){
      const ex=practiceExercises[r?.jobId];
      if(!r||!["cv-practice-v1","cv-workplace-practice-v1"].includes(r.version)
        ||(r.version==="cv-workplace-practice-v1"?(r.jobId!==RETAIL_PRACTICE_JOB||!validWorkplace(r.workplace)):r.workplace!==undefined)
        ||!validAttemptId(r.id)||ids.has(r.id)||!Array.isArray(ex)
        ||!Number.isSafeInteger(r.dayIndex)||r.dayIndex<1||r.dayIndex>clock.dayIndex||days.has(r.dayIndex)
        ||!gameDay(r)||!Number.isInteger(r.start)||r.start<0||r.end!==r.start+PRACTICE_MINUTES||r.end>=1440
        ||!["lunch","afternoon","evening"].includes(r.phase)||!Number.isInteger(r.stage)
        ||r.stage!==(stages.get(courseKey(r.jobId,r.workplace))||0)||r.stage>=ex.length||!["A","B","C"].includes(r.answer))return null;
      if(root.CivicationCalendar?.getGameDate?.(r.dayIndex)!==r.dateISO)return null;
      if(r.dayIndex===clock.dayIndex&&r.end>clock.currentMinutes)return null;
      ids.add(r.id);days.add(r.dayIndex);
      if(r.answer==="ABC"[ex[r.stage][3]])stages.set(courseKey(r.jobId,r.workplace),r.stage+1);
    }
    return raw;
  }
  function practiceProgress(jobId,workplace=null){
    const ex=practiceExercises[jobId],clock=root.CivicationCalendar?.getClock?.();
    if(!Array.isArray(ex)||!clock||(workplace&&(jobId!==RETAIL_PRACTICE_JOB||!validWorkplace(workplace))))return {ok:false,reason:"PRACTICE_NOT_READY"};
    const rows=practiceRecords(clock);
    if(!rows)return {ok:false,reason:"PRACTICE_HISTORY_INVALID"};
    const attempts=rows.filter(r=>r.jobId===jobId&&workplaceKey(r.workplace)===workplaceKey(workplace)),passed=attempts.filter(r=>r.answer==="ABC"[ex[r.stage][3]]);
    const stage=passed.length,completed=stage===ex.length;
    return {ok:true,stage,total:ex.length,completed,attempts:attempts.length,minutes:attempts.length*PRACTICE_MINUTES,
      passedDays:passed.map(r=>r.dateISO),todayUsed:rows.some(r=>r.dayIndex===clock.dayIndex),
      question:completed?null:{title:ex[stage][0],prompt:ex[stage][1],options:[...ex[stage][2]]}};
  }
  function practiceQuote(jobId,workplace=null){
    const fail=reason=>({ok:false,reason});
    if(!practiceEnabled())return fail("PRACTICE_DISABLED");
    const host=root.CivicationState,cal=root.CivicationCalendar;
    if(typeof host?.getState!=="function"||typeof host?.getActivePosition!=="function"
      ||typeof cal?.setClock!=="function"||typeof cal?.getCurrentGameDayAnchor!=="function")return fail("PRACTICE_NOT_READY");
    try{
      if(host.getActivePosition()||host.getState().career?.activeJob)return fail("ACTIVE_JOB");
      const clock=cal.getClock();
      let selected=null;
      if(workplace){
        if(!workplaceEnabled()||jobId!==RETAIL_PRACTICE_JOB||!validWorkplace(workplace))return fail("WORKPLACE_DISABLED");
        selected=workplaceOptions().find(w=>workplaceKey(w)===workplaceKey(workplace));
        if(!selected)return fail("WORKPLACE_NOT_UNLOCKED");
        if(!arrivedWorkplace(selected,clock))return fail("WORKPLACE_NOT_ARRIVED");
      }
      const p=practiceProgress(jobId,selected);
      if(!p.ok)return p;
      if(p.completed)return fail("PRACTICE_COMPLETE");
      if(p.todayUsed)return fail("PRACTICE_DAY_USED");
      if(practiceRecords(clock).length>=PRACTICE_LIMIT)return fail("PRACTICE_LIMIT");
      const anchor=cal.getCurrentGameDayAnchor();
      const q=root.CivicationSpatialDayBridge?.previewPrivateStoryTime?.(PRACTICE_MINUTES);
      if(!q?.ok)return fail(q?.reason||"PRACTICE_NOT_READY");
      if(!anchor||q.day!==anchor.dayIndex||q.start!==clock.currentMinutes||q.end!==q.start+PRACTICE_MINUTES
        ||q.end>=1440||q.phase!==clock.phase||!["lunch","afternoon","evening"].includes(q.phase))return fail("PRACTICE_TIME_INVALID");
      return {ok:true,jobId,stage:p.stage,dayIndex:q.day,dateISO:anchor.dateISO,start:q.start,end:q.end,phase:q.phase,...(selected?{workplace:selected}:{})};
    }catch{return fail("PRACTICE_NOT_READY");}
  }
  function submitPractice(quote,id,answer){
    const fail=reason=>({ok:false,reason});
    if(!practiceEnabled()||!validAttemptId(id)||!["A","B","C"].includes(answer)||!quote?.ok)return fail("PRACTICE_INVALID");
    const cal=root.CivicationCalendar;
    try{
      const clock=cal.getClock(),rows=practiceRecords(clock);
      if(!rows)return fail("PRACTICE_HISTORY_INVALID");
      const fields=["jobId","stage","dayIndex","dateISO","start","end","phase"];
      const old=rows.find(r=>r.id===id);
      const result=r=>({ok:true,passed:r.answer==="ABC"[practiceExercises[r.jobId][r.stage][3]],explanation:practiceExercises[r.jobId][r.stage][4]});
      const same=(a,b)=>fields.every(k=>a[k]===b[k])&&workplaceKey(a.workplace)===workplaceKey(b.workplace)
        &&(a.workplace?.brandName??null)===(b.workplace?.brandName??null);
      if(old)return same(old,quote)&&old.answer===answer?{...result(old),replayed:true}:fail("PRACTICE_ATTEMPT_CONFLICT");
      const q=practiceQuote(quote.jobId,quote.workplace||null);
      if(!q.ok||!same(q,quote))return fail(q.ok?"PRACTICE_STALE":q.reason);
      const receipt={version:q.workplace?"cv-workplace-practice-v1":"cv-practice-v1",id,answer,...Object.fromEntries(fields.map(k=>[k,q[k]])),...(q.workplace?{workplace:{...q.workplace}}:{})};
      cal.setClock({currentMinutes:q.end,lastAdvancedAt:Date.now(),[practiceKey]:[...rows,receipt]});
      const saved=cal.getClock(),confirmed=practiceRecords(saved);
      if(saved.currentMinutes!==q.end||!confirmed?.some(r=>r.id===id&&same(r,q)&&r.answer===answer))return fail("PRACTICE_SAVE_UNCONFIRMED");
      try{root.dispatchEvent(new Event("updateProfile"));}catch{}
      return {...result(receipt),replayed:false};
    }catch{return fail("PRACTICE_STORAGE_UNAVAILABLE");}
  }
  function workplaceHistory(){
    const clock=root.CivicationCalendar?.getClock?.();
    if(!clock)return [];
    const rows=practiceRecords(clock);
    if(!rows)return [];
    const options=new Map();
    for(const r of rows)if(r.workplace)options.set(workplaceKey(r.workplace),r.workplace);
    return [...options.values()].map(w=>({...w,progress:practiceProgress(RETAIL_PRACTICE_JOB,w)}));
  }
  function workplaceViews(){
    if(!workplaceEnabled())return [];
    const historical=workplaceHistory(),options=workplaceOptions(),clock=root.CivicationCalendar?.getClock?.();
    const map=new Map(historical.map(w=>[workplaceKey(w),{...w,unlocked:false}]));
    for(const w of options)map.set(workplaceKey(w),{...w,unlocked:true,progress:practiceProgress(RETAIL_PRACTICE_JOB,w)});
    return [...map.values()].map(w=>({...w,arrived:w.unlocked&&arrivedWorkplace(w,clock),quote:w.unlocked?practiceQuote(RETAIL_PRACTICE_JOB,w):null}))
      .sort((a,b)=>Number(b.arrived)-Number(a.arrived)||Number(b.progress?.attempts>0)-Number(a.progress?.attempts>0)||a.brandName.localeCompare(b.brandName));
  }
  function openWorkplace(w){
    if(!workplaceOptions().some(x=>workplaceKey(x)===workplaceKey(w)))return false;
    return root.CivicationSpatialDayBridge?.openPlannedPlace?.({place_id:w.placeId,place_name:w.brandName})===true;
  }
  function allowsPractice(state,offer){
    return practiceEnabled()&&explicitDirectPolicy(offer)&&(practiceProgress(offer.nok_job_id).completed===true
      ||(workplaceEnabled()&&offer.nok_job_id===RETAIL_PRACTICE_JOB&&workplaceOptions().some(w=>practiceProgress(RETAIL_PRACTICE_JOB,w).completed===true)));
  }
  function allowsReference(state,offer){return explicitDirectPolicy(offer)&&root.CivicationWorkPortfolio?.referenceRoute?.(state,offer)===true;}
  function allowsExperience(state,offer){return experienceRoute(state,offer)&&explicitDirectPolicy(offer);}
  function allowsWorkSample(state,offer){return samplesEnabled()&&explicitDirectPolicy(offer)&&workSampleProgress(state,offer.nok_job_id)?.completed===true;}

  // Read-only professional contact view. Character threads and employment
  // remain canonical owners; a narrative encounter is not a recommendation.
  function professionalNetwork(){
    try{
      const catalog=root.CivicationNPCs,threads=root.CivicationNpcCharacterThreads;
      const raw=threads?.getState?.()?.characters;
      const contacts=[];
      if(raw&&typeof raw==="object"&&!Array.isArray(raw)&&typeof catalog?.lookup==="function"){
        for(const [id,thread] of Object.entries(raw)){
          if(!thread||thread.id!==id||!Number.isSafeInteger(thread.appearances)||thread.appearances<1
             ||!Array.isArray(thread.beats)||!thread.beats.some(b=>b&&typeof b==="object"&&str(b.subject)&&str(b.title)))continue;
          const npc=catalog.lookup(id);
          if(npc?.id!==id||npc.category!=="naeringsliv"||!str(npc.name)||!str(npc.title))continue;
          // Never match by a name, promote a historical person or imply that
          // the catalog's home_place_id is their current employer.
          const latest=thread.beats.slice().reverse().find(b=>b&&typeof b==="object"&&str(b.subject)&&str(b.title));
          const trust=typeof thread.trust_score==="number"&&Number.isFinite(thread.trust_score)?thread.trust_score:null;
          contacts.push({id:"npc:"+id,npcId:id,name:str(npc.name),title:str(npc.title),
            kind:"fictional_npc",encounters:thread.appearances,trust,
            latestSubject:str(latest.subject),latestTitle:str(latest.title),
            latestLine:str(latest.line),referenceGranted:false});
        }
      }
      contacts.sort((a,b)=>b.encounters-a.encounters||a.id.localeCompare(b.id));
      const workplaces=workplaceHistory().filter(w=>w.progress?.ok&&w.progress.attempts>0)
        .map(w=>({brandId:w.brandId,placeId:w.placeId,name:w.brandName,
          passed:w.progress.stage,total:w.progress.total,minutes:w.progress.minutes,
          completed:w.progress.completed,kind:"simulated_training_site"}));
      return {ok:true,contacts,workplaces,source:"existing_character_threads_and_practice"};
    }catch{return {ok:false,contacts:[],workplaces:[],reason:"NETWORK_UNAVAILABLE"};}
  }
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
      const progress=Object.entries(rec(state.job_learning_progress)).map(([id,e])=>({id:str(id),steps:Number.isSafeInteger(e?.steps)&&e.steps>=0?e.steps:null,mastered:e?.mastered===true,documented:Array.isArray(e?.counted_mail_ids)?new Set(e.counted_mail_ids.filter(x=>typeof x==="string"&&x.trim())).size:null,history:root.CivicationJobLearningRuntime?.getDocumentedLearningHistory?.(state,id)||null})).filter(x=>x.id&&x.steps!==null);
      const practice=Array.isArray(state.academy_practice_v1)&&state.academy_practice_v1.length===1?state.academy_practice_v1[0]:null;
      const academy=practice?.version==="12.0.0-prototype"&&practice.moduleId==="MOD-0001"&&Array.isArray(practice.attempts)?{moduleId:practice.moduleId,attempts:practice.attempts.filter(x=>typeof x?.id==="string"&&Array.isArray(x.answers)&&x.answers.length===3&&[...x.answers].every(a=>["A","B","C","D"].includes(a))).length,practiceOnly:true}:null;
      const nok=host.getWallet?.()?.nok_v1;
      const available=nok?.active===true&&nok.version===1?root.CivicationNokBudget?.getSalaryJobs?.(nok.config)||[]:[];
      const routeViews=routes.map(r=>{
        const job=available.find(j=>j.id===r.jobId&&j.roleTitle===r.title&&j.careerId==="naeringsliv"&&j.minimumOfferThreshold===r.threshold);
        const offer={career_id:"naeringsliv",title:r.title,threshold:r.threshold,nok_job_id:r.jobId,nok_application_id:"cv-preview"};
        const exp=experienceRoute(state,offer),experienceAllowed=allowsExperience(state,offer),sampleAllowed=allowsWorkSample(state,offer),practiceAllowed=allowsPractice(state,offer),referenceAllowed=allowsReference(state,offer),allowed=experienceAllowed||sampleAllowed||practiceAllowed||referenceAllowed;
        let gate=null;try{gate=root.CivicationJobEligibilityRuntime?.getJobOfferEligibility?.(state,offer,{active:null});}catch{}
        const points=merits.naeringsliv?.points;
        return {id:r.jobId,title:r.title,threshold:r.threshold,experience:exp,experiencePolicy:experienceAllowed,workSamplePolicy:sampleAllowed,practicePolicy:practiceAllowed,referencePolicy:referenceAllowed,practice:practiceEnabled()?practiceProgress(r.jobId):null,practiceQuote:practiceEnabled()?practiceQuote(r.jobId):null,workplaces:r.jobId===RETAIL_PRACTICE_JOB?workplaceViews():[],workSample:samplesEnabled()?workSampleProgress(state,r.jobId):null,quizReady:typeof points==="number"&&Number.isFinite(points)&&points>=r.threshold,canApply:!!job&&!active&&!state.career?.activeJob&&allowed&&gate?.eligible===true,percents:job?(job.offerEmploymentPercents||[job.offerEmploymentPercent]).filter(x=>typeof x==="number"&&x>0&&x<=100):[]};
      });
      return {ok:true,jobs,knowledge,network:professionalNetwork(),portfolio:root.CivicationWorkPortfolio?.view?.(state,active)||null,skills:Array.isArray(skills?.skills)?skills.skills.filter(s=>s.measured===true&&typeof s.score==="number"&&Number.isFinite(s.score)).map(s=>({id:str(s.id),label:str(s.label),score:s.score})):[],learning:progress,transferable:Array.isArray(learning?.unlockedSkills)?learning.unlockedSkills.map(str).filter(Boolean):[],academy,routes:routeViews};
    }catch{return {ok:false,reason:"state_unavailable"};}
  }
  return {enabled,getView,allowsExperience,experienceRoute,samplesEnabled,interviewsEnabled,workSampleProgress,submitWorkSample,allowsWorkSample,practiceEnabled,practiceProgress,practiceQuote,submitPractice,allowsPractice,allowsReference,workplaceEnabled,workplaceOptions,workplaceHistory,openWorkplace,professionalNetwork};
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
    group("Arbeidshistorikk",v.jobs.map(j=>[j.title,j.employer,j.status==="active"?"Aktiv":"Avsluttet",j.startedGameDay?"Start "+j.startedGameDay.dateISO+" (spilldag "+j.startedGameDay.dayIndex+")":"Startdato i spillet ikke registrert",j.status==="active"?"":j.endedGameDay?"Slutt "+j.endedGameDay.dateISO+" (spilldag "+j.endedGameDay.dayIndex+")":"Sluttdato i spillet ikke registrert"].filter(Boolean).join(" · ")),"Ingen registrerte stillinger.");
    group("Arbeidsforholdsbevis",v.portfolio?.ok?v.portfolio.attestations.map(a=>[a.title,a.employerName||"Arbeidsgiver ikke navngitt",a.days.length?a.days.length+" dokumenterte arbeidsdager":"Ingen arbeidsdager registrert i denne piloten",a.referenceEligible?"Grunnlag for søknad (ikke signert attest)":"",a.active?"Aktiv":"Avsluttet"].filter(Boolean).join(" · ")):[],"Ingen arbeidsforholdsbevis tilgjengelig.");
    content.append(el("h4","Profesjonelt nettverk"),el("p","Kontakter fra gjennomførte spillhendelser. Fiktive personer er ikke ekte ansatte, og kontakt gir ikke anbefaling, ansettelse eller vennskap automatisk."));
    if(!v.network?.ok)content.append(el("p","Nettverket kan ikke leses nå."));
    else{
      group("Faglige kontakter",v.network.contacts.map(n=>[n.name,n.title,"Fiktiv spillperson",n.encounters+" registrerte karakterhendelser",n.latestSubject+" – "+n.latestTitle].join(" · ")),"Ingen dokumenterte faglige kontakter ennå.");
      group("Praksissteder",v.network.workplaces.map(w=>w.name+" · "+w.passed+"/"+w.total+" beståtte økter · "+w.minutes+" min · Simulert opplæring"),"Ingen dokumenterte stedbundne praksisøkter.");
    }
    group("History Go – kunnskap",v.knowledge.map(k=>k.id+" · "+(k.points===null?"meritter ukjent":k.points+" meritter")+" · "+(k.completed===null?"quiz ukjent":k.completed+" quiz")),"Ingen registrert kunnskapsprogresjon.");
    group("Praktiske ferdigheter",v.skills.map(s=>s.label+": "+s.score+"/100"),"Ingen målte ferdigheter ennå.");
    group("Jobblæring",v.learning.map(x=>x.id+" · "+x.steps+" læringssteg"+(x.mastered?" · registrert mestret":"")+(x.documented===null?"":" · "+x.documented+" dokumenterte jobbmailer")),"Ingen registrert jobblæring.");
    const milestones={not_documented:"Ingen dokumenterte jobboppgaver",documented_learning:"Dokumentert jobblæring",multi_day_practice:"Jobblæring over flere spilldager",documented_mastery:"Dokumentert rollemestring over flere spilldager"};
    content.append(el("p","Jobblæring er spillkompetanse, ikke formell sertifisering eller dokumentert oppmøtetid."));
    group("Praksis og læringshistorikk",v.learning.filter(x=>x.history).map(x=>{
      const h=x.history;
      return x.id+" · "+(milestones[h.level]||"Uavklart")+" · "+h.datedCount+" daterte jobboppgaver på "+h.practiceDays+" spilldager"
        +(h.firstDate?" · "+h.firstDate+"–"+h.lastDate:"")+(h.undatedCount?" · "+h.undatedCount+" eldre/udaterte oppgaver":"");
    }),"Ingen datert jobblæring registrert.");
    group("Overførbar kompetanse",v.transferable,"Ingen registrert overførbar kompetanse.");
    group("Samfunnsakademiet",v.academy?[v.academy.moduleId+" · "+v.academy.attempts+" øvingsforsøk (ikke sertifikat)"]:[],"Ingen registrert akademiøving.");
    content.append(el("h4","Alternative karriereveier"),el("p","Prøveordning: søk på tre eksisterende spillstillinger med dokumentert jobblæring eller bestått arbeidsprøve når aktivert. Alle øvrige jobbkrav gjelder."));
    for(const r of v.routes){
      const block=el("div");block.append(el("h5",r.title),el("p","Quizvei: "+(r.quizReady?"merittgrense oppfylt":"merittgrense ikke bekreftet")+". Erfaringsvei: "+(r.experience?"dokumentert rollemestring":"relevant dokumentasjon mangler")+"."));

      if(r.workSample){
        const sample=r.workSample,group=el("section");
        group.append(el("h6",api.interviewsEnabled()?"Arbeidsprøve og intervju – lokal spillpilot":"Arbeidsprøve – lokal spillpilot"),el("p","Ingen tidligere jobb nødvendig. "+(api.interviewsEnabled()?"Tre trinn, inkludert et simulert intervju. ":"To trinn. ")+"Alle svar må være riktige. Ikke et eksternt sertifikat eller en autorisasjon."));
        if(!sample.ok)group.append(el("p","Arbeidsprøvehistorikken kan ikke bekreftes."));
        else{
          for(const stage of sample.stages)group.append(el("p",stage.title+" · "+(stage.passed?"Bestått":stage.index===sample.nextStage?"Tilgjengelig":"Låst")+" · "+stage.attempts+" forsøk"));
          if(sample.completed)group.append(el("p","Alle aktiverte trinn bestått. Du kan søke dersom øvrige vilkår er oppfylt."));
          else if(sample.stages[sample.nextStage].attempts>=30)group.append(el("p","Forsøksgrensen i den lokale piloten er nådd."));
          else{
            const form=el("form");
            for(const [i,q] of sample.questions.entries()){
              const field=el("fieldset");field.append(el("legend",q.question));
              q.options.forEach((option,k)=>{
                const label=el("label"),radio=el("input");radio.type="radio";radio.name="work-sample-"+r.id+"-"+i;radio.value="ABC"[k];radio.required=true;
                label.append(radio,d.createTextNode(" "+option));field.append(label,el("br"));
              });
              form.append(field);
            }
            const submit=el("button",sample.nextStage===2?"Lever intervjusvar":"Lever arbeidsprøven");submit.type="submit";submit.className="civi-btn";form.append(submit);
            let attemptId=null;
            form.addEventListener("submit",event=>{
              event.preventDefault();if(submitting)return;
              const answers=sample.questions.map((_,i)=>form.querySelector('input[name="work-sample-'+r.id+'-'+i+'"]:checked')?.value);
              if(answers.some(x=>!x))return;
              try{attemptId=attemptId||root.crypto?.randomUUID?.();}catch{}
              if(!attemptId){status.textContent="Forsøks-ID er ikke tilgjengelig.";return;}
              submitting=true;submit.disabled=true;
              let refresh=false;
              try{
                const result=api.submitWorkSample(r.id,sample.nextStage,attemptId,answers);
                status.textContent=result.ok?result.score+"/"+result.total+" riktige. "+(result.passed?"Trinn bestått. ":"Prøv igjen. ")+result.feedback.map(f=>(f.correct?"Riktig: ":"Øv videre: ")+f.explanation).join(" "):"Arbeidsprøven kunne ikke bekreftes: "+result.reason;
                refresh=result.ok;
              }finally{submitting=false;if(refresh)render();else submit.disabled=false;}
            });
            group.append(form);
          }
        }
        block.append(group);
      }
      for(const entry of [...(r.practice?[{progress:r.practice,quote:r.practiceQuote}]:[]),...(r.workplaces||[])]){
        const p=entry.progress,group=el("section"),atWorkplace=!!entry.brandId;
        group.append(el("h6",atWorkplace?"Stedbundet spillpraksis – "+entry.brandName:"Simulert praksis før ansettelse"),el("p",atWorkplace?"Tre simulerte økter på dette History Go-stedet. Oppmøte i spillet kreves. Veiledning er systemgenerert, ikke en ekte ansatt eller praksisavtale.":"Tre økter på ulike spilldager, 30 minutter per forsøk. Ingen virkelig arbeidsplass, lønn eller formell attest."));
        if(atWorkplace&&entry.unlocked&&!entry.arrived&&!p.completed){
          const mapButton=el("button","Åpne arbeidsstedet på kartet");mapButton.type="button";mapButton.className="civi-btn";
          mapButton.addEventListener("click",()=>api.openWorkplace(entry));group.append(mapButton);
        }
        if(!p.ok)group.append(el("p","Praksishistorikken er ikke tilgjengelig."));
        else{
          group.append(el("p",p.stage+"/"+p.total+" beståtte økter · "+p.minutes+" minutter simulert praksis"));
          if(p.completed)group.append(el("p","Praksisløpet er bestått. Du kan søke hvis øvrige vilkår er oppfylt."));
          else if(p.todayUsed)group.append(el("p","Dagens praksisøkt er brukt. Fortsett en annen spilldag."));
          else if(!entry.quote?.ok)group.append(el("p",atWorkplace&&!entry.arrived?"Reis til arbeidsstedet i spillet først.":"Ingen tilgjengelig praksistid nå. Prøv i en ledig fase."));
          else{
            const form=el("form"),field=el("fieldset");
            field.append(el("legend",p.question.title+": "+p.question.prompt));
            p.question.options.forEach((option,k)=>{
              const label=el("label"),radio=el("input");radio.type="radio";radio.name="practice-"+r.id;radio.value="ABC"[k];radio.required=true;
              label.append(radio,d.createTextNode(" "+option));field.append(label,el("br"));
            });
            const send=el("button","Gjennomfør økt – 30 min");send.type="submit";send.className="civi-btn";form.append(field,send);
            let id=null;
            form.addEventListener("submit",event=>{
              event.preventDefault();if(submitting)return;
              const answer=form.querySelector('input[name="practice-'+r.id+'"]:checked')?.value;if(!answer)return;
              try{id=id||root.crypto?.randomUUID?.();}catch{}
              if(!id){status.textContent="Forsøks-ID mangler.";return;}
              submitting=true;send.disabled=true;
              try{const result=api.submitPractice(entry.quote,id,answer);status.textContent=result.ok?(atWorkplace?"Simulert veiledertilbakemelding: ":"")+(result.passed?"Økt bestått. ":"Økt gjennomført. Øv videre neste spilldag. ")+result.explanation:"Økten kunne ikke bekreftes: "+result.reason;}
              finally{submitting=false;render();}
            });
            group.append(form);
          }
        }
        block.append(group);
      }
      block.append(el("p","Arbeidsforholdsvei: "+(r.referencePolicy?"Dokumentert tidligere arbeidsforhold":"Relevant bevis mangler")+"."));
      if((r.experience||r.workSample?.completed||r.practice?.completed||r.workplaces?.some(w=>w.progress.completed)||r.referencePolicy)&&!r.canApply)block.append(el("p","Søknad ikke tilgjengelig nå: kontroller jobbstatus, kroneøkonomi og øvrige jobbvilkår."));
      if(r.canApply)for(const percent of r.percents){
        const button=el("button",(r.experiencePolicy?"Søk med arbeidserfaring":r.referencePolicy?"Søk med arbeidsforholdsbevis":r.practicePolicy?"Søk med bestått praksis":api.interviewsEnabled()?"Søk med bestått prøve og intervju":"Søk med bestått arbeidsprøve")+" – "+percent+" %");button.type="button";button.className="civi-btn";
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
