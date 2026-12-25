// js/Civication/lifestory/lifestoryRunner.js
//
// Civication Life Story System — Day Runner.
// Den ene egentlige «motoren» i det nye systemet. Den gjør bare dette:
//   1. Les Player State          2. Finn aktive tråder
//   3. Finn mulige scener        4. Velg beste neste scene
//   5. (UI viser scenen)         6. Ta imot valg
//   7. Oppdater Player State     8. Lås opp nye scener
//   9. Gå videre i dagen
// Ikke mer. Ingen generering, ingen mail-heuristikk — alt innhold kommer
// fra fortellingspakkene (lifestoryContent).
//
// DOM-fri, fetch-fri, lagringsfri: opererer kun på (state, content) og
// muterer/returnerer state. UI-et eier visning og lagring.

(function (globalScope) {
  "use strict";

  const State = /** @type {any} */ (globalScope).CivicationLifestoryState
    || (typeof require === "function" ? require("./lifestoryState.js") : null);
  if (!State) throw new Error("[LifestoryRunner] CivicationLifestoryState mangler (lastes før runneren)");

  /** Trådstatuser som gjør at trådens scener kan spilles. */
  const PLAYABLE_THREAD_STATUSES = ["active", "escalated"];

  /**
   * Er en tråd spillbar akkurat nå? Krever threadState med status
   * active/escalated. Tråder uten threadState har ikke startet ennå;
   * completed/dormant-tråder gir ingen nye scener.
   * @param {any} state
   * @param {string} threadId
   * @returns {boolean}
   */
  function isThreadPlayable(state, threadId) {
    const ts = state.threadState[threadId];
    return !!ts && PLAYABLE_THREAD_STATUSES.indexOf(ts.status) !== -1;
  }

  /**
   * Evaluerer scene.conditions mot Player State. Strukturen er validert
   * av lifestoryContent (fail fast der); her evalueres den bare.
   *  - flagg: literal => tidligereValg[k] === verdi;
   *           { finnes: true/false } => nøkkelen må (ikke) finnes.
   *  - meters/relasjoner: { min?, max? } inklusive grenser.
   *  - threads: threadState[id].status må være nøyaktig oppgitt status
   *    (tråd uten threadState teller som "dormant" — ikke startet).
   * @param {any} state
   * @param {any} scene
   * @returns {boolean}
   */
  function conditionsMet(state, scene) {
    const cond = scene.conditions;
    if (!cond) return true;

    for (const [flag, expected] of Object.entries(cond.flagg || {})) {
      const exists = flag in state.tidligereValg;
      if (expected && typeof expected === "object") {
        if (expected.finnes !== exists) return false;
      } else if (!exists || state.tidligereValg[flag] !== expected) {
        return false;
      }
    }
    for (const [key, range] of Object.entries(cond.meters || {})) {
      const value = state.meters[key];
      if (typeof value !== "number") throw new Error(`[LifestoryRunner] ukjent måler i conditions: "${key}"`);
      if (range.min !== undefined && value < range.min) return false;
      if (range.max !== undefined && value > range.max) return false;
    }
    for (const [key, range] of Object.entries(cond.relasjoner || {})) {
      const value = state.relasjoner[key];
      if (typeof value !== "number") throw new Error(`[LifestoryRunner] ukjent relasjon i conditions: "${key}"`);
      if (range.min !== undefined && value < range.min) return false;
      if (range.max !== undefined && value > range.max) return false;
    }
    for (const [threadId, requiredStatus] of Object.entries(cond.threads || {})) {
      const actual = state.threadState[threadId] ? state.threadState[threadId].status : "dormant";
      if (actual !== requiredStatus) return false;
    }
    if (cond.profil) {
      // Profilgatet innhold er bonus: uten snapshot (ren Min dag-flate,
      // Node-tester uten mock, spiller uten History GO-historikk) fyrer
      // scenen ikke. Snapshotet holdes ved like av lifestoryShellBridge
      // (async ProfileSignalBridge -> synkron global).
      const tags = /** @type {any} */ (globalScope).CivicationLifestoryProfileTags;
      if (!Array.isArray(tags) || !tags.length) return false;
      if (!cond.profil.tags.some((t) => tags.indexOf(t) !== -1)) return false;
    }
    if (cond.shell) {
      // Shell-gatet innhold leser SANN spilltilstand (bosted, jobb) via det
      // synkrone snapshotet fra lifestoryShellBridge. Uten snapshot (ren
      // Min dag-flate, Node) fyrer scenen ikke — vi gjetter aldri.
      const snap = /** @type {any} */ (globalScope).CivicationLifestoryShellState;
      if (!snap || typeof snap !== "object") return false;
      for (const [key, expected] of Object.entries(cond.shell)) {
        if (snap[key] !== expected) return false;
      }
    }
    return true;
  }

  function thursdayBooking(state) {
    return state.arkiv?.find((/** @type {any} */ row) => row.sceneId === "d3_kveld_jonas_fast_greie"
      && row.valgId === "avtal_torsdag_seks");
  }

  function isThursdayPilot(scene) {
    return scene.threadId === "wave_e_torsdag";
  }

  /** @param {any} state @param {any} scene */
  function thursdaySceneCalendarDay(state, scene) {
    const bookedDay = thursdayBooking(state)?.torsdagKalenderDag;
    if (!Number.isSafeInteger(bookedDay)) return null;
    if (scene.id === "wave_e_c01_torsdag_fredag") return bookedDay + 1;
    if (scene.id === "wave_e_c01_torsdag_sondag") return bookedDay + 3;
    return bookedDay;
  }

  // Fortsettelser i delt privatliv bruker spillerens livsdag, ikke den
  // aktive jobbrollens lokale kapiteldag.
  function sceneDue(state, scene) {
    if (isThursdayPilot(scene)) {
      const bookedDay = thursdaySceneCalendarDay(state, scene);
      const calendar = /** @type {any} */ (globalScope).CivicationCalendar;
      const calendarDay = calendar?.getClock?.()?.dayIndex;
      if (Number.isSafeInteger(bookedDay) && (state.kalenderDag !== bookedDay
          || (Number.isSafeInteger(calendarDay) && calendarDay !== bookedDay))) return false;
      if (scene.id === "wave_e_c01_torsdag_vakt") {
        const offer = state.arkiv?.find((/** @type {any} */ row) => row.sceneId === "wave_e_c01_torsdag_butikk");
        const active = calendar?.snapshotThursdayEmployment?.();
        if (!Number.isSafeInteger(bookedDay) || calendar?.getClock?.()?.dayIndex !== bookedDay
            || !active || offer?.torsdagArbeidsforhold?.key !== active.key) return false;
      }
    }
    if (!Number.isInteger(scene.livsdagFra)) return scene.dag === state.dag;
    if ((state.livsdag || state.dag) < scene.livsdagFra) return false;
    if (scene.etterValgDager) {
      const started = state.privatHistorie?.flaggDager?.[scene.etterValgDager.flagg];
      if (!Number.isInteger(started) || (state.livsdag || state.dag) - started < scene.etterValgDager.dager) return false;
    }
    return true;
  }
  function hasPendingPrivateScenes(state, content) {
    return content.scenes.some(scene => Number.isInteger(scene.livsdagFra)
      && !content.fortsettelse
      && !state.spilteScener.includes(scene.id)
      && (!isThursdayPilot(scene) || thursdaySceneCalendarDay(state, scene) === null
        || !(state.kalenderDag > thursdaySceneCalendarDay(state, scene)))
      && (!scene.etterValgDager || Number.isInteger(state.privatHistorie?.flaggDager?.[scene.etterValgDager.flagg]))
      && Object.entries(scene.conditions?.flagg || {}).every(([key, value]) => state.tidligereValg[key] === value));
  }

  /**
   * Scener spilleren kan stå i akkurat nå: riktig dag, fase, aktiv tråd
   * og eventuelle tidsankre fra faktisk spilte private valg.
   * @param {any} state
   * @param {any} content
   * @returns {any[]}
   */
  function getCandidateScenes(state, content) {
    if (isContinuationPaused(state, content)) return [];
    return content.scenes.filter((scene) =>
      (!content.fortsettelse || !Number.isInteger(scene.livsdagFra)) &&
      sceneDue(state, scene) &&
      scene.fase === state.fase &&
      isThreadPlayable(state, scene.threadId) &&
      state.spilteScener.indexOf(scene.id) === -1 &&
      (scene.tilgjengelighet === "start" || state.opplaasteScener.indexOf(scene.id) !== -1) &&
      conditionsMet(state, scene)
    );
  }

  /**
   * Beste neste scene: høyest prioritet vinner; lik prioritet avgjøres av
   * rekkefølgen i fortellingspakken (deterministisk, ingen tilfeldighet).
   * @param {any} state
   * @param {any} content
   * @returns {any|null}
   */
  function selectNextScene(state, content) {
    const candidates = getCandidateScenes(state, content);
    if (!candidates.length) return null;
    const closers = content.role.symposium?.faseAvslutning || [];
    return candidates.slice().sort((a, b) => Number(closers.includes(a.id)) - Number(closers.includes(b.id)) || (b.prioritet || 0) - (a.prioritet || 0))[0];
  }

  // Forutsigbar hverdagsbelastning. De forfattede effektene er fasit;
  // lavt overskudd kan i tillegg gjøre et allerede krevende valg tyngre.
  // Ingen tilfeldige straffer, ingen oppdiktede diagnoser eller jobbutfall.
  function applyCapacityLoad(state, choice, before) {
    const effort = Number(choice?.effekter?.meters?.energi || 0);
    const emotionalStrain = Number(choice?.effekter?.meters?.psyke || 0);
    if (effort <= -2 && before.energi <= 30) {
      state.meters.psyke = Math.max(0, state.meters.psyke - 1);
      if (before.psyke <= 30) {
        state.meters.handlingsrom = Math.max(0, state.meters.handlingsrom - 1);
        return "Lite energi og lavt psykisk overskudd gjorde det krevende valget tyngre (psyke −1, handlingsrom −1).";
      }
      return "Lite energi gjorde det krevende valget tyngre (psyke −1).";
    }
    if (emotionalStrain <= -2 && before.psyke <= 30) {
      state.meters.energi = Math.max(0, state.meters.energi - 1);
      return "Lavt psykisk overskudd gjorde den belastende situasjonen mer utmattende (energi −1).";
    }
    return null;
  }

  function capacityWarning(state) {
    const energy = Number(state?.meters?.energi);
    const psyche = Number(state?.meters?.psyke);
    if (!Number.isFinite(energy) || !Number.isFinite(psyche)) return "";
    if (energy <= 30 && psyche <= 30) return "Lav energi og lite psykisk overskudd: krevende valg kan også svekke handlingsrommet.";
    if (energy <= 30) return "Lite energi: fysisk krevende valg kan tære ekstra på psyken.";
    if (psyche <= 30) return "Lavt psykisk overskudd: prioriter støtte og restitusjon når du har mulighet.";
    return "";
  }

  // A missing Skills engine or unknown score fails closed for the bonus
  // choice only. The ordinary Life Story alternatives are always available.
  function getChoiceAvailability(choice) {
    if (!choice?.skills_requirement) return {
      available: true, required: 0, score: null, measured: false, label: ""
    };
    const skills = /** @type {any} */ (globalScope).CivicationSkills;
    return skills?.checkRequirement
      ? skills.checkRequirement(choice.skills_requirement)
      : { available: false, required: choice.skills_requirement.min_score,
          score: null, measured: false, label: "Skill" };
  }

  /**
   * Spilleren tar et valg: effekter skrives til Player State, valget
   * arkiveres, nye scener låses opp, scenen markeres spilt, og dagen
   * rykker videre til neste fase når fasen er tom.
   * Ugyldige scene-/valg-id-er er programmeringsfeil => throw (fail fast).
   * @param {any} state
   * @param {any} content
   * @param {string} sceneId
   * @param {string} choiceId
   * @returns {{ state: any, laasteOpp: string[], faseSkifte: boolean, dagFerdig: boolean, konsekvensTekst: string|null }}
   */
  function applyChoice(state, content, sceneId, choiceId) {
    const scene = content.scenes.find((s) => s.id === sceneId);
    if (!scene) throw new Error(`[LifestoryRunner] ukjent scene "${sceneId}"`);
    if (state.spilteScener.indexOf(scene.id) !== -1) {
      throw new Error(`[LifestoryRunner] scenen "${sceneId}" er allerede spilt`);
    }
    const choice = (scene.valg || []).find((c) => c.id === choiceId);
    if (!choice) throw new Error(`[LifestoryRunner] ukjent valg "${choiceId}" i scenen "${sceneId}"`);
    if (!getChoiceAvailability(choice).available) {
      throw new Error(`[LifestoryRunner] valget "${choiceId}" krever dokumentert Skills-praksis`);
    }

    // Symposium-pakken tillater aldri at en fremtidig eller avvist scene
    // skriver et møte/valg inn i historien (inkludert gamle DOM-knapper).
    if (state.dagFerdig || !getCandidateScenes(state, content).some((s) => s.id === sceneId)) {
      throw new Error(`[LifestoryRunner] scenen "${sceneId}" er ikke tilgjengelig nå`);
    }

    const people = State.lockScenePeople(state, content, scene, choice);
    const capacityBefore = { energi: state.meters.energi, psyke: state.meters.psyke };
    State.applyEffects(state, choice.effekter);
    const capacityNote = applyCapacityLoad(state, choice, capacityBefore);
    const consequenceText = [choice.konsekvensTekst
      ? State.presentText(state, content, choice.konsekvensTekst) : null, capacityNote]
      .filter(Boolean).join(" ") || null;

    // Runneren fører trådens spor: siste scene. Steg (step) endres kun
    // eksplisitt via effekter.threads.stepDelta — ingen gjetting.
    const ts = state.threadState[scene.threadId];
    if (ts) ts.lastSceneId = scene.id;

    const laasteOpp = [];
    for (const target of choice.laaserOpp || []) {
      if (state.opplaasteScener.indexOf(target) === -1 && state.spilteScener.indexOf(target) === -1) {
        state.opplaasteScener.push(target);
        laasteOpp.push(target);
      }
    }

    state.spilteScener.push(scene.id);
    const entry = {
      dag: state.dag,
      // Fortellingsdag på tvers av jobbroller, uavhengig av shell-kalender.
      livsdag: state.livsdag || state.dag,
      rolle: state.rolle,
      fase: state.fase,
      sceneId: scene.id,
      sceneTittel: State.presentText(state, content, scene.tittel),
      threadId: scene.threadId,
      valgId: choice.id,
      valgTekst: State.presentText(state, content, choice.tekst)
    };
    if (scene.id === "d3_kveld_jonas_fast_greie" && choice.id === "avtal_torsdag_seks") {
      const calendar = /** @type {any} */ (globalScope).CivicationCalendar;
      const day = calendar?.getClock?.()?.dayIndex;
      const bookedDay = Number.isSafeInteger(day) && day === state.kalenderDag
        ? calendar?.nextWeekdayAfter?.(day, 4) : null;
      if (Number.isSafeInteger(bookedDay)) Object.assign(entry, { torsdagKalenderDag: bookedDay });
    }
    if (scene.id === "wave_e_c01_torsdag_butikk" || scene.id === "wave_e_c01_torsdag_vakt") {
      const calendar = /** @type {any} */ (globalScope).CivicationCalendar;
      const day = thursdayBooking(state)?.torsdagKalenderDag;
      if (Number.isSafeInteger(day) && calendar?.getClock?.()?.dayIndex === day && state.kalenderDag === day) {
        const employment = calendar.snapshotThursdayEmployment?.();
        if (employment) Object.assign(entry, { torsdagArbeidsdag: day, torsdagArbeidsforhold: employment });
      }
    }
    if (Object.keys(people).length) entry.personRepresentanter = people;
    if (consequenceText) entry.konsekvensTekst = consequenceText;
    state.arkiv.push(entry);
    // Legacy Wave stories capture shared history when played. Otherwise
    // selectRole adds the missing C02/C03/C06/C07/C17/C23 entries on reload,
    // changing the saved private history without a new player choice.
    if (/^wave_[abcdefg]_c(?:01|02|03|05|06|07|17|23)_/.test(scene.id)) State.capturePrivateStory(state);
    // Longer personal day-8–21 histories keep their incremental archive path.
    else if (/^wave_e_life21_/.test(scene.id) || content.personalOnly) State.recordPrivateScene(state, entry);

    const progress = advance(state, content);
    return {
      state,
      laasteOpp,
      faseSkifte: progress.faseSkifte,
      dagFerdig: state.dagFerdig,
      konsekvensTekst: consequenceText
    };
  }

  /**
   * Går videre i dagen: hopper over tomme faser til det finnes en scene,
   * eller avslutter dagen når siste fase er tom.
   * @param {any} state
   * @param {any} content
   * @returns {{ faseSkifte: boolean }}
   */
  function advance(state, content) {
    if (isContinuationPaused(state, content)) return { faseSkifte: false };
    let faseSkifte = false;
    while (!getCandidateScenes(state, content).length) {
      const index = content.faser.findIndex((f) => f.id === state.fase);
      if (index === -1) throw new Error(`[LifestoryRunner] ukjent fase "${state.fase}"`);
      if (index >= content.faser.length - 1) {
        completeDay(state);
        return { faseSkifte };
      }
      state.fase = content.faser[index + 1].id;
      faseSkifte = true;
    }
    return { faseSkifte };
  }

  /**
   * Avslutter dagen (idempotent) og returnerer oppsummeringen.
   * @param {any} state
   * @returns {ReturnType<typeof getDaySummary>}
   */
  function completeDay(state) {
    state.dagFerdig = true;
    return getDaySummary(state);
  }

  /**
   * Starter neste dag: dag+1, første fase, nye dagsnapshot. Tråder hvis
   * startDag nå er nådd og som aldri har fått threadState, aktiveres.
   * Tråder som er completed/dormant/escalated beholder statusen sin —
   * de vekkes bare av eksplisitte threads-effekter, aldri automatisk.
   * Arkiv, tidligere valg og relasjoner beholdes urørt.
   * @param {any} state
   * @param {any} content
   * @returns {any} state
   */
  function startNextDay(state, content) {
    if (isContinuationPaused(state, content)) throw new Error("[LifestoryRunner] fortsettelsen er satt på pause");
    if (!state.dagFerdig) throw new Error("[LifestoryRunner] dagen er ikke ferdig — kan ikke starte neste dag");
    if (content.role.symposium && state.dag >= content.role.symposium.sisteDag && !hasPendingPrivateScenes(state, content)) throw new Error("[LifestoryRunner] neste kapittel må åpnes før neste dag");
    // Én sammenhengende fortellingstid for arkivet. Hver rolle beholder
    // dessuten sin lokale kapiteldag, som gjenopptas ved senere jobbbytte.
    state.livsdag = (Number.isInteger(state.livsdag) && state.livsdag > 0 ? state.livsdag : state.dag) + 1;
    state.dag += 1;
    state.fase = content.faser[0].id;
    state.dagFerdig = false;
    // Søvn gir moderat restitusjon, men visker ikke ut flere krevende
    // dager. Verdier over 85 senkes aldri; direkte valg kan gi mer hvile.
    const eveningEnergy = Number(state.meters.energi);
    if (Number.isFinite(eveningEnergy)) {
      state.meters.energi = Math.max(eveningEnergy, Math.min(85, eveningEnergy + 8));
      if (eveningEnergy <= 20) state.meters.psyke = Math.max(0, state.meters.psyke - 1);
    }
    for (const thread of content.threads) {
      const startDag = typeof thread.startDag === "number" ? thread.startDag : 1;
      if (startDag <= state.dag && thread.startVedValg !== true && !state.threadState[thread.id]) {
        state.threadState[thread.id] = { status: "active", step: 0, lastSceneId: null };
      }
    }
    state.dagStartMeters = Object.assign({}, state.meters);
    state.dagStartThreadStatus = State.snapshotThreadStatus(state.threadState);
    // Hopp frem til første fase med innhold; en tom dag avsluttes trygt
    // (dagFerdig igjen) i stedet for å krasje.
    advance(state, content);
    return state;
  }

  /**
   * Oppsummering av dagen: hva spilleren gjorde, hvordan målerne flyttet
   * seg siden morgenen, og hvilke tråder som skiftet status i løpet av
   * dagen. Leser bare state.
   * @param {any} state
   * @returns {{ dag: number, valg: any[], meterEndringer: Record<string, number>, traader: { fullfoert: string[], eskalert: string[], hvilende: string[] } }}
   */
  function getDaySummary(state) {
    /** @type {Record<string, number>} */
    const meterEndringer = {};
    for (const [key, startValue] of Object.entries(state.dagStartMeters || {})) {
      const delta = (state.meters[key] || 0) - startValue;
      if (delta !== 0) meterEndringer[key] = delta;
    }
    /** @type {{ fullfoert: string[], eskalert: string[], hvilende: string[] }} */
    const traader = { fullfoert: [], eskalert: [], hvilende: [] };
    const startStatus = state.dagStartThreadStatus || {};
    for (const [id, ts] of Object.entries(state.threadState || {})) {
      if (ts.status === startStatus[id]) continue;
      if (ts.status === "completed") traader.fullfoert.push(id);
      else if (ts.status === "escalated") traader.eskalert.push(id);
      else if (ts.status === "dormant") traader.hvilende.push(id);
    }
    return {
      dag: state.dag,
      valg: state.arkiv.filter((entry) => entry.dag === state.dag),
      meterEndringer,
      traader
    };
  }

  /**
   * Alt «Min dag»-skjermen trenger, i én lesing: nå-scenen, aktive tråder,
   * det som venter senere i dag, og arkivet. Rent lesende.
   * @param {any} state
   * @param {any} content
   * @returns {{ scene: any|null, fase: any, aktiveTraader: any[], senereIDag: any[], dagsplan: any[], arkiv: any[], dagFerdig: boolean, oppsummering: any|null }}
   */
  function getView(state, content) {
    const fase = content.faser.find((f) => f.id === state.fase) || null;
    const faseIndex = content.faser.findIndex((f) => f.id === state.fase);
    const scene = state.dagFerdig ? null : selectNextScene(state, content);

    const aktiveTraader = Object.entries(state.threadState)
      .filter(([, ts]) => PLAYABLE_THREAD_STATUSES.indexOf(ts.status) !== -1)
      .map(([id, ts]) => {
        const thread = content.threads.find((t) => t.id === id);
        return thread ? Object.assign({}, thread, { status: ts.status, step: ts.step }) : null;
      })
      .filter(Boolean);

    const senereFaser = content.faser.slice(faseIndex + 1).map((f) => f.id);
    const senereIDag = content.scenes.filter((s) =>
      sceneDue(state, s) &&
      senereFaser.indexOf(s.fase) !== -1 &&
      s.tilgjengelighet === "start" &&
      isThreadPlayable(state, s.threadId) &&
      state.spilteScener.indexOf(s.id) === -1 &&
      conditionsMet(state, s)
    );

    const dagsplan = content.role?.dagsplan?.[String(state.dag)] || [];

    return {
      scene,
      fase,
      aktiveTraader,
      senereIDag,
      dagsplan,
      arkiv: state.arkiv.slice(),
      dagFerdig: !!state.dagFerdig,
      oppsummering: state.dagFerdig ? getDaySummary(state) : null
    };
  }

  /** Rollens symposium er en lesemodell over samme arkiv og flagg som
   * runneren bruker. Ingen separat hukommelse, klokke eller rollewrite.
   * @param {any} state @param {any} content @returns {any|null}
   */
  function getSymposium(state, content) {
    // A role without a bespoke chapter book still has a real, persisted life.
    // Keep legacy authored books unchanged; the fallback reads only canonical state.
    const configuredBook = content.role?.symposium || null;
    const book = configuredBook || {
      tittel: (content.role?.navn || "Rollen") + " – livshistorien",
      rollebroer: [], steder: [], moter: []
    };
    const selected = content.fortsettelse?.hovedtraad || state.tidligereValg[book.hovedtraadFlagg];
    const foreground = content.threads.find((t) => t.id === (selected || book.standardTraad));
    const bridges = (book.rollebroer || []).filter((b) => b.threadId === foreground?.id);
    const selectedRole = book.rollevalgFlagg && state.tidligereValg[book.rollevalgFlagg];
    const steder = book.steder || [];
    const timeline = state.arkiv.map((entry) => {
      const scene = content.scenes.find((s) => s.id === entry.sceneId);
      const sted = steder.find((p) => p.id === scene?.stedId) || null;
      const authoredPerson = content.role.personer.find((p) => p.id === scene?.avsender) || null;
      const cast = entry.personRepresentanter?.[authoredPerson?.id];
      const person = authoredPerson ? Object.assign({}, authoredPerson, { navn: cast?.navn || authoredPerson.navn }) : null;
      return Object.assign({}, entry, { sted, person });
    });
    // Without an authored Symposium contract, an eligible future scene is NOT
    // automatically a booked meeting. Do not invent appointments.
    const avtaler = !configuredBook ? [] : content.scenes.filter((s) =>
      s.dag >= state.dag && state.spilteScener.indexOf(s.id) === -1 &&
      isThreadPlayable(state, s.threadId) && conditionsMet(state, s)
    ).filter((s) => s.dag > state.dag || content.faser.findIndex((f) => f.id === s.fase) >= content.faser.findIndex((f) => f.id === state.fase))
      .map((s) => ({ id: s.id, dag: s.dag, fase: s.fase, tittel: s.tittel, sted: steder.find((p) => p.id === s.stedId) || null }));
    // Inactive role snapshots live in the same versioned Life Story state.
    // They hold completed, user-played events, never forecast chapters.
    const activeArchiveIds = new Set((state.arkiv || []).map((entry) => entry.sceneId + ":" + entry.valgId));
    const tidligereRoller = Object.entries(state.rolleTilstander || {})
      .filter(([roleId, snapshot]) => roleId !== state.rolle && Array.isArray(snapshot?.arkiv) && snapshot.arkiv.length)
      .map(([roleId, snapshot]) => ({
        rolle: roleId,
        // Shared private scenes are hydrated into the active role. Display them
        // once, not once again for each previously held job.
        tidslinje: snapshot.arkiv.filter((entry) => !activeArchiveIds.has(entry.sceneId + ":" + entry.valgId))
          .map((entry) => Object.assign({}, entry))
      }))
      .filter((entry) => entry.tidslinje.length)
      .map((entry) => Object.assign(entry, { antallValg: entry.tidslinje.length }));
    const rolleBytter = (state.rolleBytter || []).map((entry) => ({
      fra: entry.fra, til: entry.til, livsdag: entry.livsdag
    }));
    return {
      tittel: book.tittel,
      tidligereRoller,
      rolleBytter,
      kapitler: (state.kapittelArkiv || []).slice(),
      hovedtraad: foreground || null,
      rollebro: bridges.find((b) => b.role_scope === selectedRole) || (bridges.length === 1 ? bridges[0] : null),
      rollebroer: bridges,
      personer: content.role.personer.map((p) => Object.assign({}, p, { relasjon: state.relasjoner[p.id] })),
      steder,
      traader: content.threads.filter((t) => state.threadState[t.id]).map((t) => Object.assign({}, t, state.threadState[t.id])),
      tidslinje: timeline,
      moter: (book.moter || []).filter((m) => state.tidligereValg[m.avtalt] || state.tidligereValg[m.avslaatt]).map((m) => Object.assign({}, m, {
        sted: steder.find((p) => p.id === m.stedId),
        status: state.tidligereValg[m.avslaatt] ? "avslaatt" : state.tidligereValg[m.avbrutt] ? "avbrutt" : state.tidligereValg[m.gjennomfort] ? "gjennomfort" : "avtalt"
      })),
      avtaler
    };
  }

  /** The life-profile runtime owns identity, including Badge gates. */
  function hasContinuationRole(content, next) {
    const bridge = content.role.symposium?.rollebroer?.find((b) => b.role_scope === next.role_scope);
    const primary = /** @type {any} */ (globalScope).CivicationLifePositions?.getLifeContext?.()?.primary_life_position;
    return !!bridge && !!primary && primary.badge_id === bridge.badge_id && primary.label === bridge.navn;
  }

  function isContinuationPaused(state, content) {
    return !!content.fortsettelse && state.dag > content.fortsettelse.etterDag
      && !(state.dagFerdig && state.dag === content.role.symposium.sisteDag) && !hasContinuationRole(content, content.fortsettelse);
  }

  /** Old saves contain one id; new saves keep the complete ordered chapter chain. */
  function getContinuationIds(state) {
    const ids = state.fortsettelser === undefined ? (state.fortsettelseId ? [state.fortsettelseId] : []) : state.fortsettelser;
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !id) || new Set(ids).size !== ids.length
      || (ids.length ? ids[ids.length - 1] !== state.fortsettelseId : !!state.fortsettelseId)) {
      throw new Error("[LifestoryRunner] ugyldig kapittelrekkefølge");
    }
    return ids.slice();
  }

  function canStartContinuation(state, content, next) {
    const ids = getContinuationIds(state);
    return !!next && !ids.includes(next.id) && state.dagFerdig && state.dag === content.role.symposium.sisteDag
      && state.dag === next.etterDag
      && (content.fortsettelse ? state.fortsettelseId === content.fortsettelse.id && next.etterFortsettelser?.includes(content.fortsettelse.id)
        : !ids.length && !next.etterFortsettelser && state.tidligereValg[content.role.symposium.hovedtraadFlagg] === next.fraTraad)
      && hasContinuationRole(content, next);
  }

  /** Called after loading/validation, and rechecks identity after async IO. */
  function startContinuation(state, baseContent, mergedContent, id, ending) {
    const next = baseContent.role.symposium?.fortsettelser?.find((n) => n.id === id);
    if (!canStartContinuation(state, baseContent, next) || mergedContent.fortsettelse?.id !== id || !ending) {
      throw new Error("[LifestoryRunner] fortsettelsen er ikke tilgjengelig nå");
    }
    state.kapittelArkiv = (state.kapittelArkiv || []).concat([{ tittel: State.presentText(state, baseContent, baseContent.role.symposium.tittel),
      fraDag: baseContent.fortsettelse ? baseContent.fortsettelse.etterDag + 1 : 1, tilDag: state.dag,
      ending: JSON.parse(JSON.stringify(ending)) }]);
    state.fortsettelser = getContinuationIds(state).concat(id);
    state.fortsettelseId = id;
    return startNextDay(state, mergedContent);
  }

  const api = {
    capacityWarning,
    sceneDue,
    hasPendingPrivateScenes,
    getContinuationIds,
    canStartContinuation,
    startContinuation,
    isContinuationPaused,
    conditionsMet,
    isThreadPlayable,
    getCandidateScenes,
    selectNextScene,
    getChoiceAvailability,
    applyChoice,
    advance,
    completeDay,
    startNextDay,
    getDaySummary,
    getView,
    getSymposium
  };
  /** @type {any} */ (globalScope).CivicationLifestoryRunner = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
