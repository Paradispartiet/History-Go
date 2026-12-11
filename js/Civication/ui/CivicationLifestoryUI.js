// js/Civication/ui/CivicationLifestoryUI.js
//
// Civication Life Story System — «Min dag»-visningen.
// Hovedskjermen i det nye fortellingssystemet: NÅ-scenen med valg, aktive
// tråder, kalender/senere i dag og arkiv. Innboks er ikke spillet; innboks
// er arkiv — spillet er scenen du står i nå.
//
// Kun visning og interaksjon: all sannhet bor i Player State
// (CivicationLifestoryState) og all fremdrift går gjennom Day Runner
// (CivicationLifestoryRunner). Rendrer i #civiLifestoryPanel og gjør
// ingenting hvis panelet ikke finnes på siden.

(function () {
  "use strict";

  // Startkontrakten (dashboardet/SYSTEM_MAP): du starter ARBEIDSLEDIG.
  // Jobb kommer via quiz/merker -> jobbtilbud i skallet -> maybeAdoptShellRole
  // bytter til jobbens rolle. Arealplanlegger er pilotrolle, ikke standard.
  const DEFAULT_ROLE_ID = "arbeidsledig";
  const ROLE_STORAGE_KEY = "civication_lifestory_role_v1";
  const WAVE_A_SCENE_ID = /^wave_[ab]_(c01|c02|c03|c05|c06|c07|c17|c23)_/;
  const WAVE_A_TITLES = {
    c01: "Jobbtap og verdighet", c02: "Muligheten uten garanti",
    c03: "Drømmen og regningene", c05: "Byråkratiet og personen",
    c06: "Faglig integritet", c07: "Tilhørighet mot frihet",
    c17: "Å arbeide seg tom", c23: "Feilen som ikke forsvinner"
  };
  const WAVE_A_THREAD_ID = /^wave_[ab]_c(?:01|02|03|05|06|07|17|23)$/;


  /**
   * DEV-/TESTVERKTØY — ikke produktflate. Roller velges aldri av spilleren;
   * de fortjenes gjennom quiz (se startkontrakten i civication-life-story-
   * system.md). ?lifestoryRole=<id> tvinger en rolle for utvikling/innholds-
   * arbeid/tester kun for gjeldende URL/lasting. En testrolle må aldri
   * bli en permanent overstyring av spillerens ekte jobb ved senere besøk.
   * @returns {string|null}
   */
  function resolveExplicitRoleId() {
    let fromUrl = null;
    try {
      fromUrl = new URLSearchParams(window.location.search || "").get("lifestoryRole");
    } catch { /* blokkert URL => følg skall-jobben */ }
    return fromUrl && fromUrl.trim() ? fromUrl.trim() : null;
  }

  const EXPLICIT_ROLE_ID = resolveExplicitRoleId();

  // Den gamle testrollen var en lokal nøkkel som også ble kopiert til
  // kontoens skylagring. Fjern den ETTER at sky-backupen er gjenopprettet,
  // ellers kan bootstrap legge nøkkelen tilbake ved neste innlogging.
  // Dette berører aldri faktisk jobb eller lagret Life Story-progresjon.
  let legacyRoleRetirement = null;
  function retireLegacyRoleOverride() {
    if (!legacyRoleRetirement) legacyRoleRetirement = (async () => {
      await window.CivicationCloudSave?.ready;
      try {
        if (window.localStorage?.getItem(ROLE_STORAGE_KEY) === null) return;
        window.localStorage.removeItem(ROLE_STORAGE_KEY);
        window.CivicationCloudSave?.schedule?.();
      } catch { /* blokkert lagring: la øvrig spillstart fortsette */ }
    })();
    return legacyRoleRetirement;
  }

  /**
   * Rollen Min dag spiller akkurat nå. Starter som eksplisitt valg eller
   * standardrollen; kan senere byttes av maybeAdoptShellRole når skallet
   * booter eller spilleren tar en jobb. Ukjent rolle-id feiler fast i
   * Content.loadContent (manifest-oppslag) — ingen stille fallback.
   */
  // Ved nettleseromstart gjenopptas aktiv lagret rolle før shellen booter.
  // Ellers ville standardrollen lage et unødvendig bytte på hver reload.
  const persistedRoleId = /** @type {any} */ (window).CivicationLifestoryState?.load?.()?.rolle;
  let currentRoleId = EXPLICIT_ROLE_ID || persistedRoleId || DEFAULT_ROLE_ID;

  /** @type {any} */ let content = null;
  /** @type {any} */ let baseContent = null;
  let continuing = false;
  let continuationError = "";
  /** @type {any} */ let state = null;
  /** @type {Promise<void>|null} */ let loading = null;
  // Jobbresolver og oppstart kan laste innhold samtidig. Siste rolle vinner.
  let roleLoadSequence = 0;
  let dayAdvancePending = false;
  // Compare generated markup with generated markup, not browser-serialized
  // DOM (which normalizes entities and includes open/focus attributes).
  // Weak keys keep this read-only view cache tied to the mounted summary.
  /** @type {WeakMap<Element, string>} */
  const summaryMarkup = new WeakMap();
  /** @type {WeakMap<Element, string>} */
  const choiceRoles = new WeakMap();
  let choiceActionDepth = 0;
  /** Siste konsekvenstekst (fortellingsmessig feedback etter et valg). */
  /** @type {{ tekst: string, valgTekst: string, sceneId: string, choiceId: string, deltas: Array<{ key: string, label: string, delta: number }>, dramatisert: boolean }|null} */ let sisteKonsekvens = null;

  /**
   * @param {unknown} value
   * @returns {string}
   */
  function escapeHtml(value) {
    const State = /** @type {any} */ (window).CivicationLifestoryState;
    return escapeLiteral(State?.presentText && content && state ? State.presentText(state, content, value) : value);
  }

  function escapeLiteral(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function humanizeId(id) {
    return String(id || "")
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^./, (c) => c.toUpperCase());
  }

  function formatThreadStatus(status) {
    return ({ active: "Aktiv", escalated: "Eskalert", dormant: "Hvilende", completed: "Fullført" })[status] || humanizeId(status);
  }

  function formatThreadTitle(thread) {
    if (!thread) return "Ukjent tråd";
    return thread.tittel || humanizeId(thread.id);
  }

  function formatMeterName(key) {
    const person = (content?.role?.personer || []).find((p) => p.id === key);
    if (person) return person.navn;
    return ({ psyke: "Psyke", energi: "Energi", penger: "Penger", integritet: "Integritet", synlighet: "Synlighet", handlingsrom: "Handlingsrom" })[key] || humanizeId(key);
  }

  function formatMeterDelta(delta) {
    const value = Number(delta.delta);
    return formatMeterName(delta.key) + " " + (value > 0 ? "+" : "") + value;
  }

  function snapshotMetersAndRelations() {
    return { meters: Object.assign({}, state.meters), relasjoner: Object.assign({}, state.relasjoner) };
  }

  function diffMetersAndRelations(before) {
    const deltas = [];
    for (const group of ["meters", "relasjoner"]) {
      for (const [key, oldValue] of Object.entries(before[group] || {})) {
        const nextValue = group === "meters" ? state.meters[key] : state.relasjoner[key];
        const delta = Number(nextValue) - Number(oldValue);
        if (delta !== 0) deltas.push({ key, label: formatMeterName(key), delta });
      }
    }
    return deltas;
  }

  function getPanel() {
    return document.getElementById("civiLifestoryPanel");
  }

  /**
   * Last riktig rolles fortelling fra den ene Player State-lagringen.
   * Jobbbytte arkiverer forrige rolletilstand i samme save; retur fortsetter
   * dens kapitler, relasjoner og valg. Ingen jobb-resolver kobles ut.
   * @param {string} roleId
   */
  async function loadRole(roleId, stillCurrent = () => true) {
    await retireLegacyRoleOverride();
    const Content = /** @type {any} */ (window).CivicationLifestoryContent;
    const State = /** @type {any} */ (window).CivicationLifestoryState;
    const sequence = ++roleLoadSequence;
    const base = await Content.loadContent(roleId);
    if (sequence !== roleLoadSequence || !stillCurrent()) return;
    const saved = State.selectRole(State.load(), base);
    // Restore content before reconciliation, even before the shell has booted.
    let restored = base;
    if (saved.fortsettelseId || saved.fortsettelser) {
      const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
      for (const id of Runner.getContinuationIds(saved)) restored = await Content.loadContinuation(restored, id);
    }
    if (sequence !== roleLoadSequence || !stillCurrent()) return;
    baseContent = base;
    content = restored;
    state = saved;
    State.reconcileContent(state, content);
    prepareStoryDay();
    State.bindPersonTypes?.(state, content, null);
    State.save(state);
    syncQueuedSkills();
    currentRoleId = roleId;
    sisteKonsekvens = null;
    continuationError = "";
    // The selected role is already persisted here; the asynchronous shell
    // adoption must now make any eligible private scenes in the *former*
    // role snapshot visible without waiting for another profile event.
    window.CivicationWaveAPrivateRoleBridge?.refresh?.();
    ensureCalendarCheckpoint();
    syncToShellCalendar();
    await refreshPersonTypes();
  }

  /** The existing History Go bridge owns collection and canonical identity.
   * This UI binds the authored type pool once; render itself stays read-only.
   */
  async function refreshPersonTypes() {
    const bridge = /** @type {any} */ (window).CivicationHistoryPeopleBridge;
    if (!state || !content || !bridge || !content.role.personer?.some(p => p.persontype)) return;
    const currentState = state, currentContent = content;
    try {
      await bridge.load();
      if (state !== currentState || content !== currentContent) return;
      const State = /** @type {any} */ (window).CivicationLifestoryState;
      syncSharedPrivateState(State.load());
      State.bindPersonTypes(state, content, bridge);
      State.save(state);
      render();
    } catch (error) {
      console.warn("[CivicationLifestoryUI] History Go-personer kunne ikke lastes", error);
    }
  }

  async function ensureLoaded() {
    await retireLegacyRoleOverride();
    if (content && state) return;
    if (!loading) {
      if (!EXPLICIT_ROLE_ID) currentRoleId = window.CivicationLifestoryState?.load?.()?.rolle || currentRoleId;
      loading = loadRole(currentRoleId);
    }
    return loading;
  }

  // ---- Skall-jobb -> Life Story-rolle ----
  // Uten dev-parameteren følger Min dag skallets aktive jobb: tar
  // spilleren Renholder-jobben, spiller Life Story renholder. Mappingen er
  // canonical resolver (CivicationCareerRoleResolver) + role_scope-binding i
  // lifestory-manifestet — se resolveRoleIdForActivePosition. Jobb uten
  // Uten egen Life Story-pakke ledes spilleren til den felles innboksen.
  // Den tidligere fortellingen beholdes i lagringen, men spilles ikke som
  // om spilleren fortsatt hadde den gamle jobben.
  /** Memo: siste sjekkede jobb, så updateProfile-burster ikke koster noe. */
  let lastAdoptKey = null;
  let adopting = false;
  let adoptAgain = false;
  /** @type {{ status: string, title: string }|null} */
  let shellStory = null;

  function activePositionKey() {
    return JSON.stringify(window.CivicationState?.getActivePosition?.() || null);
  }

  function shellStoryUnavailable() {
    return !!shellStory && !["ready", "private-only"].includes(shellStory.status);
  }

  async function maybeAdoptShellRole() {
    if (EXPLICIT_ROLE_ID) return; // dev-parameteren vinner alltid
    if (adopting) { adoptAgain = true; return; }
    if (!window.CivicationState?.getActivePosition) return;
    // Ikke memoiser før resolveren finnes — den injiseres av shell-loaderen,
    // og en tidlig updateProfile skal ikke låse sjekken for godt.
    const active = /** @type {any} */ (window).CivicationState?.getActivePosition?.();
    const adoptKey = activePositionKey();
    if (adoptKey === lastAdoptKey && ["ready", "private-only", "unavailable"].includes(shellStory?.status)) return;
    const title = String(active?.title || "jobben din");
    shellStory = { status: "loading", title };
    render();
    if (active && !window.CivicationCareerRoleResolver?.resolveCareerRoleScope) {
      shellStory = { status: "error", title };
      render();
      return;
    }
    adopting = true;
    try {
      const Content = /** @type {any} */ (window).CivicationLifestoryContent;
      const mapped = active ? await Content.resolveRoleIdForActivePosition(active) : DEFAULT_ROLE_ID;
      const stillCurrent = () => activePositionKey() === adoptKey;
      if (!stillCurrent()) { adoptAgain = true; return; }
      if (mapped) {
        // Restore the whole authored work pack when employment changes back
        // from a job with no dedicated story, even if the role ID is unchanged.
        if (mapped !== currentRoleId || !state || !content || content.personalOnly) {
          await loadRole(mapped, stillCurrent);
        }
      } else {
        // An earned formal job never turns into unemployment simply because
        // its work-specific storytelling has not been authored yet.
        // Show shared private scenes (and established C01/C05 relationships),
        // never stale NAV or employer mail from the prior role.
        if (!state || !content) await loadRole(currentRoleId, stillCurrent);
        if (!stillCurrent()) { adoptAgain = true; return; }
        content = await Content.makePersonalOnlyContent(content);
      }
      if (!stillCurrent()) { adoptAgain = true; return; }
      shellStory = { status: mapped ? "ready" : "private-only", title };
      lastAdoptKey = adoptKey;
      syncToShellCalendar();
      window.dispatchEvent(new Event("civi:lifestoryChanged"));
    } catch (error) {
      shellStory = { status: "error", title };
      console.warn("[CivicationLifestoryUI] kunne ikke følge skall-jobben", error);
    } finally {
      adopting = false;
      render();
      if (adoptAgain) { adoptAgain = false; maybeAdoptShellRole(); }
    }
  }

  // Pausing preserves the unanswered phase, including after a reload.
  function hasPausedScene() {
    const threadState = Object.fromEntries(Object.entries(state.threadState).map(([id, ts]) =>
      [id, ts.status === "dormant" && state.tidligereValg["wa_paused_" + id]
        ? { ...ts, status: state.tidligereValg["wa_paused_" + id] } : ts]));
    return window.CivicationLifestoryRunner.getCandidateScenes({ ...state, threadState }, content).length > 0;
  }

  function prepareStoryDay() {
    const Runner = window.CivicationLifestoryRunner;
    if (!state.dagFerdig && !Runner.selectNextScene(state, content) && !hasPausedScene()) {
      Runner.advance(state, content);
    }
  }

  const RETAIL_OPENING = "apning_01_forste_okt";
  const AUTHORED_PHASES = { morgen: "morning", formiddag: "forenoon", ettermiddag: "afternoon", kveld: "evening" };
  // The shared four-part story format has no lunch chapter. Keep the original
  // scene and its saved ID, but use the calendar's actual lunch window.
  const LUNCH_STORY_IDS = new Set(["lunsj_01_pausen", "d2_lunsj_02_ut_i_lufta", "d2_formiddag_maten"]);
  // Place known work and handover scenes on the live game clock. The authored
  // chapter phases remain intact for standalone play and previously saved choices.
  const LILLEBORG_SCHEDULED_STORY_PHASES = new Map([
    ["wave_e_life21_d9_utkastet", "afternoon"],
    ["wave_e_life21_d9_runden", "afternoon"],
    ["wave_e_life21_d9_meldingen", "afternoon"],
    ["ren_u2_d11_soel", "forenoon"],
    ["ren_u2_d11_rengjor", "workday"], ["ren_u2_d11_avklaring", "workday"],
    ["ren_u2_d12_metode", "forenoon"],
    ["ren_u2_d12_arbeid", "workday"], ["ren_u2_d12_veiledning", "workday"],
    ["ren_u2_d13_tilkomst", "forenoon"],
    ["ren_u2_d13_lagerarbeid", "workday"], ["ren_u2_d13_sperret", "workday"],
    ["ren_u2_d14_rapport", "afternoon"],
    ["ren_u2_d14_kari_mottak", "evening"], ["ren_u2_d14_utkast", "evening"], ["ren_u2_d14_ukeslutt", "evening"],
    ["ren_u3_d15_arbeid", "workday"], ["ren_u3_d15_lonnsstatus", "evening"],
    ["ren_u3_d16_materiell", "forenoon"],
    ["ren_u3_d16_kjent_rute", "workday"], ["ren_u3_d16_mangel", "workday"],
    ["ren_u3_d17_klage", "forenoon"],
    ["ren_u3_d17_etterkontroll", "workday"], ["ren_u3_d17_avklaring", "workday"],
    ["ren_u3_d18_hms", "forenoon"],
    ["ren_u3_d18_utforsel", "workday"], ["ren_u3_d18_avvent", "workday"],
    ["ren_u3_d19_tilkomst", "forenoon"],
    ["ren_u3_d19_romarbeid", "workday"], ["ren_u3_d19_opptatt", "workday"],
    ["ren_u3_d20_avstemming", "forenoon"],
    ["ren_u3_d20_sporbar_liste", "workday"], ["ren_u3_d20_uavklart_liste", "workday"],
    ["ren_u3_d21_ukeoversikt", "forenoon"], ["ren_u3_d21_rapport", "afternoon"],
    ["ren_u3_d21_mottak", "evening"], ["ren_u3_d21_utkast", "evening"], ["ren_u3_d21_ukeslutt", "evening"]
  ]);
  function mappedLilleborgStoryPhase(scene) {
    const target = LILLEBORG_SCHEDULED_STORY_PHASES.get(scene?.id);
    return target && mappedStoryRhythmKind(scene) === "cleaning-calendar" ? target : null;
  }

  function storyTargetPhase(scene) {
    const mappedPhase = mappedLilleborgStoryPhase(scene);
    if (mappedPhase) return mappedPhase;
    return LUNCH_STORY_IDS.has(scene?.id) ? "lunch" : AUTHORED_PHASES[scene?.fase];
  }

  const JOBLESS_STORY_BY_MAIL = Object.freeze({
    arbeidsledig_nav_001: "d1_nav_dokumentene",
    arbeidsledig_nav_002: "meldekort_01_fristen",
    arbeidsledig_soknad_001: "soknad_01_hullet",
    arbeidsledig_rytme_001: "rytme_01_dagen_flyter"
  });

  function hasIntegratedJoblessStory() {
    return !EXPLICIT_ROLE_ID && !!getPanel() && !!window.CivicationState?.getActivePosition
      && !window.CivicationState.getActivePosition() && getShellDay() !== null
      && !["unavailable", "error"].includes(shellStory?.status);
  }

  // Reserve the authored choices while booting a fresh first day. After
  // that, use that particular choice's saved receipt, not merely the day
  // number: a fallback mail without an authored answer must stay available.
  function reservesJoblessStoryMail(mailId) {
    if (!Object.prototype.hasOwnProperty.call(JOBLESS_STORY_BY_MAIL, mailId) || !hasIntegratedJoblessStory()) return false;
    const saved = state || window.CivicationLifestoryState?.load?.();
    if (getShellDay() === 1 && (!saved || (saved.rolle === DEFAULT_ROLE_ID && saved.dag === 1 && saved.livsdag === 1))) {
      return true;
    }
    return saved?.rolle === DEFAULT_ROLE_ID && saved.spilteScener?.includes(JOBLESS_STORY_BY_MAIL[mailId]) === true;
  }

  function isJoblessStoryDay() {
    const day = getShellDay();
    // Returning to the jobless role can resume chapter day 1 on life day 22.
    // The authored chapter counter must not bypass the shared clock.
    const resumedRole = state?.rolleBytter?.at(-1)?.til === DEFAULT_ROLE_ID;
    return hasIntegratedJoblessStory() && !shellStoryUnavailable() && state?.rolle === DEFAULT_ROLE_ID
      && day !== null && (state.dag === day || resumedRole) && state.livsdag === day && state.kalenderDag === day;
  }

  function isJoblessRhythmPilot() {
    return isJoblessStoryDay() && typeof window.CivicationDayProgression?.advancePhaseIfReady === "function";
  }

  // An authored day with a future scene or an already-made choice keeps its
  // usual rhythm. Only a genuinely empty simulated day needs private mail.
  function usesJoblessPrivateFallback() {
    const day = getShellDay();
    return hasIntegratedJoblessStory() && !shellStoryUnavailable()
      && state?.rolle === DEFAULT_ROLE_ID && day !== null && state.kalenderDag === day
      && state.dagFerdig === true && state.livsdag >= 21
      && !(state.arkiv || []).some(entry => entry.livsdag === day);
  }

  // A private message from a friend can wait until the lights come back on.
  // Its choice remains pending; work, deadlines and real inbox gates do not
  // become leisure. Apply the same rule to Min dag and its inbox projection.
  function storyDeferredByCulture(scene, occupation = window.CivicationSpatialDayBridge?.activeCultureWindow?.()) {
    return !!occupation && !!scene && storyTargetPhase(scene) === occupation.toPhase
      && scene.visningstype === "melding" && scene.avsender === "venn"
      && (content?.threads || []).some(t => t.id === scene.threadId && t.type === "privatliv");
  }

  function calendarStoryCheckpoint(phase) {
    const jobless = isJoblessRhythmPilot();
    if (!state || !content || state.dagFerdig || phase === "day_end") return null;
    const retail = hasRetailCalendarRhythm();
    const scene = window.CivicationLifestoryRunner?.selectNextScene?.(state, content);
    const mappedRhythm = mappedStoryRhythmKind(scene);
    if (!jobless && !retail && !mappedRhythm) return null;
    return scene && !storyWaitPhase(scene) && !storyDeferredByCulture(scene) ? {
      id: (jobless ? "jobless-story:" : retail ? "retail-story:" : mappedRhythm + "-story:") + scene.id,
      subject: window.CivicationLifestoryState.presentText(state, content, scene.tittel),
      body: "Denne hendelsen spilles i Min dag."
    } : null;
  }

  function calendarWaitKind(scene = null) {
    if (hasRetailCalendarRhythm()) return "retail";
    if (isJoblessRhythmPilot() || (usesJoblessPrivateFallback() &&
        typeof window.CivicationDayProgression?.advancePhaseIfReady === "function")) return "jobless";
    const phase = window.CivicationCalendar?.getPhase?.();
    const canFinishEvening = state?.dagFerdig === true
      && ["lunch", "afternoon", "dinner", "evening"].includes(phase);
    return typeof window.CivicationDayProgression?.advancePhaseIfReady === "function"
      ? mappedStoryRhythmKind(scene, canFinishEvening) : null;
  }

  function ownsCalendarWait() {
    const scene = state && content && window.CivicationLifestoryRunner?.selectNextScene?.(state, content);
    return !!calendarWaitKind(scene);
  }

  let calendarAdvanceInFlight = false;
  function calendarWaitDestination(phase, attr) {
    const progression = window.CivicationDayProgression;
    const phases = window.CivicationCalendar?.DAY_PHASES || [];
    const from = phases.indexOf(window.CivicationCalendar?.getPhase?.());
    const to = phases.indexOf(phase);
    const followsQueue = attr === "museum-private" || attr === "cleaning-calendar" || usesJoblessPrivateFallback();
    const queued = followsQueue && from >= 0 && to > from
      ? phases.slice(from + 1, to).find(step => progression?.getOpenItemsForPhase?.(step)?.length)
      : null;
    const bridge = window.CivicationSpatialDayBridge;
    const advice = bridge?.culturePhaseAdvanceAdvice?.(queued || phase);
    const laterPlan = queued && !advice ? bridge?.culturePhaseAdvanceAdvice?.(phase) : null;
    return { stop: advice?.phase || queued || phase, advice, laterPlan };
  }

  function renderCalendarWait(phase, scene = null) {
    const attr = calendarWaitKind(scene) || (isJoblessStoryDay() ? "jobless" : mappedStoryRhythmKind(scene));
    const progression = window.CivicationDayProgression;
    const inspection = progression?.inspect?.();
    const ready = inspection?.canAdvance;
    const waitingForPrivateDay = inspection?.reason === "restoring_private_day";
    const { stop: displayPhase, advice, laterPlan } = calendarWaitDestination(phase, attr);
    const phases = window.CivicationCalendar?.DAY_PHASES || [];
    const ownsWait = ownsCalendarWait();
    const freeDay = usesJoblessPrivateFallback();
    const work = window.CivicationWorkdayRuntime?.getRuntime?.();
    const cleaningOnShift = attr === "cleaning-calendar" && ["forenoon", "workday"].includes(inspection?.phase)
      && work?.active === true && work.started_date === "calendar-day:" + getShellDay();
    const activeAction = cleaningOnShift && ownsWait && !ready && !waitingForPrivateDay
      ? window.CivicationNextActionSelector?.getCurrent?.() : null;
    // The same case can be open in the inbox while its current work row
    // is still queued. Match its ID to this phase, never to a similar title.
    const inboxCurrent = activeAction?.source === "inbox" && [inspection?.pendingItem, inspection?.nextQueuedItem]
      .some(row => row?.id === activeAction.id && row.phase === inspection.phase);
    const phaseCurrent = activeAction?.source === "day_phase" && activeAction.phase === inspection.phase;
    const workAction = (phaseCurrent || inboxCurrent) && !activeAction.isStoryCheckpoint
      && (activeAction.isQueued || activeAction.isAnswerable) && activeAction.id && activeAction.subject ? activeAction : null;
    const canonicalSlot = workAction && (workAction.slot || inspection.phaseBundle?.items
      ?.find(row => row.id === workAction.id && row.phase === inspection.phase)?.slot);
    const nextWork = workAction ? '<p>' + escapeHtml(workAction.subject) + '</p>'
      + '<button class="civi-btn primary" type="button" data-lifestory-next-action data-cleaning-current-action="'
      + escapeHtml(workAction.id) + '">' + (canonicalSlot === "primary_work_mail"
        ? "Åpne arbeidsoppgaven" : "Åpne neste gjøremål") + '</button>' : "";

    const target = { forenoon: "formiddagen", workday: "arbeidsdagen", lunch: "lunsjen", afternoon: "ettermiddagen", dinner: "middagstid", evening: "kvelden", day_end: "dagslutt" }[displayPhase];
    const label = advice?.warning ? "Fortsett likevel til " + target
      : displayPhase === "day_end" && !advice ? "Avslutt dagen" : "Fortsett til " + target;
    const plan = advice || laterPlan;
    const planNote = plan ? '<p>' + escapeHtml(advice?.warning
      ? "Går du videre nå, rekker du ikke " + plan.title + "."
      : "Dagen stopper før avreise til " + plan.title + ".") + '</p>' : "";
    const currentPhaseTitle = freeDay && !advice && (!ready || !ownsWait)
      ? { morning: "Morgen", forenoon: "Formiddag", workday: "Arbeidsdag", lunch: "Lunsj",
          afternoon: "Ettermiddag", dinner: "Middag", evening: "Kveld" }[inspection?.phase || window.CivicationCalendar?.getPhase?.()]
      : null;
    const cal = window.CivicationCalendar;
    const now = cal?.getClock?.()?.currentMinutes;
    const lunchAt = cal?.getPhaseEndMinute?.(phases[phases.indexOf("lunch") - 1]);
    const freeMorning = freeDay && ownsWait && ready && !advice && inspection?.phase === "morning"
      && displayPhase === "lunch" && Number.isInteger(now) && Number.isInteger(lunchAt) && now < lunchAt;
    const afternoonAt = cal?.getPhaseEndMinute?.("lunch");
    const openMuseumLunch = attr === "museum-private" && ownsWait && ready && !advice
      && inspection?.phase === "lunch" && displayPhase === "afternoon"
      && Number.isInteger(now) && Number.isInteger(afternoonAt) && now < afternoonAt
      && window.CivicationWorkdayRuntime?.isWorkdayCompletedToday?.() === true;
    const time = minute => String(Math.floor(minute / 60)).padStart(2, "0") + "." + String(minute % 60).padStart(2, "0");
    const morningNote = freeMorning
      ? '<p>Kl. ' + time(now) + '. Lunsjen begynner kl. ' + time(lunchAt)
        + '. Du kan bruke kartet eller bli der du er før du går videre.</p>' : "";
    const lunchNote = openMuseumLunch
      ? '<p>Kl. ' + time(now) + '. Ettermiddagen begynner kl. ' + time(afternoonAt)
        + '. Du kan se deg om på kartet eller bli der du er.</p>' : "";
    const heading = openMuseumLunch ? "Du har lunsjpausen igjen" : freeMorning ? "Du har morgenen fri"
      : cleaningOnShift ? "På jobb på Lilleborg"
        : currentPhaseTitle || (displayPhase === "day_end" && !advice ? "Kvelden er ferdig" : "Neste: " + target);
    return '<section class="civi-lifestory-scene" data-' + attr + '-wait="' + phase + '"'
      + (freeMorning ? ' data-civi-free-morning' : '') + '>'
      + '<h3>' + heading + '</h3>'
      + planNote + morningNote + lunchNote
      + (!ownsWait || waitingForPrivateDay
        ? '<p role="status">Henter dagens hendelser …</p>'
        : !ready && window.CivicationNextActionUI?.open
          ? (nextWork || '<p>Se om det er en melding eller oppgave å følge opp før du går videre.</p><button class="civi-btn primary" type="button" data-lifestory-next-action>Se hva som gjenstår</button>')
          : '<button class="civi-btn primary" type="button" data-' + attr + '-advance="' + phase + '"'
          + ' data-calendar-destination="' + displayPhase + '"'
          + (advice ? ' data-calendar-stop="' + advice.phase + '" data-calendar-skip="' + String(advice.warning) + '"' : '')
          + (calendarAdvanceInFlight ? ' disabled' : '') + '>' + label + '</button>')
      + '</section>';
  }

  async function advanceCalendarTo(target, panel, keyboardActivated, renderedStop, renderedSkip, renderedDestination = null) {
    if (calendarAdvanceInFlight || !ownsCalendarWait() || window.CivicationSpatialDayBridge?.activeCultureWindow?.()) return;
    const cal = window.CivicationCalendar;
    const progression = window.CivicationDayProgression;
    const day = getShellDay();
    const phases = cal?.DAY_PHASES || [];
    const story = window.CivicationLifestoryRunner.getView(state, content);
    const { stop, advice } = calendarWaitDestination(target, calendarWaitKind(story.scene));
    if ((renderedDestination && stop !== renderedDestination) || (advice?.phase || null) !== renderedStop || (advice ? String(advice.warning) : null) !== renderedSkip) {
      render();
      return;
    }
    const to = phases.indexOf(stop);
    if (to < 0 || (target === "day_end" ? !story.dagFerdig : storyWaitPhase(story.scene) !== target)) return;
    calendarAdvanceInFlight = true;
    render();
    try {
      for (let i = 0; i < phases.length; i++) {
        const from = phases.indexOf(cal.getPhase());
        if (!ownsCalendarWait() || getShellDay() !== day || from < 0 || from >= to || !progression.inspect()?.canAdvance) break;
        const result = await progression.advancePhaseIfReady();
        if (!result?.advanced) break;
      }
    } catch (error) {
      console.warn("[Civication] Kunne ikke fortsette spilldagen", error);
    } finally {
      calendarAdvanceInFlight = false;
      render();
      if (!document.body.classList.contains("civi-mapmode") && !document.querySelector("#civiSectionPopup.is-open")) {
        revealNextDay(panel, keyboardActivated);
      }
    }
  }

  function isRetailRhythmPilot() {
    if (EXPLICIT_ROLE_ID || shellStoryUnavailable() || state?.rolle !== "ekspeditor" || ![1, 2, 3].includes(state.dag)) return false;
    const active = window.CivicationState?.getActivePosition?.();
    return window.CivicationCareerRoleResolver?.resolveCareerRoleScope?.(active) === "ekspeditor";
  }

  function retailClock() {
    if (!isRetailRhythmPilot()) return null;
    const cal = window.CivicationCalendar;
    const phase = cal?.getPhase?.();
    if (!cal?.DAY_PHASES?.includes(phase) || getShellDay() !== state.kalenderDag) return null;
    return { list: cal.DAY_PHASES, phase, cal };
  }

  function hasRetailCalendarRhythm() {
    return !!retailClock() && getShellDay() !== null
      && typeof window.CivicationDayProgression?.advancePhaseIfReady === "function";
  }

  // Run private scenes and the Lilleborg handover on the shared day clock,
  // without changing the saved phase of a standalone story.
  function mappedStoryRhythmKind(scene, finishedForToday = false) {
    if ((!scene && !finishedForToday) || EXPLICIT_ROLE_ID || shellStoryUnavailable() || !getShellDay()
        || getShellDay() !== state?.kalenderDag) return null;
    const privateThread = (content?.threads || []).some(t => t.id === scene?.threadId && t.type === "privatliv");
    const active = window.CivicationState?.getActivePosition?.();
    if ((privateThread || finishedForToday) && content?.personalOnly && active?.employer_context?.source === "museum_commute_pilot") {
      return "museum-private";
    }
    // This context is already persisted when the day-flow UI is still loading.
    const hasLilleborgShift = state?.rolle === "renholder" && active?.employer_context?.source === "renholder_commute_pilot"
      && active.employer_context.place_id === "lilleborg_fabrikker";
    const timedShiftScene = scene?.id === "ren_u2_d9_kari_mottak" || LILLEBORG_SCHEDULED_STORY_PHASES.has(scene?.id);
    return hasLilleborgShift && (privateThread || timedShiftScene || finishedForToday) ? "cleaning-calendar" : null;
  }

  function hasMappedCleaningPosition(active) {
    return active?.employer_context?.source === "renholder_commute_pilot"
      && window.CivicationDayFlow?.mappedWorkplace?.(active)?.id === "lilleborg_fabrikker";
  }

  // Authored order is not a second clock. An overdue choice stays playable
  // (notably in old saves); a future choice cannot be acted on or shown on the map.
  function onMappedCleaningMorning() {
    if (EXPLICIT_ROLE_ID || shellStoryUnavailable() || getShellDay() !== state?.kalenderDag) return false;
    return hasMappedCleaningPosition(window.CivicationState?.getActivePosition?.())
      && window.CivicationCalendar?.getPhase?.() === "morning";
  }

  function waitsForCleaningShift(scene) {
    const target = storyTargetPhase(scene);
    return !!target && target !== "morning" && onMappedCleaningMorning();
  }

  function workStoryCheckpoint(kind) {
    if (kind === "commute" && onMappedCleaningMorning() && !state.dagFerdig) {
      const scene = window.CivicationLifestoryRunner?.selectNextScene?.(state, content);
      if (storyTargetPhase(scene) === "morning"
          && content?.threads?.some(t => t.id === scene.threadId && t.type === "privatliv")) {
        return { subject: "Før du går til Lilleborg",
          body: "Gjør morgenvalget i Min dag før du drar på jobb." };
      }
    }
    return retailCheckpoint(kind);
  }

  function renderCleaningShiftWait() {
    const pending = window.CivicationDayFlow?.workplaceArrivalPending?.();
    const title = pending ? "Første stopp: Lilleborg" : "Du er framme på Lilleborg";
    const body = pending ? "Gå til arbeidsstedet før du tar fatt på dagens oppgaver."
      : "Start vakta når du er klar. Historien fortsetter når arbeidsdagen er i gang.";
    return '<section class="civi-lifestory-scene" data-cleaning-shift-wait><h3>' + title + '</h3><p>' + body + '</p>'
      + '<button class="civi-btn primary" type="button" data-lifestory-next-action>Se neste gjøremål</button></section>';
  }

  function storyWaitPhase(scene) {
    const target = storyTargetPhase(scene);
    if (!target || target === "morning" || (!isRetailRhythmPilot() && !isJoblessStoryDay() && !mappedStoryRhythmKind(scene))) return null;
    const cal = window.CivicationCalendar;
    const phase = cal?.getPhase?.();
    const clock = isRetailRhythmPilot() ? retailClock()
      : cal?.DAY_PHASES?.includes(phase) ? { list: cal.DAY_PHASES, phase } : null;
    if (!clock) {
      // The shell calendar can be mounted before its asynchronous phase layer.
      // Don't briefly offer a future scene while loading a saved morning.
      return cal?.getClock && cal?.setClock && !cal.DAY_PHASES ? target : null;
    }
    return clock.list.indexOf(clock.phase) < clock.list.indexOf(target) ? target : null;
  }

  function retailCheckpoint(kind) {
    const clock = retailClock();
    if (!clock || !getPanel() || state.dagFerdig) return null;
    const scene = window.CivicationLifestoryRunner?.selectNextScene?.(state, content);
    if (kind === "commute" && clock.phase === "morning" && scene?.fase === "morgen") {
      return { subject: "Før du går på jobb", body: "Gjør ferdig morgenen i Min dag før du drar til butikken." };
    }
    if (kind === "price" && state.dag === 1 && scene?.id === RETAIL_OPENING && !storyWaitPhase(scene)) {
      return { subject: "Før du tar den første kunden", body: "Gå til Min dag og ta over kassa før du håndterer prisavviket." };
    }
    return null;
  }

  function renderRetailWait(phase) {
    const current = window.CivicationNextActionSelector?.getCurrent?.();
    const departure = phase === "forenoon" && current?.slot === "go_to_work" && current.isAnswerable
      && current.choices?.some(choice => choice.id === "go_to_work")
      && typeof window.CivicationNextActionUI?.answerCurrent === "function";
    const title = {
      forenoon: state.dag > 1 ? "Neste vakt i butikken" : "Kassa venter på jobb", lunch: "Pausen kommer til lunsj",
      afternoon: "Ettermiddagen kommer etter lunsj", evening: "Kvelden kommer senere"
    }[phase];
    const body = {
      forenoon: state.dag > 1 ? "Morgenen er ferdig. Fortsett i butikken når vakta begynner." : "Morgenen er ferdig. Lene tar imot deg i butikken når du går på jobb.",
      lunch: "Gjør det som gjenstår før lunsj. Når pausen kommer, velger du hvordan du vil bruke den.",
      afternoon: "Fortsett med det som gjenstår før ettermiddagen.",
      evening: "Du har fortsatt tid igjen før kvelden. Se hva som gjenstår i løpet av dagen."
    }[phase];
    return '<section class="civi-lifestory-scene" data-retail-wait="' + phase + '"><h3>' + title + '</h3><p>' + body + '</p>'
      + (departure ? '<button class="civi-btn primary" type="button" data-retail-departure>Gå til jobb</button>'
        : window.CivicationNextActionUI?.open
          ? '<button class="civi-btn primary" type="button" data-lifestory-next-action>Se hva som gjenstår</button>' : "")
      + '</section>';
  }

  // Shell-kalenderen eier døgnskiftet. Fortellingsdag (per rolle) og
  // arbeidsdager er egne tellere og skal ikke manipuleres av denne broen.
  function getShellDay() {
    const day = Number(/** @type {any} */ (window).CivicationCalendar?.getClock?.()?.dayIndex);
    return Number.isInteger(day) && day > 0 ? day : null;
  }

  function ensureCalendarCheckpoint() {
    const day = getShellDay();
    if (!state || day === null) return null;
    if (!Number.isInteger(state.kalenderDag) || state.kalenderDag < 1) {
      // Eldre lagring kobles til den dagen kalenderen faktisk viser nå.
      // Ingen tidligere historie spilles om igjen eller hoppes over.
      state.kalenderDag = day;
      /** @type {any} */ (window).CivicationLifestoryState.save(state);
    }
    return day;
  }

  function syncToShellCalendar() {
    if (shellStoryUnavailable()) return false;
    // The player selected a new authored chapter. Its handler owns this
    // calendar rollover, and must archive the completed chapter before any
    // normal next-day sync can consume the final story state.
    if (continuing) return false;
    const day = ensureCalendarCheckpoint();
    if (!state || !content || day === null || day <= state.kalenderDag) return false;
    if (!state.dagFerdig) {
      // A completed workday can end with a real layoff during the canonical
      // day-end rollover. The shell adopts the newly unemployed Life Story
      // before (or while) the calendar turns. Its first authored day is not
      // finished, so startNextDay must NOT skip it, but the player's shared
      // calendar/lifetime still needs to advance exactly once.
      const lastSwitch = (state.rolleBytter || []).at(-1);
      const completedFormerRole = state.rolleTilstander?.[lastSwitch?.fra];
      const justSwitchedFromCompletedDay =
        lastSwitch?.til === state.rolle &&
        Number(lastSwitch?.livsdag) === Number(state.livsdag) &&
        completedFormerRole?.dagFerdig === true &&
        day === state.kalenderDag + 1;
      if (!justSwitchedFromCompletedDay) return false;
      state.kalenderDag = day;
      state.livsdag += 1;
      /** @type {any} */ (window).CivicationLifestoryState.save(state);
      window.dispatchEvent(new Event("civi:lifestoryChanged"));
      render();
      return true;
    }
    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    const Endings = /** @type {any} */ (window).CivicationLifestoryEndings;
    // A fully authored three-week chapter can end while Civication's work
    // calendar must still close the 21st played day and settle week three.
    // Keep the completed narrative/identity at day 21: advancing the shell
    // clock is NOT permission to create a fictitious new Life Story scene.
    if (Endings?.isFinalDay?.(state, content) && !Runner.hasPendingPrivateScenes?.(state, content)) {
      if (state.livsdag < 21) return false; // earlier chapter gates remain intact
      state.kalenderDag = day;
      /** @type {any} */ (window).CivicationLifestoryState.save(state);
      window.dispatchEvent(new Event("civi:lifestoryChanged"));
      render();
      return true;
    }
    try {
      syncSharedPrivateState(window.CivicationLifestoryState?.load?.());
      Runner.startNextDay(state, content);
      state.kalenderDag += 1;
      sisteKonsekvens = null;
      continuationError = "";
      /** @type {any} */ (window).CivicationLifestoryState.save(state);
      window.dispatchEvent(new Event("civi:lifestoryChanged"));
      render();
      return true;
    } catch (error) {
      console.error("[CivicationLifestoryUI] kunne ikke synkronisere døgnskiftet", error);
      return false;
    }
  }

  // Start ikke ny Civication-dag via Min dag før shellens innboks, jobb,
  // ukesoppsummering og day_end er ferdige. DayProgression utfører selve
  // kalenderovergangen og dens konsekvenser nøyaktig én gang.
  async function ensureShellDayAdvanced() {
    const currentDay = ensureCalendarCheckpoint();
    if (currentDay === null) return true; // isolert Min dag uten shell
    if (currentDay > state.kalenderDag) return true;
    const Calendar = /** @type {any} */ (window).CivicationCalendar;
    const Progression = /** @type {any} */ (window).CivicationDayProgression;

    // Without an active job there is no workday queue to drive the calendar.
    // Only skip genuinely empty phases: pending private messages, queued mail
    // and other phase blockers are still owned by DayProgression.inspect().
    // The player must answer those in the unified inbox first.
    if (!window.CivicationState?.getActivePosition?.() && Progression?.inspect && Progression?.advancePhaseIfReady) {
      const maxEmptyPhases = Array.isArray(Calendar?.DAY_PHASES) ? Calendar.DAY_PHASES.length : 8;
      for (let i = 0; i < maxEmptyPhases && Calendar?.getPhase?.() !== "day_end"; i++) {
        const inspection = Progression.inspect();
        if (!inspection?.canAdvance) break;
        const advanced = await Progression.advancePhaseIfReady();
        if (!advanced?.advanced) break;
      }
    }
    if (Calendar?.getPhase?.() !== "day_end" || !Progression?.advancePhaseIfReady) {
      continuationError = "Fullfør dagens jobb, meldinger og kveld i Civication før neste dag.";
      return false;
    }
    const result = await Progression.advancePhaseIfReady();
    if (!result?.advanced || getShellDay() <= currentDay) {
      continuationError = "Dagslutt har utestående handlinger i Civication.";
      return false;
    }
    continuationError = "";
    return true;
  }

  // Skallet booter etter Min dag (shell-loaderen injiserer resolver +
  // CivicationState); jobbaksept dispatcher updateProfile.
  window.addEventListener("civi:booted", () => { syncQueuedSkills(); ensureCalendarCheckpoint(); syncToShellCalendar(); maybeAdoptShellRole(); refreshPersonTypes(); render(); });
  window.addEventListener("civi:dayPhaseChanged", event => { syncToShellCalendar(); refreshDayEvent(event); });
  // A role without a Life Story package still lives in the canonical day
  // program. Its preview follows that program; it never answers or advances it.
  window.addEventListener("civi:inboxChanged", refreshDayEvent);
  window.addEventListener("civi:dayReady", refreshDayEvent);
  window.addEventListener("civi:dayCalendarReady", refreshDayEvent);
  for (const event of ["civi:cultureAgendaChanged", "civi:travelStateUpdated", "civi:placeCatalogLoaded", "civi:playerMeetAgendaUpdated", "civi:dayQueueRestored"]) {
    window.addEventListener(event, () => {
      if (getPanel()?.querySelector("[data-jobless-wait], [data-retail-wait], [data-museum-private-wait], [data-cleaning-calendar-wait], [data-cleaning-shift-wait], [data-creative-hour]")) render();
    });
  }
  window.addEventListener("civi:cultureOccupationChanged", render);
  function refreshSharedPriceCase(event = null) {
    const bridge = window.CivicationSharedPriceCase;
    if (!bridge || state?.rolle !== "ekspeditor" || state.dag !== 1) return;
    const view = content && window.CivicationLifestoryRunner?.getView?.(state, content);
    if ((event?.type !== "civi:inboxChanged" && isRetailRhythmPilot() && !!view?.scene)
        || view?.scene?.id === bridge.sceneId || bridge.currentFollowUp(state)
        || getPanel()?.querySelector("[data-shared-price-followup], [data-retail-wait]")) render();
  }
  window.addEventListener("civi:inboxChanged", refreshSharedPriceCase);
  window.addEventListener("civi:dayCalendarReady", refreshSharedPriceCase);
  window.addEventListener("civi:workdayStarted", refreshSharedPriceCase);
  window.addEventListener("civi:dayPhaseChanged", refreshSharedPriceCase);
  window.addEventListener("civi:dayReady", () => { sharedPriceDayReady = true; refreshSharedPriceCase(); });
  window.addEventListener("civi:lifePositionChanged", refreshDayEvent);

  function refreshDayEvent(event = null) {
    if (((isJoblessRhythmPilot() || usesJoblessPrivateFallback()) && getPanel()?.querySelector("[data-jobless-wait]"))
        || (hasRetailCalendarRhythm() && getPanel()?.querySelector("[data-retail-wait]"))
        || getPanel()?.querySelector("[data-museum-private-wait], [data-cleaning-calendar-wait], [data-cleaning-shift-wait], [data-creative-hour]")
        || (state?.dagFerdig && event?.type !== "civi:inboxChanged")) { render(); return; }
    if (shellStory?.status === "unavailable") { render(); return; }
    // A day-end inbox action can become pending after Min dag was first
    // rendered. Refresh only the finished-day summary so the real "Åpne
    // innboksen" button and next-day disabled state stay synchronized, without
    // re-running the Wave A inbox projection or replacing an active story.
    if (!state?.dagFerdig || !content) return;
    const summary = getPanel()?.querySelector(".civi-lifestory-summary");
    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    if (!summary || !Runner?.getView) return;
    const view = Runner.getView(state, content);
    if (!view?.dagFerdig) return;
    const html = renderSummaryHtml(view);
    if (summaryMarkup.get(summary) !== html) {
      // Live inbox changes replace this summary. Preserve keyboard focus when
      // a start-day/inbox control is replaced; do not scroll or touch the day.
      // If the focused action disappears, prefer the other enabled action,
      // then the summary heading as a safe reading position.
      const active = document.activeElement;
      const hasSummaryFocus = summary.contains(active) && !document.body.classList.contains("civi-mapmode");
      const focusedAction = hasSummaryFocus
        ? (active?.matches?.("[data-lifestory-next-action]") ? "[data-lifestory-next-action]"
          : active?.matches?.("[data-lifestory-next-day]") ? "[data-lifestory-next-day]" : null)
        : null;
      const focusedRecap = hasSummaryFocus
        && active?.matches?.('details[data-lifestory-disclosure="day-recap"] > summary');
      const focusedReading = hasSummaryFocus
        ? (active?.matches?.("[data-lifestory-day-blocker]") ? "[data-lifestory-day-blocker]"
          : active === summary.querySelector("h3") ? "h3" : null)
        : null;
      const expandedRecap = !!summary.querySelector?.('details[data-lifestory-disclosure="day-recap"][open]');
      summary.outerHTML = html;
      const refreshed = getPanel()?.querySelector?.(".civi-lifestory-summary");
      if (refreshed) summaryMarkup.set(refreshed, html);
      if (expandedRecap) {
        const recap = refreshed?.querySelector?.('details[data-lifestory-disclosure="day-recap"]');
        if (recap) /** @type {HTMLDetailsElement} */ (recap).open = true;
      }
      if (focusedAction && refreshed) {
        const same = refreshed.querySelector(focusedAction);
        const alternative = focusedAction === "[data-lifestory-next-action]"
          ? "[data-lifestory-next-day]" : "[data-lifestory-next-action]";
        const target = (same && !same.disabled ? same : null)
          || refreshed.querySelector(alternative + ":not(:disabled)")
          || refreshed.querySelector("h3");
        if (target) {
          if (target.tagName === "H3") target.setAttribute("tabindex", "-1");
          /** @type {HTMLElement} */ (target).focus({ preventScroll: true });
        }
      } else if (focusedRecap && refreshed) {
        // Opening the day recap is a keyboard reading task, too. Keep its
        // disclosure and focus when an unrelated inbox update refreshes data.
        const recapSummary = refreshed.querySelector('details[data-lifestory-disclosure="day-recap"] > summary');
        if (recapSummary) /** @type {HTMLElement} */ (recapSummary).focus({ preventScroll: true });
      } else if (focusedReading && refreshed) {
        // Refused day transitions and unavailable actions can put reading
        // focus on a message/heading. A later inbox refresh must preserve
        // that position too, without moving the player to a new action.
        const readingTarget = refreshed.querySelector(focusedReading) || refreshed.querySelector("h3");
        if (readingTarget) {
          readingTarget.setAttribute("tabindex", "-1");
          /** @type {HTMLElement} */ (readingTarget).focus({ preventScroll: true });
        }
      }
      const audioPanel = getPanel();
      if (audioPanel && typeof syncAudioActions === "function") syncAudioActions(audioPanel);
    }
  }
  // updateProfile: jobbtilbud kan ha endret rollen, og HG_Lifestyle kan ha
  // telt nye tags (stamp-chipen) — re-render henter begge. render() er ren
  // lesing, så dette kan aldri starte en event-løkke.
  window.addEventListener("updateProfile", () => { maybeAdoptShellRole(); refreshPersonTypes(); render(); });
  // The inactive-role mail handler persists shared private consequences. An
  // already mounted Min dag view must import those facts before its next save.
  // Keep the active job's own meters, work scenes and role-specific flags.
  function syncSharedPrivateState(stored) {
    if (!stored || !state || stored.rolle !== state.rolle) return;
    state.rolleTilstander = stored.rolleTilstander || {};
    state.rolleBytter = stored.rolleBytter || [];
    if (stored.privatHistorie) state.privatHistorie = stored.privatHistorie;
    state.tidligereValg ||= {};
    for (const [key, value] of Object.entries(stored.tidligereValg || {})) {
      if (/^wa_(?:[bcde]_)?c0[15]_/.test(key)) state.tidligereValg[key] = value;
    }
    state.relasjoner ||= {};
    for (const key of ["venn", "familie"]) {
      if (typeof stored.relasjoner?.[key] === "number") state.relasjoner[key] = stored.relasjoner[key];
    }
  }

  function syncQueuedSkills() {
    const State = /** @type {any} */ (window).CivicationLifestoryState;
    const Skills = /** @type {any} */ (window).CivicationSkills;
    if (!State?.load || !State?.save || !Skills?.flushQueued) return;
    const persisted = State.load();
    if (!persisted) return;
    const result = Skills.flushQueued(persisted, (updated) => State.save(updated));
    if (result.cleared && state?.rolle === persisted.rolle) {
      // Keep the UI's next choice save from restoring already-flushed entries.
      state.pendingSkillsPracticesV1 = persisted.pendingSkillsPracticesV1 || [];
      state.rolleTilstander = persisted.rolleTilstander || {};
    }
  }

  window.addEventListener("civi:waveAPrivateStoryChanged", () => {
    syncSharedPrivateState(window.CivicationLifestoryState?.load?.());
    render();
  });

  const CREATIVE_HOUR = "civi_life21_creative_hour";
  function creativeHourQuote(sceneId, choiceId) {
    if (sceneId !== "wave_e_life21_d8_foerste_spor" || choiceId !== "skape" || EXPLICIT_ROLE_ID
        || !window.CivicationCalendar?.getClock) return null;
    const day = getShellDay();
    if (!day || state?.kalenderDag !== day) return { ok: false, reason: "loading" };
    const clock = window.CivicationCalendar.getClock();
    const saved = clock?.dailyFlags?.[CREATIVE_HOUR];
    // If time was saved but the browser stopped before the story write,
    // finish that same choice without taking another hour.
    if (saved?.day === clock?.dayIndex && saved?.end - saved?.start === 60 && clock.currentMinutes >= saved.end) {
      return { ok: true, resumed: true, end: saved.end };
    }
    return window.CivicationSpatialDayBridge?.previewPrivateStoryTime?.(60) || { ok: false, reason: "loading" };
  }

  function saveCreativeHourChoice(quote, nextState, sceneId, choiceId) {
    const cal = window.CivicationCalendar;
    const store = window.CivicationLifestoryState;
    const before = cal.getClock();
    const marker = quote.resumed ? before.dailyFlags?.[CREATIVE_HOUR]
      : { day: quote.day, start: quote.start, end: quote.end };
    if (!quote.resumed && (before.dayIndex !== quote.day || before.currentMinutes !== quote.start
        || before.phase !== quote.phase)) return false;
    try {
      if (!quote.resumed) cal.setClock({
        currentMinutes: quote.end, lastAdvancedAt: Date.now(),
        dailyFlags: { ...(before.dailyFlags || {}), [CREATIVE_HOUR]: marker }
      });
      const savedClock = cal.getClock();
      if (savedClock.dayIndex !== marker.day || savedClock.currentMinutes < marker.end
          || savedClock.dailyFlags?.[CREATIVE_HOUR]?.start !== marker.start) return false;
      store.save(nextState);
    } catch (error) {
      console.warn("[CivicationLifestoryUI] egen arbeidsøkt kunne ikke lagres", error);
    }
    if (store.load()?.arkiv?.some(entry => entry.sceneId === sceneId && entry.valgId === choiceId)) return true;
    const current = cal.getClock();
    if (!quote.resumed && current.dayIndex === quote.day && current.phase === quote.phase
        && current.currentMinutes === quote.end && current.dailyFlags?.[CREATIVE_HOUR]?.start === quote.start) {
      try {
        const flags = { ...current.dailyFlags };
        delete flags[CREATIVE_HOUR];
        cal.setClock({ currentMinutes: before.currentMinutes, lastAdvancedAt: before.lastAdvancedAt, dailyFlags: flags });
      } catch { /* the saved marker allows recovery without a second charge */ }
    }
    return false;
  }

  /**
   * @param {string} sceneId
   * @param {string} choiceId
   */
  function onChoose(sceneId, choiceId) {
    if (shellStoryUnavailable()) return false;
    const sharedPrice = window.CivicationSharedPriceCase;
    if (sceneId === sharedPrice?.sceneId
        && (sharedPrice.findCase(state, { id: sceneId }) || sharedPriceLoading({ id: sceneId }))) return false;
    let accepted = false;
    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    const State = /** @type {any} */ (window).CivicationLifestoryState;
    // The shell may have adopted another job while a previous scene's
    // button is still in the DOM. Never overwrite that newer role save.
    const persisted = State.load();
    if (persisted?.rolle && persisted.rolle !== state?.rolle) return false;
    // Refresh shared facts before running an ordinary work choice, including
    // when the private-story event occurred while this view was not listening.
    syncSharedPrivateState(persisted);
    choiceActionDepth += 1;
    try {
      const scene = content.scenes.find((s) => s.id === sceneId);
      if (waitsForCleaningShift(scene) || storyWaitPhase(scene) || storyDeferredByCulture(scene)) return false;
      const valg = scene ? (scene.valg || []).find((c) => c.id === choiceId) : null;
      const hour = creativeHourQuote(sceneId, choiceId);
      if (hour && !hour.ok) return false;
      const before = snapshotMetersAndRelations();
      const nextState = hour ? JSON.parse(JSON.stringify(state)) : state;
      const result = Runner.applyChoice(nextState, content, sceneId, choiceId);
      // A private scene may have been answered from the inactive role's
      // inbox while this job scene was open. Preserve those snapshots
      // instead of overwriting them with this UI's older in-memory copy.
      const latest = State.load();
      if (latest?.rolle === nextState.rolle) {
        nextState.rolleTilstander = latest.rolleTilstander || {};
        nextState.rolleBytter = latest.rolleBytter || [];
      }
      if (hour) {
        if (!saveCreativeHourChoice(hour, nextState, sceneId, choiceId)) return false;
        state = nextState;
      } else State.save(state);
      const deltas = diffMetersAndRelations(before);
      sisteKonsekvens = result.konsekvensTekst || deltas.length
        ? { tekst: result.konsekvensTekst || "Valget er registrert.", valgTekst: valg ? valg.tekst : "", sceneId, choiceId, deltas, dramatisert: sceneHasRepresentative(scene, valg) }
        : null;
      accepted = true;
      // Skills are credited only for a successfully played and saved authored
      // Life Story choice, with the concrete effect flag as evidence.
      // The scene ID is stable across reloads and role changes: a replay cannot
      // mint more Skills even if the same private scene reappears.
      const practice = valg?.skills_practice;
      if (practice && valg?.effekter?.flagg?.[practice.evidence_flag] === true &&
          !(/** @type {any} */ (window).CIVICATION_TEST_MODE) &&
          !(/** @type {any} */ (window).OPEN_MODE) &&
          !window.CivicationState?.isTestMode?.()) {
        /** @type {any} */ (window).CivicationSkills?.applyOrQueue?.({
          source: "life_story_choice",
          event_id: "lifestory:" + sceneId,
          choice_id: choiceId,
          skill_id: practice.skill_id,
          activity_type: practice.activity_type,
          evidence_flag: practice.evidence_flag,
          delta: practice.delta
        }, state, (updated) => State.save(updated));
      }
      if (WAVE_A_SCENE_ID.test(sceneId)) {
        window.CivicationWaveAInboxBridge?.afterChoice?.(state.rolle, sceneId, choiceId);
      }
      // Énveis konsekvensbro: faktiske meter-endringer (etter clamping)
      // skrives til skallets psyke, så dashboardet speiler dagens valg.
      // Broen eier mappingen og testmodus-gaten (lifestoryShellBridge).
      const meterDeltas = {};
      for (const meterKey of Object.keys(state.meters)) {
        const delta = Number(state.meters[meterKey]) - Number(before.meters[meterKey]);
        if (delta) meterDeltas[meterKey] = delta;
      }
      /** @type {any} */ (window).CivicationLifestoryShellBridge?.applyMeterDeltasToShell?.(meterDeltas);
      // Livsstilsbro: valgets tags (pub => nightlife, eget prosjekt => craft, …)
      // teller mot skallets HG_Lifestyle-stamp. Broen eier testmodus-gaten.
      if (valg && Array.isArray(/** @type {any} */ (valg).livsstil)) {
        /** @type {any} */ (window).CivicationLifestoryShellBridge?.applyLifestyleTagsToShell?.(/** @type {any} */ (valg).livsstil);
      }
      window.dispatchEvent(new Event("civi:lifestoryChanged"));
      // Handling: utfør den EKTE spillhandlingen valget lover (fanebytte/
      // History GO-navigasjon). Player State er allerede lagret over, så en
      // navigasjon bort fra siden mister aldri progresjon.
      if (valg && /** @type {any} */ (valg).handling) {
        /** @type {any} */ (window).CivicationLifestoryActions?.perform?.(/** @type {any} */ (valg).handling);
      }
    } catch (error) {
      console.error("[CivicationLifestoryUI] valg feilet", error);
    } finally {
      try { render(); } finally { choiceActionDepth -= 1; }
    }
    return accepted;
  }

  async function onNextDay(keyboardActivated = false) {
    if (shellStoryUnavailable() || dayAdvancePending || !state || !state.dagFerdig) return;
    dayAdvancePending = true;
    const previousState = state;
    const previousCalendarDay = getShellDay();
    const previousStoryDay = Number(state.livsdag || state.dag);
    try {
      if (getShellDay() === null) {
        // Min dag fungerer fremdeles uavhengig på sider uten Civication-shell.
        syncSharedPrivateState(window.CivicationLifestoryState?.load?.());
        /** @type {any} */ (window).CivicationLifestoryRunner.startNextDay(state, content);
        sisteKonsekvens = null;
        /** @type {any} */ (window).CivicationLifestoryState.save(state);
        window.dispatchEvent(new Event("civi:lifestoryChanged"));
      } else if (await ensureShellDayAdvanced() && state === previousState) {
        // Den kanoniske kalenderen ruller først. Event-lytteren kan allerede
        // ha synkronisert fortellingsdagen; i så fall gjør vi ingenting mer.
        syncToShellCalendar();
      }
    } catch (error) {
      console.error("[CivicationLifestoryUI] neste dag feilet", error);
      continuationError = "Dagskiftet kunne ikke fullføres. Kontroller dagens oppgaver og prøv igjen.";
    } finally {
      dayAdvancePending = false;
      render();
      // The summary's "Start neste dag" button is removed by the render.
      // Reveal the next narrative only after an actual canonical day change.
      // Never jump on a blocked transition or steal focus from map mode.
      const nextCalendarDay = getShellDay();
      const nextStoryDay = Number(state?.livsdag || state?.dag);
      const dayAdvanced = nextStoryDay > previousStoryDay
        || (previousCalendarDay !== null && nextCalendarDay !== null
          && nextCalendarDay > previousCalendarDay);
      if (state === previousState && !document.body.classList.contains("civi-mapmode")) {
        if (dayAdvanced) revealNextDay(getPanel(), keyboardActivated);
        else if (continuationError) revealBlockedDay(getPanel(), keyboardActivated);
      }
    }
  }

  function onRestart() {
    if (shellStoryUnavailable() || !content || !state) return;
    const State = /** @type {any} */ (window).CivicationLifestoryState;
    content = baseContent;
    state = State.createInitialState(baseContent);
    prepareStoryDay();
    ensureCalendarCheckpoint();
    continuationError = "";
    sisteKonsekvens = null;
    State.save(state);
    refreshPersonTypes();
    window.dispatchEvent(new Event("civi:lifestoryChanged"));
    render();
  }

  // Keep this destructive action out of daily progression: it belongs in
  // the footer More submenu, not beside Start neste dag.
  function bindFooterRestart() {
    const toggle = document.getElementById("civiMoreMenuToggle");
    const menu = document.getElementById("civiMoreMenu");
    if (!toggle || !menu || /** @type {any} */ (toggle)._civiMoreMenuBound) return;
    /** @type {any} */ (toggle)._civiMoreMenuBound = true;

    function closeMenu() {
      menu.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
    }

    toggle.addEventListener("click", () => {
      menu.hidden = !menu.hidden;
      toggle.setAttribute("aria-expanded", String(!menu.hidden));
    });
    menu.addEventListener("click", (event) => {
      const target = /** @type {HTMLElement} */ (event.target);
      const restartButton = target?.closest?.("[data-lifestory-restart]");
      if (!restartButton || !menu.contains(restartButton)) return;
      closeMenu();
      if (shellStoryUnavailable() || !content || !state) return;
      if (typeof window.confirm !== "function"
        || !window.confirm("Start livshistorien på nytt? Valgene og fremdriften i «Min dag» nullstilles. Dette kan ikke angres.")) return;
      onRestart();
    });
    document.addEventListener("click", (event) => {
      if (!menu.hidden && !menu.contains(/** @type {Node} */ (event.target))
        && !toggle.contains(/** @type {Node} */ (event.target))) closeMenu();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !menu.hidden) {
        closeMenu();
        toggle.focus();
      }
    });
  }

  async function onContinue(id) {
    if (shellStoryUnavailable() || continuing) return;
    const previousState = state, previousContent = content;
    const Content = /** @type {any} */ (window).CivicationLifestoryContent;
    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    const State = /** @type {any} */ (window).CivicationLifestoryState;
    const Endings = /** @type {any} */ (window).CivicationLifestoryEndings;
    const next = content.role.symposium?.fortsettelser?.find((n) => n.id === id);
    if (!Endings || !Runner.canStartContinuation(state, content, next)) return;
    continuing = true;
    continuationError = "";
    render();
    try {
      // Fetch and validate the next chapter before spending a calendar day.
      // During the shell rollover, syncToShellCalendar must not start an
      // ordinary day 8 before the chapter-ending snapshot is archived.
      const merged = await Content.loadContinuation(previousContent, id);
      if (state !== previousState || content !== previousContent) return;
      if (getShellDay() !== null && !await ensureShellDayAdvanced()) return;
      if (state !== previousState || content !== previousContent) return;
      // Day-end mail can add genuine shared private consequences. Preserve
      // them when preparing the continuation, rather than overwriting them
      // with a stale pre-rollover snapshot.
      syncSharedPrivateState(State.load());
      const advanced = JSON.parse(JSON.stringify(state));
      Runner.startContinuation(advanced, previousContent, merged, id, Endings.resolveEnding(state, previousContent));
      if (getShellDay() !== null) advanced.kalenderDag = getShellDay();
      State.save(advanced);
      content = merged;
      state = advanced;
      sisteKonsekvens = null;
      window.dispatchEvent(new Event("civi:lifestoryChanged"));
    } catch (error) {
      console.error("[CivicationLifestoryUI] fortsettelsen kunne ikke lastes", error);
      continuationError = "Fortsettelsen kunne ikke åpnes. Historien din er bevart. Prøv igjen.";
    } finally {
      continuing = false;
      // If the shell advanced but the chapter could not be committed, never
      // leave the saved story one calendar day behind. Fall back to its
      // canonical normal-day synchronization; the error remains visible.
      if (state && getShellDay() !== null && getShellDay() > state.kalenderDag) syncToShellCalendar();
      render();
    }
  }

  /**
   * Dominant livsstil fra skallet (HG_Lifestyle-stamp). Null før valgene har
   * bygget en tydelig retning (score <= 0) eller uten motoren (ren Min dag-
   * flate) — da vises ingenting, vi gjetter aldri en livsstil.
   * @returns {{ id: string, name: string, icon: string, score: number }|null}
   */
  function lifestyleStamp() {
    try {
      const stamp = /** @type {any} */ (window).HG_Lifestyle?.getStamp?.();
      return stamp && Number(stamp.score) > 0 ? stamp : null;
    } catch { return null; }
  }

  /**
   * @param {any} view
   * @returns {string}
   */
  function visiblePhaseLabel(view) {
    const cal = window.CivicationCalendar;
    const phase = cal?.getPhase?.() || cal?.getClock?.()?.phase;
    return phase ? (cal?.getPhaseLabel?.(phase) || phase)
      : view.dagFerdig ? "Dagen er over" : (view.fase ? view.fase.navn : state.fase);
  }

  function renderStatusHtml(view) {
    const m = state.meters;
    const items = [
      ["Rolle", content.role.navn], ["Dag", state.dag], ["Fase", visiblePhaseLabel(view)],
      ["Psyke", m.psyke], ["Energi", m.energi], ["Fortellingsøkonomi", m.penger]
    ];
    const stamp = lifestyleStamp();
    if (stamp) items.push(["Livsstil", (stamp.icon ? stamp.icon + " " : "") + stamp.name]);
    const capacity = window.CivicationLifestoryRunner?.capacityWarning?.(state) || "";
    // Real Civication shell owns the unified status dialog in the header.
    // Keep this disclosure only in isolated/legacy views without ScoreUI.
    if (window.CivicationScoreUI?.renderHeader) {
      return capacity
        ? '<p class="muted" role="status" data-lifestory-capacity-warning>' + escapeHtml(capacity) + '</p>'
        : "";
    }
    return '<details class="civi-lifestory-disclosure civi-lifestory-status-details" data-lifestory-disclosure="status"><summary>Status og verdier</summary>' + "<div class=\"civi-lifestory-status\" aria-label=\"Statuslinje\">" + items.map(([label, value]) =>
      "<span class=\"civi-lifestory-status-chip\"><small>" + escapeHtml(label) + "</small><strong>" + escapeHtml(value) + "</strong></span>"
    ).join("") + "</div></details>" + (capacity
      ? '<p class="muted" role="status" data-lifestory-capacity-warning>' + escapeHtml(capacity) + '</p>' : "");
  }

  // Optional presentation layer: never advances the Runner or chooses on behalf
  // of the player. Session-only by design; a reload never starts speaking.
  let audioEnabled = false;
  let audioKey = "";
  let narratedDayPhaseKey = "";
  let audioGeneration = 0;
  let audioPauseTimer = 0;
  /** @type {SpeechSynthesisUtterance|null} */
  let audioUtterance = null;
  /** @type {HTMLAudioElement|null} */ let storyClip = null;

  function audioSupported() {
    return typeof window.speechSynthesis?.speak === "function" &&
      typeof window.SpeechSynthesisUtterance === "function";
  }

  /** @type {any} */ let voiceSession = null;
  /** @type {number|null} */ let voiceTimeout = null;
  let voiceMessage = "";
  // Session-only, explicit opt-in. Never open a microphone on page load.
  let handsFreeEnabled = false;
  /** @type {HTMLElement|null} */ let inboxAudioPanel = null;
  /** @type {HTMLElement|null} */ let audioOwner = null;
  /** @type {{panel: HTMLElement, generation: number, expires: number}|null} */ let pendingInboxAudio = null;

  function voiceConstructor() {
    const browser = /** @type {any} */ (window);
    return browser.SpeechRecognition || browser.webkitSpeechRecognition;
  }

  // Keep the same letter on the screen, in the spoken prompt and in
  // recognition. Disabled choices retain their original position.
  const AUDIO_CHOICE_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZÆØÅ";
  /** @param {number} index */
  function audioChoiceLetter(index) {
    return AUDIO_CHOICE_LETTERS[index] || "";
  }

  /** @param {string} raw */
  function parseVoiceCommand(raw) {
    const phrase = raw.toLocaleLowerCase("nb-NO").trim().replace(/[.!?,]+$/g, "").replace(/\s+/g, " ");
    if (/^(gjenta|gjenta alternativene|les på nytt)$/.test(phrase)) return { kind: "repeat" };
    if (/^(stopp|avbryt|pause)$/.test(phrase)) return { kind: "stop" };
    if (/^(fortsett|fortsett dagen)$/.test(phrase)) return { kind: "advance" };
    if (/^(neste dag|start neste dag)$/.test(phrase)) return { kind: "nextDay" };
    if (/^(åpne innboksen|innboksen)$/.test(phrase)) return { kind: "inbox" };
    const token = phrase.replace(/^(?:alternativ|valg|bokstav) /, "");
    // Norwegian recognizers sometimes transcribe the name of a letter
    // as a word. Accept only exact letter names, never arbitrary sentences.
    const names = /** @type {Record<string,string>} */ ({
      be:"B", se:"C", de:"D", eff:"F", ge:"G", "hå":"H", "jå":"J", "je":"J",
      "kå":"K", ell:"L", em:"M", enn:"N", pe:"P", ku:"Q", err:"R", ess:"S",
      te:"T", ve:"V", dobbeltve:"W", eks:"X", sett:"Z"
    });
    const upper = token.toLocaleUpperCase("nb-NO");
    const letter = upper.length === 1 && AUDIO_CHOICE_LETTERS.includes(upper) ? upper : names[token];
    return typeof letter === "string" && letter.length === 1 ? {kind:"choice", letter} : null;
  }

  /** @param {HTMLElement} panel */
  function voiceChoices(panel) {
    const sceneChoices = Array.from(panel.querySelectorAll(".civi-lifestory-scene [data-lifestory-choice]"));
    if (sceneChoices.length) return sceneChoices;
    return Array.from(panel.querySelectorAll("[data-lifestory-audio-action][data-lifestory-letter]"));
  }

  // Spoken navigation is an alias for a unique, existing labeled action.
  // A next-day attribute is also used for private life and day continuation;
  // require its exact label so "neste dag" cannot trigger either by mistake.
  /** @param {HTMLElement} panel @param {string} kind */
  function voiceNavigationButton(panel, kind) {
    const target = kind === "advance" ? ["data-lifestory-advance", "Fortsett dagen"]
      : kind === "nextDay" ? ["data-lifestory-next-day", "Start neste dag"]
      : kind === "inbox" ? ["data-lifestory-next-action", "Åpne innboksen"] : null;
    if (!target) return null;
    const matches = voiceChoices(panel).filter(button => button.hasAttribute(target[0]) &&
      button.getAttribute("data-lifestory-audio-label") === target[1] &&
      !button.hasAttribute("disabled") && button.getAttribute("aria-disabled") !== "true");
    return matches.length === 1 ? matches[0] : null;
  }

  // Label only existing, canonical continuation/inbox actions. A voice
  // response clicks that same button; it cannot bypass a calendar gate.
  /** @param {HTMLElement} panel */
  function labelAudioActions(panel) {
    if (!audioSupported() && !voiceConstructor()) return;
    if (panel.querySelector(".civi-lifestory-scene [data-lifestory-choice]")) return;
    const actions = Array.from(panel.querySelectorAll(
      ".civi-lifestory-summary button[data-lifestory-next-day], " +
      ".civi-lifestory-summary button[data-lifestory-next-action], " +
      ".civi-lifestory-summary button[data-lifestory-continue], " +
      ".civi-lifestory-summary button[data-lifestory-study], " +
      ".civi-lifestory-summary button[data-lifestory-life-profile], " +
      "[data-lifestory-empty-phase] button[data-lifestory-advance], " +
      "[data-lifestory-paused] button[data-lifestory-life-profile]"
    ));
    actions.forEach((button, index) => {
      const letter = audioChoiceLetter(index);
      if (!letter) return;
      const text = button.getAttribute("data-lifestory-audio-label") || button.textContent?.trim() || "";
      button.setAttribute("data-lifestory-audio-label", text);
      button.setAttribute("data-lifestory-audio-action", "");
      button.setAttribute("data-lifestory-letter", letter);
      button.textContent = letter + ". " + text;
    });
  }

  /** @param {HTMLElement} panel */
  function syncAudioActions(panel) {
    labelAudioActions(panel);
    if (voiceSession && (!voiceSurfaceActive(panel) || voiceSceneKey(panel) !== voiceSession.key)) {
      stopVoiceInput("Situasjonen har endret seg. Prøv igjen.");
    }
    const mic = panel.querySelector("[data-lifestory-voice]");
    if (mic) /** @type {HTMLButtonElement} */ (mic).disabled =
      !voiceChoices(panel).some(button => !button.hasAttribute("disabled") && !!button.getAttribute("data-lifestory-letter"));
    readStoryAudio(panel);
  }

  /** @param {HTMLElement} panel */
  function voiceSceneKey(panel) {
    return JSON.stringify([state?.rolle, state?.dag, state?.fase, voiceChoices(panel).map(button =>
      [button.getAttribute("data-lifestory-scene"), button.getAttribute("data-lifestory-choice"),
        button.getAttribute("data-lifestory-letter"), button.hasAttribute("disabled"),
        button.getAttribute("data-lifestory-continue"), button.getAttribute("data-mail-id"),
        button.hasAttribute("data-lifestory-advance"), button.hasAttribute("data-lifestory-next-day"),
        button.hasAttribute("data-lifestory-next-action"), button.getAttribute("aria-disabled"),
        button.getAttribute("data-choice-id"), button.textContent])]);
  }

  /** @param {HTMLElement} panel */
  function voiceSurfaceActive(panel) {
    return panel.isConnected && panel.getClientRects().length > 0 &&
      document.visibilityState !== "hidden" && !document.body.classList.contains("civi-mapmode") &&
      !panel.closest?.('[hidden], [aria-hidden="true"]');
  }

  /** @param {string} [message] */
  function stopVoiceInput(message = "") {
    const session = voiceSession;
    voiceSession = null;
    if (voiceTimeout !== null) { window.clearTimeout(voiceTimeout); voiceTimeout = null; }
    if (session) { try { session.recognition.abort(); } catch { /* already ended */ } }
    voiceMessage = message;
    const panel = audioOwner || getPanel();
    if (panel) updateVoiceControls(/** @type {HTMLElement} */ (panel));
  }

  /** @param {HTMLElement} panel */
  function updatePlayerState(panel) {
    const label = panel.querySelector("[data-lifestory-player-state]");
    if (label) label.textContent = voiceSession ? "Mikrofon på" : audioEnabled ? "Lydmodus på" : "Avslått";
    const player = panel.querySelector("[data-lifestory-audio-controls]");
    if (player) player.setAttribute("data-listening", String(!!voiceSession));
  }

  /** @param {HTMLElement} panel */
  function updateVoiceControls(panel) {
    updatePlayerState(panel);
    const button = panel.querySelector("[data-lifestory-voice]");
    const status = panel.querySelector("[data-lifestory-voice-status]");
    if (button) {
      button.setAttribute("aria-pressed", String(!!voiceSession));
      button.textContent = voiceSession ? "■ Avbryt mikrofon" : "🎙 Svar med stemmen";
    }
    if (status) status.textContent = voiceMessage;
    const handsFree = panel.querySelector("[data-lifestory-handsfree]");
    if (handsFree) {
      handsFree.setAttribute("aria-pressed", String(handsFreeEnabled));
      handsFree.textContent = handsFreeEnabled ? "Håndfri: på" : "Håndfri: av";
    }
  }

  /** @param {HTMLElement} panel @param {string} expectedKey */
  function openHandsFreeAfterSpeech(panel, expectedKey) {
    if (!handsFreeEnabled || !audioEnabled || voiceSession ||
        !voiceSurfaceActive(panel) || voiceSceneKey(panel) !== expectedKey ||
        !voiceChoices(panel).some(button => !button.hasAttribute("disabled") &&
          !!button.getAttribute("data-lifestory-letter"))) return;
    startVoiceInput(panel);
  }

  /** @param {HTMLElement} panel */
  function startVoiceInput(panel) {
    if (voiceSession) {
      handsFreeEnabled = false;
      stopVoiceInput("Mikrofonen og håndfrimodus er avslått.");
      return;
    }
    const Recognition = voiceConstructor();
    if (!Recognition || !voiceSurfaceActive(panel) || !voiceChoices(panel).length) return;
    audioOwner = panel;
    stopStoryAudio();
    updateAudioControls(panel, "Opplesningen er stanset mens du snakker.");
    let recognition;
    try { recognition = new Recognition(); }
    catch { stopVoiceInput("Mikrofonen er ikke tilgjengelig. Bruk svarboksene."); return; }
    recognition.lang = "nb-NO";
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.maxAlternatives = 3;
    const session = { recognition, key: voiceSceneKey(panel) };
    voiceSession = session;
    voiceMessage = "Lytter … si bare bokstaven, «gjenta» eller «pause».";
    updateVoiceControls(panel);
    recognition.onresult = (/** @type {any} */ event) => {
      if (voiceSession !== session) return;
      const result = event.results?.[event.resultIndex ?? 0];
      if (!result?.isFinal) return;
      if (!voiceSurfaceActive(panel) || voiceSceneKey(panel) !== session.key) {
        stopVoiceInput("Situasjonen har endret seg. Prøv igjen."); return;
      }
      const commands = Array.from(result, (/** @type {any} */ item) => parseVoiceCommand(String(item.transcript || "")));
      const command = commands[0];
      if (!command || commands.some(other => JSON.stringify(other) !== JSON.stringify(command))) {
        stopVoiceInput("Uklart svar. Si bare bokstaven, for eksempel B, eller trykk svarboksen."); return;
      }
      if (command.kind === "repeat") {
        stopVoiceInput();
        if (audioEnabled) readStoryAudio(panel, true);
        return;
      }
      if (command.kind === "stop") {
        handsFreeEnabled = false;
        audioEnabled = false;
        audioKey = "";
        stopVoiceInput("Lydboken er satt på pause. Start den igjen med lydknappen.");
        stopStoryAudio();
        updateAudioControls(panel, "Lydboken er satt på pause.");
        return;
      }
      const button = command.kind === "choice"
        ? voiceChoices(panel).find(item => item.getAttribute("data-lifestory-letter") === command.letter)
        : voiceNavigationButton(panel, command.kind);
      if (!button || button.hasAttribute("disabled") || button.getAttribute("aria-disabled") === "true") {
        stopVoiceInput("Dette valget er ikke tilgjengelig."); return;
      }
      stopVoiceInput(command.kind === "choice" ? "Du sa " + command.letter + "." : "Navigasjonskommando mottatt.");
      // Same delegated click as a touch or keyboard choice; no alternate game engine.
      /** @type {HTMLElement} */ (button).click();
    };
    recognition.onerror = () => {
      if (voiceSession === session) stopVoiceInput("Mikrofonen kunne ikke brukes. Prøv igjen eller trykk et svar.");
    };
    recognition.onend = () => {
      if (voiceSession === session) stopVoiceInput("Ingen tydelig kommando. Prøv igjen.");
    };
    try {
      recognition.start();
      if (voiceSession === session) voiceTimeout = window.setTimeout(() => {
        if (voiceSession === session) stopVoiceInput("Lyttetiden er ute. Prøv igjen.");
      }, 12000);
    } catch { stopVoiceInput("Kunne ikke starte mikrofonen. Bruk svarboksene."); }
  }

  // Browser voices differ by device. Prefer Norwegian voices, never
  // infer a real person's voice, age or gender from a name.
  const AUDIO_RATES = [0.75, 0.95, 1.15, 1.35];
  let audioRateIndex = 1;
  let audioCastEnabled = true;

  /** @param {SpeechSynthesisVoice[]} voices @param {string} speaker */
  function chooseStoryVoice(voices, speaker) {
    const norwegian = voices.filter(voice => /^(nb|nn|no)(-|_|$)/i.test(voice.lang))
      .sort((a, b) => Number(b.localService) - Number(a.localService)
        || a.voiceURI.localeCompare(b.voiceURI));
    if (!norwegian.length) return null;
    if (!speaker || norwegian.length === 1) return norwegian[0];
    let hash = 0;
    for (const character of speaker) hash = (Math.imul(hash, 31) + character.codePointAt(0)) >>> 0;
    return norwegian[1 + hash % (norwegian.length - 1)];
  }

  /** @param {HTMLElement} panel @param {HTMLElement} target */
  function handleAudioPreferences(panel, target) {
    const rate = target.closest("[data-lifestory-audio-rate]");
    const cast = target.closest("[data-lifestory-audio-cast]");
    const atmosphere = target.closest("[data-lifestory-atmosphere]");
    const level = target.closest("[data-lifestory-atmosphere-level]");
    if (!rate && !cast && !atmosphere && !level) return false;
    if (atmosphere) {
      atmosphereEnabled = !atmosphereEnabled;
      if (atmosphereEnabled) {
        unlockAtmosphere().then(() => {
          if (!atmosphereSource && (audioUtterance || storyClip) && audioOwner === panel) {
            startAtmosphere(panel);
          }
        });
      } else stopAtmosphere();
    }
    if (level) {
      atmosphereLevel = (atmosphereLevel + 1) % ATMOSPHERE_LEVELS.length;
      updateAtmosphereGain();
    }
    if (rate) audioRateIndex = (audioRateIndex + 1) % AUDIO_RATES.length;
    if (cast) audioCastEnabled = !audioCastEnabled;
    if (rate || cast || level) saveAudioPreferences();
    updateAudioControls(panel);
    // Never open a microphone or start playback just by changing settings.
    // A running narration uses the new preference at its next segment.
    return true;
  }

  // Lightweight procedural sound beds, no external assets or service.
  // Only play during narration; silence before microphone activation.
  let atmosphereEnabled = false;
  let atmosphereLevel = 1;
  let atmosphereDucked = false;
  const ATMOSPHERE_LEVELS = [0.018, 0.032, 0.05];
  /** @type {AudioContext|null} */ let atmosphereContext = null;
  /** @type {AudioBufferSourceNode|null} */ let atmosphereSource = null;
  /** @type {AudioBufferSourceNode|null} */ let atmosphereCue = null;
  /** @type {GainNode|null} */ let atmosphereGain = null;

  // Device-local presentation preferences only. Never persist a microphone
  // session, story text, a transcript, an enabled playback flag or game state.
  const AUDIO_PREFS_KEY = "civication.audio.preferences.v1";

  /** @param {string|null} raw */
  function parseAudioPreferences(raw) {
    try {
      const value = JSON.parse(raw || "null");
      if (!value || value.version !== 1) return null;
      return {
        rate: Number.isInteger(value.rate) && value.rate >= 0 && value.rate < AUDIO_RATES.length ? value.rate : 1,
        cast: typeof value.cast === "boolean" ? value.cast : true,
        level: Number.isInteger(value.level) && value.level >= 0 && value.level < ATMOSPHERE_LEVELS.length ? value.level : 1
      };
    } catch { return null; }
  }

  function restoreAudioPreferences() {
    try {
      const prefs = parseAudioPreferences(window.localStorage?.getItem(AUDIO_PREFS_KEY) || null);
      if (!prefs) return;
      audioRateIndex = prefs.rate;
      audioCastEnabled = prefs.cast;
      atmosphereLevel = prefs.level;
    } catch { /* storage disabled: default settings remain usable */ }
  }

  function saveAudioPreferences() {
    try {
      window.localStorage?.setItem(AUDIO_PREFS_KEY, JSON.stringify({
        version: 1, rate: audioRateIndex, cast: audioCastEnabled, level: atmosphereLevel
      }));
    } catch { /* settings remain effective for this session */ }
  }

  restoreAudioPreferences();

  function atmosphereConstructor() {
    const browser = /** @type {any} */ (window);
    return browser.AudioContext || browser.webkitAudioContext;
  }

  /** @param {string} phase @param {string} location @param {string} [pilotScene] */
  function atmosphereProfile(phase, location, pilotScene = "") {
    if (pilotScene === "rommet_01_melding") return {name:"Møterom", cutoff:520, type:"lowpass", fan:58};
    if (pilotScene === "rommet_02_standard") return {name:"Etter møtet", cutoff:340, type:"lowpass", fan:42};
    const place = String(location || "").toLowerCase();
    const time = String(phase || "").toLowerCase();
    if (/(kafe|kafé|cafe|restaurant)/.test(place)) return {name:"Kafé", cutoff:680, type:"bandpass"};
    if (/(kontor|office|arbeid|jobb)/.test(place)) return {name:"Arbeidsmiljø", cutoff:290, type:"lowpass"};
    if (/(gate|trafikk|sentrum|street|byrom)/.test(place)) return {name:"Bymiljø", cutoff:420, type:"lowpass"};
    if (/(buss|trikk|togstasjon|t-bane|t_bane|metro)/.test(place)) return {name:"Kollektivtransport", cutoff:220, type:"lowpass"};
    if (/(hjem|leilighet|bolig|kjøkken)/.test(place)) return {name:"Hjemme", cutoff:260, type:"lowpass"};
    if (/(park|skog|natur|hage|garden)/.test(place)) return {name:"Natur", cutoff:1250, type:"lowpass"};
    if (/(natt|night|sleep|recovery)/.test(time)) return {name:"Natt", cutoff:180, type:"lowpass"};
    if (/(kveld|evening|day_end)/.test(time)) return {name:"Kveld", cutoff:320, type:"lowpass"};
    if (/(morgen|morning|day_start)/.test(time)) return {name:"Morgen", cutoff:900, type:"lowpass"};
    return {name:"Dag", cutoff:530, type:"lowpass"};
  }

  function stopAtmosphere() {
    for (const source of [atmosphereSource, atmosphereCue]) {
      if (!source) continue;
      try { source.stop(); } catch { /* already stopped */ }
      source.disconnect();
    }
    atmosphereCue = null;
    if (atmosphereGain) { try { atmosphereGain.disconnect(); } catch {} }
    atmosphereSource = null;
    atmosphereGain = null;
  }

  // Called only from an explicit player gesture, not on page load.
  async function unlockAtmosphere() {
    if (!atmosphereEnabled || !atmosphereConstructor()) return;
    try {
      if (!atmosphereContext) atmosphereContext = new (atmosphereConstructor())();
      const ctx = atmosphereContext;
      if (ctx && ctx.state === "suspended") await ctx.resume();
    } catch { /* narration remains available */ }
  }

  /** @param {AudioContext} ctx @param {string} sceneId */
  function createRenholderCue(ctx, sceneId) {
    if (sceneId !== "rommet_01_melding" && sceneId !== "rommet_02_standard") return null;
    const phone = sceneId === "rommet_01_melding";
    const events = phone ? [[0.05, 0.13], [0.24, 0.13]]
      : [[0.08, 0.14], [0.43, 0.09], [0.68, 0.09], [0.93, 0.09]];
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.05), ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (const [start, duration] of events) {
      const offset = Math.round(start * ctx.sampleRate);
      const length = Math.round(duration * ctx.sampleRate);
      for (let i = 0; i < length; i++) {
        const position = i / length;
        const envelope = Math.min(1, position * 12) * (1 - position) ** 2;
        const frequency = phone ? 148 : start < 0.2 ? 74 : 52;
        const tone = Math.sin(2 * Math.PI * frequency * i / ctx.sampleRate);
        const texture = Math.random() * 2 - 1;
        samples[offset + i] = (tone * 0.42 + texture * 0.13) * envelope;
      }
    }
    return buffer;
  }

  /** @param {HTMLElement} panel */
  function startAtmosphere(panel) {
    stopAtmosphere();
    if (!atmosphereEnabled || !audioEnabled || voiceSession ||
        !atmosphereContext || atmosphereContext.state !== "running" || !voiceSurfaceActive(panel)) return;
    try {
      const ctx = atmosphereContext;
      const scene = panel.querySelector(".civi-lifestory-scene");
      const pilotScene = state?.rolle === "renholder" ? scene?.getAttribute("data-lifestory-audio-scene") || "" : "";
      const profile = atmosphereProfile(String(state?.fase || ""), scene?.getAttribute("data-lifestory-location") || "", pilotScene);
      const buffer = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      // Smoothed noise: a restrained impression of a room or outside air,
      // not recordings of actual people, traffic, birds or weather.
      let sample = 0;
      const fanStep = 2 * Math.PI * (profile.fan ?? 0) / ctx.sampleRate;
      for (let i = 0; i < data.length; i++) {
        sample = 0.94 * sample + 0.06 * (Math.random() * 2 - 1);
        const edge = Math.min(1, i / 512, (data.length - 1 - i) / 512);
        const ventilation = fanStep ? 0.12 * Math.sin(i * fanStep) : 0;
        data[i] = (sample + ventilation) * edge;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = /** @type {BiquadFilterType} */ (profile.type);
      filter.frequency.value = profile.cutoff;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      atmosphereSource = source;
      atmosphereGain = gain;
      updateAtmosphereGain();
      source.start();
      const cueBuffer = createRenholderCue(ctx, pilotScene);
      if (cueBuffer) {
        const cue = ctx.createBufferSource();
        cue.buffer = cueBuffer;
        cue.connect(gain);
        atmosphereCue = cue;
        cue.start();
      }
    } catch { stopAtmosphere(); }
  }

  /** @param {HTMLElement} panel */
  function updateAtmosphereControls(panel) {
    const toggle = panel.querySelector("[data-lifestory-atmosphere]");
    const level = panel.querySelector("[data-lifestory-atmosphere-level]");
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(atmosphereEnabled));
      toggle.textContent = atmosphereEnabled ? "Miljølyd: på" : "Miljølyd: av";
    }
    if (level) level.textContent = "Miljøvolum: " + ["Lav", "Middels", "Høy"][atmosphereLevel];
  }

  /** @param {boolean} [offerFocus] @param {boolean} [focused] */
  function audioControlsHtml(offerFocus = false, focused = false) {
    if (!audioSupported() && !voiceConstructor()) return "";
    return '<section class="civi-audio-player" data-lifestory-audio-controls aria-label="Lydbokspiller">'
      + '<div class="civi-audio-heading"><strong>Lydbok</strong><span data-lifestory-player-state>'
      + (voiceSession ? "Mikrofon på" : audioEnabled ? "Lydmodus på" : "Avslått") + '</span></div>'
      + (offerFocus ? '<button type="button" class="civi-lifestory-choice civi-audio-focus-toggle" data-lifestory-listening-focus aria-pressed="'
        + String(focused) + '">' + (focused ? "Vis hele Min dag" : "Lyttemodus") + '</button>' : "")
      + '<div class="civi-audio-primary">'
      + (audioSupported() ? '<button type="button" class="civi-lifestory-choice" data-lifestory-audio-toggle aria-pressed="'
      + String(audioEnabled) + '">' + (audioEnabled ? "⏸ Stopp lydbok" : "🎧 Lytt til Min dag") + '</button>'
      + '<button type="button" class="civi-lifestory-choice" data-lifestory-audio-repeat'
      + (audioEnabled ? "" : " hidden") + '>Les på nytt</button>' : "")
      + (voiceConstructor() ? '<button type="button" class="civi-lifestory-choice" data-lifestory-voice aria-pressed="'
      + String(!!voiceSession) + '">' + (voiceSession ? "■ Avbryt mikrofon" : "🎙 Svar med stemmen") + '</button>' : "")
      + '</div><div class="civi-audio-status"><small data-lifestory-audio-status role="status"></small>'
      + (voiceConstructor() ? '<small data-lifestory-voice-status role="status">' + escapeHtml(voiceMessage) + '</small>' : "")
      + '</div><div class="civi-audio-settings" aria-label="Lydinnstillinger">'
      + (audioSupported() ? '<button type="button" class="civi-lifestory-choice" data-lifestory-audio-rate>Lesehastighet: '
        + String(AUDIO_RATES[audioRateIndex]).replace(".", ",") + '×</button>'
      + '<button type="button" class="civi-lifestory-choice" data-lifestory-audio-cast aria-pressed="'
        + String(audioCastEnabled) + '">' + (audioCastEnabled ? "Ulike stemmer: på" : "Ulike stemmer: av") + '</button>'
      + (atmosphereConstructor() ? '<button type="button" class="civi-lifestory-choice" data-lifestory-atmosphere aria-pressed="'
        + String(atmosphereEnabled) + '">' + (atmosphereEnabled ? "Miljølyd: på" : "Miljølyd: av") + '</button>'
        + '<button type="button" class="civi-lifestory-choice" data-lifestory-atmosphere-level>Miljøvolum: '
        + ["Lav", "Middels", "Høy"][atmosphereLevel] + '</button>' : "") : "")
      + (voiceConstructor() && audioSupported() ? '<button type="button" class="civi-lifestory-choice" data-lifestory-handsfree aria-pressed="'
        + String(handsFreeEnabled) + '">' + (handsFreeEnabled ? "Håndfri: på" : "Håndfri: av") + '</button>' : "")
      + '</div>'
      + (voiceConstructor() ? '<small class="civi-audio-note">Si bokstaven, eller trykk på svarboksen. Mikrofonen åpnes ved trykk, eller i opptil 12 sekunder etter opplesning når håndfri er på. Nettleseren kan behandle tale via en nettjeneste.</small>' : "")
      + '</section>';
  }

  // View-only preference on the existing Min dag surface. No game state,
  // microphone permission, playback or calendar action is changed.
  /** @param {HTMLElement} panel */
  function toggleListeningFocus(panel) {
    const button = panel.querySelector("[data-lifestory-listening-focus]");
    if (!button) return;
    const focused = panel.getAttribute("data-lifestory-listening") !== "true";
    panel.setAttribute("data-lifestory-listening", String(focused));
    button.setAttribute("aria-pressed", String(focused));
    button.textContent = focused ? "Vis hele Min dag" : "Lyttemodus";
  }

  /** @param {HTMLElement} panel @param {string} [message] */
  function updateAudioControls(panel, message = "") {
    updatePlayerState(panel);
    const toggle = panel.querySelector("[data-lifestory-audio-toggle]");
    const repeat = panel.querySelector("[data-lifestory-audio-repeat]");
    const status = panel.querySelector("[data-lifestory-audio-status]");
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(audioEnabled));
      toggle.textContent = audioEnabled ? "⏸ Stopp lydbok" : "🎧 Lytt til Min dag";
    }
    if (repeat) /** @type {HTMLElement} */ (repeat).hidden = !audioEnabled;
    if (status) status.textContent = message;
    updateAtmosphereControls(panel);
    const rate = panel.querySelector("[data-lifestory-audio-rate]");
    const cast = panel.querySelector("[data-lifestory-audio-cast]");
    if (rate) rate.textContent = "Lesehastighet: " + String(AUDIO_RATES[audioRateIndex]).replace(".", ",") + "×";
    if (cast) {
      cast.setAttribute("aria-pressed", String(audioCastEnabled));
      cast.textContent = audioCastEnabled ? "Ulike stemmer: på" : "Ulike stemmer: av";
    }
  }

  function stopStoryAudio() {
    stopAtmosphere();
    audioGeneration += 1;
    atmosphereDucked = false;
    window.clearTimeout(audioPauseTimer);
    audioPauseTimer = 0;
    if (storyClip) {
      storyClip.pause();
      storyClip = null;
    }
    if (audioUtterance && audioSupported()) window.speechSynthesis.cancel();
    audioUtterance = null;
  }

  /** @param {string} sceneId @param {string} [choiceId] */
  function renholderPilotClip(sceneId, choiceId = "") {
    if (state?.rolle !== "renholder") return "";
    const pilotChoices = sceneId === "rommet_01_melding"
      ? ["beroeringspunkter", "synlig_runde", "spor_amina"]
      : sceneId === "rommet_02_standard"
        ? ["forklar_forskjellen", "ta_paa_deg", "foreslaa_sjekkliste"] : null;
    if (!pilotChoices || (choiceId && !pilotChoices.includes(choiceId))) return "";
    return "audio/civication/renholder/" + sceneId + (choiceId ? "/" + choiceId : "/scene") + ".mp3";
  }

  /** @param {string} url @param {() => void} done @param {() => void} fallback */
  function playStoryClip(url, done, fallback) {
    const clip = new window.Audio(url);
    clip.playbackRate = AUDIO_RATES[audioRateIndex];
    storyClip = clip;
    const settle = (/** @type {() => void} */ callback) => {
      if (storyClip !== clip) return;
      window.clearTimeout(audioPauseTimer);
      audioPauseTimer = 0;
      storyClip = null;
      clip.pause();
      callback();
    };
    const fail = () => settle(fallback);
    clip.onended = () => settle(done);
    clip.onerror = fail;
    clip.onplaying = () => {
      if (storyClip !== clip) return;
      window.clearTimeout(audioPauseTimer);
      audioPauseTimer = 0;
    };
    audioPauseTimer = window.setTimeout(fail, 1800);
    try { clip.play().catch(fail); } catch { fail(); }
  }

  function updateAtmosphereGain() {
    if (!atmosphereContext || !atmosphereGain) return;
    const gain = atmosphereGain.gain;
    const now = atmosphereContext.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(ATMOSPHERE_LEVELS[atmosphereLevel] * (atmosphereDucked ? 0.25 : 1), now, 0.08);
  }

  // The spoken chapter marker follows the existing calendar and authored
  // phase. It never creates a new phase or changes a game state.
  /** @param {number} day @param {string} phase @param {string} role @param {boolean} summary */
  function audioDayPhase(day, phase, role, summary) {
    if (!Number.isInteger(day) || day < 1 || !phase) return null;
    const label = summary ? "Dagens oppsummering" : phase;
    return { key: JSON.stringify([role, day, label]), text: "Dag " + day + ". " + label + "." };
  }

  /** @param {string} speaker @param {string} text @param {number} rate @param {string} [format] */
  function storyDelivery(speaker, text, rate, format = "") {
    if (!speaker) return {rate, pitch: 1};
    if (speaker === "innboks") return {rate: rate * 0.96, pitch: 1};

    // Give each sender a stable rhythm, even on devices with one Norwegian voice.
    let hash = 0;
    for (const character of speaker) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) >>> 0;
    const formatPace = format === "telefon" ? 1.06 : format === "brev" ? 0.9 : 1;
    const pace = [0.92, 0.97, 1.03, 1.08][hash % 4] * formatPace;
    const pitch = [0.90, 0.97, 1.04, 1.11][Math.floor(hash / 4) % 4];
    // Keep emphasis subtle and tied to the author's punctuation.
    if (/!$/.test(text)) return {rate: rate * pace * 1.04, pitch: pitch + 0.06};
    if (/\?$/.test(text)) return {rate: rate * pace * 0.97, pitch};
    return {rate: rate * pace, pitch};
  }

  /** @param {HTMLElement} panel @param {boolean} [force] */
  function readStoryAudio(panel, force = false) {
    if (!audioEnabled || !audioSupported() || voiceSession || (audioOwner && audioOwner !== panel)) return;
    audioOwner = panel;
    if (!voiceSurfaceActive(panel)) {
      handsFreeEnabled = false;
      audioEnabled = false;
      stopVoiceInput();
      stopStoryAudio();
      audioKey = "";
      audioOwner = null;
      return;
    }
    const scene = panel.querySelector(".civi-lifestory-scene");
    const summary = panel.querySelector(".civi-lifestory-summary");
    const mail = panel.querySelector(".civi-next-action-card");
    const surface = scene || summary || mail || panel.querySelector("[data-lifestory-paused]");
    const consequence = panel.querySelector(".civi-lifestory-konsekvens > p")?.textContent?.trim() || "";
    const buttons = voiceChoices(panel);
    const title = surface?.querySelector("h3")?.textContent?.trim() || "";
    const story = mail ? Array.from(mail.querySelectorAll(".civi-next-action-body p, .civi-next-action-sub"))
      .map(element => element.textContent?.trim() || "").filter(Boolean).join(" ")
      : surface?.querySelector("p")?.textContent?.trim() || "";
    const recap = summary ? Array.from(summary.querySelectorAll(
      ".civi-lifestory-ending h3, .civi-lifestory-ending p, .civi-lifestory-stamp, " +
      ".civi-lifestory-next-chapter p, .civi-lifestory-actions > p, [data-lifestory-day-blocker]"
    )).map(element => element.textContent?.trim() || "").filter(Boolean) : [];
    const choices = buttons.map(button => "Alternativ "
      + (button.querySelector("span")?.textContent?.trim() || button.textContent?.trim() || "")
      + (button.hasAttribute("disabled") ? ". Ikke tilgjengelig. " + (button.querySelector(".civi-lifestory-skill-hint")?.textContent || button.getAttribute("title") || "") : ""));
    const key = JSON.stringify([state?.rolle, state?.dag, state?.fase,
      voiceSceneKey(panel), mail?.getAttribute("data-mail-id"), consequence, title, story, recap, choices]);
    if (!force && key === audioKey) return;
    audioKey = key;
    stopStoryAudio();
    startAtmosphere(panel);
    const generation = audioGeneration;
    const spokenSceneKey = voiceSceneKey(panel);
    const sender = scene?.getAttribute("data-lifestory-speaker") || "";
    // Only authored messages with a sender get a character voice. The
    // narrator reads scene descriptions and choices; no invented dialogue.
    const format = scene?.getAttribute("data-lifestory-spoken-message") || "";
    const sceneClip = renholderPilotClip(scene?.getAttribute("data-lifestory-audio-scene") || "");
    const consequenceClip = sisteKonsekvens
      ? renholderPilotClip(sisteKonsekvens.sceneId, sisteKonsekvens.choiceId) : "";
    const marker = !mail && (scene || summary) && state?.fase
      ? audioDayPhase(Number(getShellDay() ?? state.livsdag ?? state.dag),
        viewPhaseName(state.fase), String(state.rolle || ""), !!summary)
      : null;
    const markerSegment = marker && (force || marker.key !== narratedDayPhaseKey)
      ? {text: marker.text, speaker: "", pauseBefore: 460} : null;
    const navigationHints = [["advance", "fortsett"], ["nextDay", "neste dag"], ["inbox", "åpne innboksen"]]
      .filter(([kind]) => voiceNavigationButton(panel, kind)).map(([, label]) => label);
    const choiceIntro = {text: choices.length ? "Alternativer." : "", speaker: "", pauseBefore: 600};
    const segments = [
      {text: consequence ? "Konsekvens. " + consequence : "", speaker: "", clip: consequenceClip},
      ...(markerSegment ? [markerSegment] : []),
      {text: title, speaker: "", pauseBefore: 420},
      {text: story, speaker: mail ? "innboks" : format ? sender : "", pauseBefore: 360, format, clip: sceneClip},
      ...recap.map(text => ({text, speaker: "", pauseBefore: 300})),
      choiceIntro,
      ...choices.map(text => ({text, speaker: "", pauseBefore: 380})),
      {text: voiceConstructor() && navigationHints.length ? "Du kan også si " + navigationHints.join(" eller ") + "." : "", speaker: ""},
      {text: buttons.some(button => !button.hasAttribute("disabled"))
        ? (handsFreeEnabled ? "Si bare bokstaven, eller trykk på svaret."
          : voiceConstructor() ? "Trykk på mikrofonen og si bare bokstaven, eller trykk på svaret." : "Velg et tilgjengelig svar på skjermen.")
        : "Fortsett med handlingene som vises på skjermen.", speaker: "", pauseBefore: 420}
    ].filter(segment => segment.text);
    let index = 0;
    function next() {
      if (generation !== audioGeneration || !audioEnabled) return;
      if (!voiceSurfaceActive(panel)) {
        handsFreeEnabled = false;
        audioEnabled = false;
        stopVoiceInput();
        stopStoryAudio();
        audioKey = "";
        audioOwner = null;
        return;
      }
      if (index >= segments.length) {
        stopAtmosphere();
        audioUtterance = null;
        updateAudioControls(panel, "Opplesningen er ferdig.");
        openHandsFreeAfterSpeech(panel, spokenSceneKey);
        return;
      }
      const segment = segments[index++];
      if (segment === choiceIntro) {
        atmosphereDucked = true;
        updateAtmosphereGain();
      }
      const finishSegment = () => {
        // Only a completed, current utterance counts as an announced phase.
        if (generation !== audioGeneration || !audioEnabled) return;
        if (marker && segment === markerSegment) narratedDayPhaseKey = marker.key;
        const following = segments[index];
        if (!following) {
          next();
          return;
        }
        const pause = following.speaker !== segment.speaker ? Math.max(520, following.pauseBefore ?? 0) : following.pauseBefore ?? 240;
        audioPauseTimer = window.setTimeout(() => {
          audioPauseTimer = 0;
          next();
        }, pause);
      };
      if (audioCastEnabled && segment.clip && typeof window.Audio === "function") {
        playStoryClip(segment.clip, finishSegment, speakSegment);
      } else {
        speakSegment();
      }
      function speakSegment() {
        const utterance = new window.SpeechSynthesisUtterance(segment.text);
        const speaker = audioCastEnabled ? segment.speaker : "";
        const voice = chooseStoryVoice(window.speechSynthesis.getVoices?.() || [], speaker);
        if (voice) utterance.voice = voice;
        utterance.lang = voice?.lang || "nb-NO";
        const delivery = storyDelivery(speaker, segment.text, AUDIO_RATES[audioRateIndex], segment.format);
        utterance.rate = delivery.rate;
        utterance.pitch = delivery.pitch;
        utterance.onend = finishSegment;
        utterance.onerror = () => {
          if (generation !== audioGeneration) return;
          stopAtmosphere();
          audioUtterance = null;
          handsFreeEnabled = false;
          updateVoiceControls(panel);
          audioEnabled = false;
          audioKey = "";
          updateAudioControls(panel, "Opplesning utilgjengelig. Prøv igjen eller bruk svarboksene.");
        };
        audioUtterance = utterance;
        try { window.speechSynthesis.speak(utterance); }
        catch { handsFreeEnabled = false; updateVoiceControls(panel); audioEnabled = false; audioKey = ""; stopStoryAudio(); updateAudioControls(panel, "Kunne ikke starte opplesning."); }
      }
    }
    updateAudioControls(panel, "Leser opp …");
    next();
  }

  // The inbox remains the sole owner of mail actions. This adapter only
  // labels ordinary answer buttons and reads the current rendered message.
  /** @param {HTMLElement} panel @param {boolean} [takeOver] */
  function syncInboxAudio(panel, takeOver = false) {
    if (!audioSupported() && !voiceConstructor()) return;
    if (!panel.querySelector?.(".civi-next-action-card")) {
      if (audioOwner === panel) { stopVoiceInput(); stopStoryAudio(); audioKey = ""; }
      // An explicit inbox opening from Min dag may precede async mail loading.
      // Only retain that handoff briefly; do not restart audio after another
      // playback interaction, an explicit close, or a hidden destination.
      if (takeOver && audioEnabled && !audioOwner && !voiceSession) {
        pendingInboxAudio = { panel, generation: audioGeneration, expires: Date.now() + 15000 };
      }
      return;
    }
    if (!panel.querySelector("[data-lifestory-audio-controls]")) {
      panel.insertAdjacentHTML("afterbegin", audioControlsHtml());
    }
    const buttons = Array.from(panel.querySelectorAll(
      ".civi-next-action-choices button[data-civi-next-action-answer], " +
      ".civi-next-action-choices button[data-civi-next-action-open-queued], " +
      ".civi-next-action-choices button[data-civi-next-action-acknowledge], " +
      ".civi-next-action-choices button[data-civi-next-action-advance]"
    ));
    buttons.forEach((button, index) => {
      const letter = audioChoiceLetter(index);
      if (!letter) return;
      const text = button.getAttribute("data-lifestory-audio-label") || button.textContent?.trim() || "";
      button.setAttribute("data-lifestory-audio-label", text);
      button.setAttribute("data-lifestory-audio-action", "");
      button.setAttribute("data-lifestory-letter", letter);
      button.textContent = letter + ". " + text;
    });
    inboxAudioPanel = panel;
    const pending = pendingInboxAudio?.panel === panel ? pendingInboxAudio : null;
    if (pending) pendingInboxAudio = null;
    const delayedHandoff = !!pending && pending.generation === audioGeneration &&
      pending.expires >= Date.now() && !audioOwner && !voiceSession;
    if ((takeOver || delayedHandoff) && audioEnabled && voiceSurfaceActive(panel)) {
      stopVoiceInput(); stopStoryAudio(); audioKey = ""; audioOwner = panel;
    }
    if (audioOwner === panel) syncAudioActions(panel);
    else {
      const mic = panel.querySelector("[data-lifestory-voice]");
      if (mic) /** @type {HTMLButtonElement} */ (mic).disabled = !buttons.some(button => !button.hasAttribute("disabled"));
    }
  }

  /** @param {HTMLElement} panel @param {HTMLElement} target */
  function handleInboxAudioClick(panel, target) {
    if (handleAudioPreferences(panel, target)) return true;
    const command = target.closest("[data-lifestory-voice], [data-lifestory-audio-toggle], [data-lifestory-audio-repeat], [data-lifestory-handsfree]");
    if (!command) {
      if (target.closest("[data-civi-next-action-answer], [data-civi-next-action-open-queued], [data-civi-next-action-acknowledge], [data-civi-next-action-advance]") && audioOwner === panel) {
        stopVoiceInput(); stopStoryAudio();
      }
      return false;
    }
    if (audioOwner !== panel) { stopVoiceInput(); stopStoryAudio(); audioKey = ""; audioOwner = panel; }
    if (command.hasAttribute("data-lifestory-voice")) startVoiceInput(panel);
    else if (command.hasAttribute("data-lifestory-handsfree")) {
      handsFreeEnabled = !handsFreeEnabled; stopVoiceInput();
      if (handsFreeEnabled) { audioEnabled = true; readStoryAudio(panel, true); }
    } else if (command.hasAttribute("data-lifestory-audio-toggle")) {
      handsFreeEnabled = false; stopVoiceInput(); audioEnabled = !audioEnabled;
      audioKey = "";
      if (audioEnabled) readStoryAudio(panel, true);
      else { stopStoryAudio(); updateAudioControls(panel); }
    } else { stopVoiceInput(); readStoryAudio(panel, true); }
    return true;
  }

  function closeInboxAudio() {
    pendingInboxAudio = null;
    if (audioOwner !== inboxAudioPanel || !audioOwner) return;
    handsFreeEnabled = false; audioEnabled = false; audioKey = "";
    stopVoiceInput(); stopStoryAudio(); updateAudioControls(audioOwner);
    audioOwner = null;
  }

  // Popup dismissal may be managed by MiniSections rather than NextAction.close.
  // Observe only visibility attributes, never transcript or message text.
  if (typeof window.MutationObserver === "function" && document.body) {
    const observer = new window.MutationObserver(() => {
      if (!audioOwner || (!audioEnabled && !voiceSession) || voiceSurfaceActive(audioOwner)) return;
      handsFreeEnabled = false; audioEnabled = false; audioKey = "";
      stopVoiceInput(); stopStoryAudio(); updateAudioControls(audioOwner);
      audioOwner = null;
    });
    observer.observe(document.body, { subtree: true, attributes: true,
      attributeFilter: ["hidden", "aria-hidden", "class", "style"] });
  }
  /** @type {any} */ (window).CivicationAudio = { syncInboxAudio, handleInboxAudioClick, closeInboxAudio };
  window.addEventListener("pagehide", () => {
    pendingInboxAudio = null;
    handsFreeEnabled = false; audioEnabled = false; audioKey = "";
    stopVoiceInput(); stopStoryAudio();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "hidden") return;
    pendingInboxAudio = null;
    handsFreeEnabled = false;
    stopVoiceInput();
    audioEnabled = false;
    audioKey = "";
    stopStoryAudio();
    const panel = getPanel();
    if (panel) updateAudioControls(panel);
  });

  // Week three reads the actual handover and access flags. It does not
  // reinterpret them as a new work order or invent a receipt on older saves.
  function lilleborgCarryoverText(scene) {
    if (state?.rolle !== "renholder"
        || !["ren_u3_d15_status", "ren_u3_d15_arbeid"].includes(scene.id)) return scene.tekst;
    const flags = state.tidligereValg || {};
    const warehouse = flags.ren_u2_d13_lager_status === "utfort" && flags.ren_u2_lager_utfort === true
      ? "Den delen av lageret du tok sist, står som rengjort."
      : flags.ren_u2_d13_lager_status === "sperret" || flags.ren_u2_d13_lager_tilkomst === "sperret"
        ? "Lageret var fortsatt sperret sist du sjekket."
        : flags.ren_u2_d13_lager_tilkomst === "fri"
          ? "Du fikk bekreftet fri passasje, men har ikke ført lageret som rengjort." : "";
    if (scene.id === "ren_u3_d15_arbeid") {
      return [warehouse, "Amina har funnet et ledig møterom. Det kan du ta hvis du rekker både vasken og egenkontrollen."].filter(Boolean).join(" ");
    }
    const report = flags.ren_u2_d14_rapport_status === "utkast"
      ? "Ukesrapporten ligger fortsatt som utkast. Kari har ikke fått den."
      : flags.ren_u2_d14_rapport_status === "sendt"
        ? flags.ren_u2_d14_kari_mottatt === true
          ? "Kari bekreftet at hun fikk ukesrapporten. Det betyr ikke at alle rom er godkjent."
          : "Ukesrapporten er sendt, men Kari har ikke bekreftet mottak."
        : "Kari ber deg se over romlista fra forrige uke.";
    return [report, warehouse, "Før dere legger dagens rute, må dere skille det som er gjort fra det som står igjen."].filter(Boolean).join(" ");
  }

  /** @param {any} scene @returns {string} */
  function renderSceneHtml(scene) {
    const thread = content.threads.find((t) => t.id === scene.threadId);
    const ts = state.threadState[scene.threadId];
    const representative = state.personRepresentanter?.[scene.avsender];
    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    const valgHtml = (scene.valg || []).map((valg, index) => {
      const letter = audioChoiceLetter(index);
      const required = valg.skills_requirement;
      const status = Runner.getChoiceAvailability(valg);
      const time = creativeHourQuote(scene.id, valg.id);
      const timeHint = time?.ok ? (time.resumed ? "Økta er allerede ført på spillklokka." : "60 spillminutter · ferdig kl. "
          + String(Math.floor(time.end / 60)).padStart(2, "0") + "." + String(time.end % 60).padStart(2, "0"))
        : time ? ({ commitment: "Det er ikke tid før neste avtale.", phase: "Det er mindre enn en time igjen i denne delen av dagen.",
          busy: "Du har noe annet å gjøre ferdig først.", loading: "Sjekker hvor mye tid du har igjen …" })[time.reason] : "";
      const detail = !required ? "" : status.available
        ? "Skills: " + status.label + " " + status.score + " / 100 – tilgjengelig"
        : "Krever " + status.label + " " + status.required + " / 100. Du har "
          + (status.measured ? status.score + " / 100" : "ikke målt Skills");
      return "<button class=\"civi-lifestory-choice\" type=\"button\" data-lifestory-scene=\"" + escapeHtml(scene.id) + "\""
        + " data-lifestory-choice=\"" + escapeHtml(valg.id) + "\""
        + " data-lifestory-letter=\"" + escapeHtml(letter) + "\""
        + (valg.handling ? " data-lifestory-navigates=\"true\"" : "")
        + (time ? " data-creative-hour" : "")
        + (status.available && (!time || time.ok) ? "" : " disabled aria-disabled=\"true\"") + ">"
        + "<span>" + (letter ? escapeHtml(letter) + ". " : "") + escapeHtml(valg.tekst) + "</span>"
        + (valg.tone ? " <small>" + escapeHtml(valg.tone) + "</small>" : "")
        + (timeHint ? " <small>" + escapeHtml(timeHint) + "</small>" : "")
        + (required ? " <small class=\"civi-lifestory-skill-hint\">" + escapeHtml(detail) + "</small>" : "")
        + (/** @type {any} */ (valg).handling ? " <small class=\"civi-lifestory-action-hint\">→ "
          + escapeHtml(/** @type {any} */ (window).CivicationLifestoryActions?.HANDLING_LABELS?.[/** @type {any} */ (valg).handling.type] || "utfører handlingen")
          + "</small>" : "")
        + "</button>";
    }).join("");
    return ""
      + "<article class=\"civi-lifestory-scene\" aria-label=\"Nå-scene\" data-lifestory-speaker=\"" + escapeHtml(scene.avsender || "") + "\""
      + " data-lifestory-audio-scene=\"" + escapeLiteral(scene.id) + "\""
      + " data-lifestory-location=\"" + escapeHtml(scene.stedId || "") + "\""
      + " data-lifestory-spoken-message=\"" + (scene.avsender ? /^(melding|sms|mail|e-post|telefon|dialog|samtale|brev)$/i.exec(String(scene.visningstype || ""))?.[0].toLowerCase() || "" : "") + "\">"
      + "<div class=\"civi-lifestory-kicker\"><span>NÅ</span><span>" + escapeHtml(scenePhaseName(scene)) + "</span><span>" + escapeHtml(scene.visningstype) + "</span>" + (scene.avsender ? "<span>Fra " + escapeHtml(personNavn(scene.avsender)) + "</span>" : "") + "</div>"
      + "<h3>" + escapeHtml(scene.tittel) + "</h3>"
      + "<p>" + escapeHtml(lilleborgCarryoverText(scene)) + "</p>"
      + (representative?.personId && representative.beskrivelse
        ? '<p class="muted"><strong>Fra History Go:</strong> ' + escapeLiteral(representative.beskrivelse) + '</p>' : "")
      + dramatizationNote(sceneHasRepresentative(scene))
      + "<div class=\"civi-lifestory-threadline\">Tråd: <strong>" + escapeHtml(formatThreadTitle(thread || { id: scene.threadId })) + "</strong>" + (ts ? " <span class=\"civi-thread-badge is-" + escapeHtml(ts.status) + "\">" + escapeHtml(formatThreadStatus(ts.status)) + "</span>" : "") + "</div>"
      + "<div class=\"civi-lifestory-choices\" aria-label=\"Valg\">" + valgHtml + "</div>"
      + "</article>";
  }

  function scenePhaseName(scene) {
    const phase = mappedLilleborgStoryPhase(scene);
    if (phase === "forenoon" || phase === "workday") return "I vakta";
    if (phase === "afternoon") return "Etter vakta";
    return viewPhaseName(scene.fase);
  }

  /**
   * @param {string} phaseId
   * @returns {string}
   */
  function viewPhaseName(phaseId) {
    const phase = (content?.faser || []).find((f) => f.id === phaseId);
    return phase ? phase.navn : humanizeId(phaseId);
  }

  /** @param {any} scene @param {any} [choice] @returns {boolean} */
  function sceneHasRepresentative(scene, choice) {
    return !!scene && (content.role.personer || []).some(p => state.personRepresentanter?.[p.id]?.personId
      && (choice ? [choice] : scene.valg || [null]).some(c => window.CivicationLifestoryState.sceneMentionsPerson(scene, p, c)));
  }

  function dramatizationNote(enabled) {
    return enabled ? '<p class="muted" data-lifestory-dramatized>Dramatisert historie med History Go-personer. Dialog og handling er skrevet for spillet.</p>' : "";
  }

  function personNavn(personId) {
    const person = (content.role.personer || []).find((p) => p.id === personId);
    return person ? person.navn : personId;
  }

  /**
   * Fortellingsmessig feedback etter forrige valg (konsekvensTekst).
   * @returns {string}
   */
  function renderKonsekvensHtml() {
    if (!sisteKonsekvens) return "";
    const chips = (sisteKonsekvens.deltas || []).map((delta) =>
      "<span class=\"civi-lifestory-delta " + (delta.delta > 0 ? "is-positive" : "is-negative") + "\">" + escapeHtml(formatMeterDelta(delta)) + "</span>"
    ).join("");
    return ""
      + "<section class=\"civi-lifestory-konsekvens\" aria-live=\"polite\">"
      + "<div class=\"civi-lifestory-section-label\">Konsekvens</div>"
      + (sisteKonsekvens.valgTekst ? "<div class=\"muted\">Etter «" + escapeHtml(sisteKonsekvens.valgTekst) + "»</div>" : "")
      + "<p>" + escapeHtml(sisteKonsekvens.tekst) + "</p>"
      + dramatizationNote(sisteKonsekvens.dramatisert)
      + (chips ? "<div class=\"civi-lifestory-deltas\">" + chips + "</div>" : "")
      + "</section>";
  }

  /**
   * @param {string} threadId
   * @returns {string}
   */
  function traadTittel(threadId) {
    const thread = content.threads.find((t) => t.id === threadId);
    return thread ? thread.tittel : threadId;
  }

  // A chapter can only open through the current Life Story gates. Read the
  // real History Go merit counter; do not award points or choose a life role.
  /**
   * @param {string} badgeId
   * @returns {number}
   */
  function chapterBadgePoints(badgeId) {
    try {
      const merits = JSON.parse(window.localStorage?.getItem("merits_by_category") || "{}");
      const points = Number(merits?.[badgeId]?.points || 0);
      return Number.isFinite(points) ? Math.max(0, points) : 0;
    } catch { return 0; }
  }

  /**
   * @param {any} view
   * @returns {string}
   */
  function renderSummaryHtml(view) {
    const summary = view.oppsummering;
    const valgHtml = summary.valg.map((entry) =>
      "<li><strong>" + escapeHtml(entry.sceneTittel) + "</strong><br><em>" + escapeHtml(entry.valgTekst) + "</em>"
      + (entry.konsekvensTekst ? "<p>" + escapeHtml(entry.konsekvensTekst) + "</p>" : "")
      + "</li>"
    ).join("") || "<li class=\"muted\">Ingen valg ble tatt.</li>";
    const meterHtml = Object.entries(summary.meterEndringer).map(([key, delta]) =>
      "<span class=\"civi-lifestory-delta " + (Number(delta) > 0 ? "is-positive" : "is-negative") + "\">" + escapeHtml(formatMeterDelta({ key, delta })) + "</span>"
    ).join("");
    const traadHtml = [
      [summary.traader.fullfoert, "Fullført"],
      [summary.traader.eskalert, "Eskalert"],
      [summary.traader.hvilende, "Hvilende"]
    ]
      .filter(([ids]) => ids.length)
      .map(([ids, label]) =>
        "<li><strong>" + escapeHtml(label) + ":</strong> " + ids.map((id) => escapeHtml(traadTittel(id))).join(", ") + "</li>"
      ).join("");
    const narrative = summary.valg.filter((entry) => entry.konsekvensTekst).slice(-2).map((entry) => entry.konsekvensTekst).join(" ");
    // Livsstilslinjen: dagens valg teller — vis hvem spilleren er i ferd med å bli.
    const stamp = lifestyleStamp();
    const stampHtml = stamp
      ? "<p class=\"civi-lifestory-stamp\">Valgene dine drar mot: <strong>"
        + escapeHtml((stamp.icon ? stamp.icon + " " : "") + stamp.name) + "</strong></p>"
      : "";
    // Uka kåres en slutt på den siste dagen med innhold. Da kan spilleren
    // fortsette historien, mens omstart ligger under «Mer» i footeren.
    // Uten endings-modulen vises den vanlige dagsoppsummeringen.
    const Endings = /** @type {any} */ (window).CivicationLifestoryEndings;
    const sisteDag = !!(Endings && Endings.isFinalDay(state, content));
    // A new authored week can follow an already-completed one. Show the
    // original factual week-one ending on its declared boundary while
    // retaining the ordinary next-day action. Only the last authored day
    // terminates the entire role; a milestone never blocks progression.
    const ukeslutt = state.dagFerdig && Array.isArray(content.role.ukesluttDager)
      && content.role.ukesluttDager.includes(state.dag);
    const ending = Endings && (sisteDag || ukeslutt) ? Endings.resolveEnding(state, content) : null;
    const authoredEnding = ending && (content.role.endings || []).find(e => e.id === ending.id);
    const onOriginalFinalDay = !content.role.symposium || state.dag === content.role.symposium.sisteDag;
    const endingHtml = ending && onOriginalFinalDay
      ? "<section class=\"civi-lifestory-ending\" aria-label=\"Ukas slutt\">"
        + "<div class=\"civi-lifestory-section-label\">" + (content.fortsettelse ? "Kapittelet er avsluttet" : "Slutten på uka") + "</div>"
        + "<h3>" + escapeHtml(ending.navn) + "</h3>"
        + (ending.tekst ? "<p>" + escapeHtml(ending.tekst) + "</p>" : "")
        + dramatizationNote(authoredEnding && sceneHasRepresentative({ tittel: authoredEnding.navn, tekst: authoredEnding.tekst }))
        + "</section>"
      : "";
    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    const next = (content.role.symposium?.fortsettelser || []).find((n) => Runner.canStartContinuation?.(state, content, n));
    const continuationHtml = next
      ? '<button class="civi-btn primary" type="button" data-lifestory-continue="' + escapeHtml(next.id) + '"' + (continuing ? ' disabled' : '') + '>' + (continuing ? "Åpner fortsettelsen …" : escapeHtml(next.navn)) + '</button>'
      : "";
    const chosenLifePosition = sisteDag && !next ? getRoleSuggestion() : null;
    const pendingPrivate = !!Runner.hasPendingPrivateScenes?.(state, content);
    // Private Life Stories remain playable without a badge. The History Go
    // guide is optional and must also appear when private stories continue.
    // Show the first-week invitation once, then save the next milestone for
    // the real final private day. Repeating week-one endings on days 8–20
    // made the player's growing life feel like the same mail every morning.
    const offerExploration = sisteDag && !next && (!pendingPrivate || onOriginalFinalDay);
    const threeWeekDirection = state.livsdag >= 21 &&
      state.arkiv?.some(entry => /^wave_e_life21_d21_/.test(entry.sceneId) && entry.livsdag >= 21)
      ? state.tidligereValg?.life21_direction || state.privatHistorie?.flagg?.life21_direction
      : null;
    const threeWeekLabels = {
      skaper: "Skaper", narmiljobygger: "Nærmiljøbygger",
      relasjonsbygger: "Relasjonsbygger", hverdagsbygger: "Hverdagsbygger",
      utforsker: "Utforsker"
    };
    const required = Number(chosenLifePosition?.threshold);
    const hasPointGate = Number.isFinite(required) && required > 0 && !!chosenLifePosition?.badge_id;
    const earned = hasPointGate ? chapterBadgePoints(chosenLifePosition.badge_id) : 0;
    const needsMerits = hasPointGate && earned < required;
    const nextChapterHint = !offerExploration ? "" :
      '<section class="civi-lifestory-next-chapter" role="status" aria-label="Veien videre">'
      + '<h4>Veien videre</h4>'
      + (threeWeekDirection && threeWeekLabels[threeWeekDirection]
        ? '<p>Tre uker med konkrete valg har gjort <strong>' + escapeHtml(threeWeekLabels[threeWeekDirection])
          + '</strong> til en mulig livsretning. Du velger selv om den skal være aktiv i livsprofilen. '
          + 'Du kan samtidig søke jobb og takke ja til et reelt jobbtilbud.</p>'
        : chosenLifePosition
        ? '<p>Privatlivet kan fortsette uansett jobbstatus. Du har vist interesse for <strong>' + escapeHtml(chosenLifePosition.navn) + '</strong>. Vil du åpne dette ekstra historiekapittelet, kreves riktig opptjening og et frivillig valg av livsposisjon.</p>'
          + (needsMerits ? '<p>Du har ' + escapeHtml(earned) + ' av ' + escapeHtml(required) + ' poeng i ' + escapeHtml(chosenLifePosition.badge_id) + '. Ta quizer i History Go for å bygge kunnskap.</p>'
            : hasPointGate ? '<p>Du har nok poeng. Åpne livsposisjonene og velg ' + escapeHtml(chosenLifePosition.navn) + ' for å låse opp neste kapittel.</p>'
              : '<p>Undersøk hvilke krav som gjelder for livsposisjonen før du fortsetter.</p>')
        : '<p>Du kan fortsette privatlivet uten jobb eller livsposisjon. Utforsk History Go når du vil for å bygge kunnskap, utvide samlingen og finne nye muligheter i livsverdenen.</p>')
      + '<div class="civi-lifestory-actions">'
      + '<button class="civi-btn primary" type="button" data-lifestory-study>Utforsk History Go</button>'
      + '<button class="civi-btn" type="button" data-lifestory-life-profile>Se livsposisjoner</button>'
      + '</div></section>';
    // A pending mail needs a reachable player action in Min dag, even when
    // there is no active job or visible top-action card.
    // The action selector is a read-only hint, not the canonical day gate.
    // A transient selector error must never hide the playable day summary.
    let pendingDayAction = null;
    try {
      pendingDayAction = window.CivicationNextActionSelector?.getCurrent?.() || null;
    } catch (_) { /* DayProgression still owns the real day transition. */ }
    const needsInboxFirst = !!pendingDayAction && !pendingDayAction.canStartNewDay;
    // The day controller can know about queued or unanswered mail before the
    // action selector has a card. Give the player a read-only inbox shortcut
    // proactively rather than making them try a failed day rollover first.
    // No new gating here: only the canonical progression can block a new day.
    let pendingPhaseMail = null;
    try {
      const inspection = window.CivicationDayProgression?.inspect?.();
      if (inspection && [
        inspection.openItemsInPhase, inspection.queuedItemsInPhase,
        inspection.deliveredItemsInPhase, inspection.openInboxItems
      ].some((count) => Number(count) > 0)) pendingPhaseMail = inspection;
    } catch (_) { /* the existing shell remains authoritative */ }
    const inboxAvailable = typeof window.CivicationNextActionUI?.open === "function";
    const canInspectPendingMail = !!pendingPhaseMail && inboxAvailable;
    const canInspectBlockedDay = !!continuationError && inboxAvailable;
    const pendingDayActionHtml = inboxAvailable && (needsInboxFirst || canInspectPendingMail || canInspectBlockedDay)
      ? '<button class="civi-btn" type="button" data-lifestory-next-action>Åpne innboksen</button>'
      : "";
    const pendingPhaseNote = canInspectPendingMail && !needsInboxFirst && !continuationError
      ? '<p class="muted civi-lifestory-pending-phase" role="status">Du har noe å følge opp i fasen '
        + escapeHtml(pendingPhaseMail.phaseLabel || "dagens fase")
        + '. Åpne innboksen for å se hva som gjenstår.</p>'
      : "";
    const blockedDayNote = needsInboxFirst
      ? '<p class="muted" role="status">Du har fortsatt en melding eller oppgave i dag. '
        + (inboxAvailable ? 'Åpne innboksen og fullfør den' : 'Fullfør den i Civication')
        + ' før du starter neste dag.</p>'
      : pendingPhaseNote;
    const nextDayDisabled = needsInboxFirst ? ' disabled title="Fullfør dagens meldinger først"' : '';
    const completedChapterCanCloseDay = sisteDag && !pendingPrivate && state.livsdag >= 21
      && getShellDay() === state.livsdag && state.kalenderDag === state.livsdag;
    const completedChapterNotice = sisteDag && !pendingPrivate && state.livsdag >= 21
      && !completedChapterCanCloseDay
      ? '<p class="muted" role="status">Dette Life Story-kapitlet er ferdig. Arbeid, privatliv og økonomi fortsetter i Civication mens nye kapitler blir tilgjengelige.</p>'
      : '';
    const cal = window.CivicationCalendar;
    const phase = cal?.getPhase?.() || cal?.getClock?.()?.phase;
    const dayStillOpen = !!phase && phase !== "day_end";
    const handlingsHtml = sisteDag
      ? "<div class=\"civi-lifestory-actions\">"
        + continuationHtml
        + nextChapterHint
        + (pendingPrivate ? '<button class="civi-btn primary" type="button" data-lifestory-next-day' + nextDayDisabled + '>Fortsett privatlivet</button>' : "")
        + (completedChapterCanCloseDay ? '<button class="civi-btn primary" type="button" data-lifestory-next-day' + nextDayDisabled + '>'
          + (dayStillOpen ? "Fortsett dagen" : "Start neste dag") + '</button>' : "")
        + completedChapterNotice
        + blockedDayNote
        + pendingDayActionHtml
        + "</div>"
      : "<div class=\"civi-lifestory-actions\">"
        + continuationHtml
        + '<button class="civi-btn primary" type="button" data-lifestory-next-day' + nextDayDisabled + '>' + (dayStillOpen ? 'Fortsett dagen' : 'Start neste dag') + '</button>'
        + blockedDayNote
        + pendingDayActionHtml
        + "</div>";
    return ""
      + "<section class=\"civi-lifestory-summary\" aria-label=\"Dagsoppsummering\">"
      + "<div class=\"civi-lifestory-section-label\">Dagsoppsummering</div>"
      + (dayStillOpen ? "<h3>Valgene dine er lagret</h3><p>Spilldagen fortsetter.</p>"
        : "<h3>Dag " + escapeHtml(summary.dag) + " er over</h3>"
          + (narrative ? "<p>" + escapeHtml(narrative) + "</p>" : "<p class=\"muted\">Dagen er avsluttet og valgene dine er lagret i arkivet.</p>"))
      + dramatizationNote(summary.valg.some(entry => Object.keys(entry.personRepresentanter || {}).some(id => entry.personRepresentanter[id]?.personId)))
      + stampHtml
      + "<details class=\"civi-lifestory-disclosure\" data-lifestory-disclosure=\"day-recap\"><summary>Dagens valg, tråder og endringer</summary>"
      + "<h4>Meter-endringer siden morgenen</h4><div class=\"civi-lifestory-deltas\">" + (meterHtml || "<span class=\"muted\">Ingen målbare endringer.</span>") + "</div>"
      + (traadHtml ? "<h4>Tråder som endret status</h4><ul>" + traadHtml + "</ul>" : "")
      + "<h4>Viktige valg i dag</h4><ul>" + valgHtml + "</ul></details>"
      + (state.kalenderDag === getShellDay()
        ? (window.CivicationSpatialDayBridge?.renderDayLeisureRecap?.(state.kalenderDag) || "") : "")
      + endingHtml
      + (continuationError ? '<p class="civi-lifestory-day-blocker" data-lifestory-day-blocker role="alert" tabindex="-1">' + escapeHtml(continuationError) + '</p>' : "")
      + handlingsHtml
      + "</section>";
  }

  /**
   * @param {any} view
   * @returns {string}
   */
  function renderPreviousChoiceHtml(view) {
    // The last documented consequence stays visible after a reload or day
    // change. This is a read-only excerpt from the canonical choice archive.
    if (sisteKonsekvens || view.dagFerdig) return "";
    const previous = [...(view.arkiv || [])].reverse().find(entry => entry.konsekvensTekst);
    if (!previous) return "";
    const text = String(previous.konsekvensTekst).trim();
    const excerpt = text.length > 170 ? text.slice(0, 170).replace(/\s+\S*$/, "") + "…" : text;
    return '<section class="civi-lifestory-previous" aria-label="Et tidligere valg har betydning">'
      + '<strong>Et tidligere valg har betydning</strong><p>' + escapeHtml(excerpt)
      + '</p></section>';
  }

  function renderPanelsHtml(view) {
    const symposium = window.CivicationLifestoryRunner.getSymposium(state, content);
    const allThreads = Object.entries(state.threadState || {}).map(([id, ts]) => {
      const thread = content.threads.find((t) => t.id === id) || { id };
      return Object.assign({}, thread, { status: ts.status, step: ts.step });
    }).sort((a, b) => {
      if (symposium?.hovedtraad) {
        if (a.id === symposium.hovedtraad.id) return -1;
        if (b.id === symposium.hovedtraad.id) return 1;
      }
      const rank = { escalated: 0, active: 1, dormant: 2, completed: 3 };
      return (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    });
    const hiddenCount = Math.max(0, allThreads.length - 6);
    const traaderHtml = allThreads.slice(0, 6).map((thread) =>
      "<li class=\"civi-thread-row is-" + escapeHtml(thread.status) + "\"><span>" + escapeHtml(formatThreadTitle(thread)) + "</span><span class=\"civi-thread-badge is-" + escapeHtml(thread.status) + "\">" + escapeHtml(formatThreadStatus(thread.status)) + "</span></li>"
    ).join("") + (hiddenCount ? "<li class=\"muted\">+ " + hiddenCount + " flere tråder</li>" : "");

    const kalenderHtml = view.dagsplan.map((avtale) =>
      "<li><span class=\"muted\">" + escapeHtml(avtale.klokke) + "</span> " + escapeHtml(avtale.tekst) + "</li>"
    ).join("");
    const senereHtml = view.senereIDag.map((scene) =>
      "<li><span class=\"muted\">" + escapeHtml(scenePhaseName(scene)) + "</span> " + escapeHtml(scene.tittel || scene.visningstype) + "</li>"
    ).join("");

    const arkivHtml = view.arkiv.length
      ? view.arkiv.slice(-4).reverse().map((entry) =>
          "<li><strong>" + escapeHtml(viewPhaseName(entry.fase)) + ": " + escapeHtml(entry.sceneTittel)
          + "</strong><br><em>" + escapeHtml(entry.valgTekst) + "</em>"
          + (entry.konsekvensTekst ? "<br><small>" + escapeHtml(entry.konsekvensTekst) + "</small>" : "") + "</li>"
        ).join("")
      : "<li class=\"muted\">Ingen valg tatt ennå.</li>";

    return ""
      + '<aside class="civi-lifestory-panels" aria-label="Flere muligheter">'
      + renderWaveAOverviewHtml()
      + '<details class="civi-lifestory-disclosure" data-lifestory-disclosure="later"><summary>Senere i dag (' + (view.dagsplan.length + view.senereIDag.length) + ')</summary><ul>' + (kalenderHtml + senereHtml || '<li class="muted">Ingen flere planlagte scener.</li>') + '</ul></details>'
      + '<details class="civi-lifestory-disclosure civi-lifestory-history" data-lifestory-disclosure="history"><summary>Historikk og tidligere valg (' + view.arkiv.length + ')</summary><div class="civi-lifestory-history-content">'
      + '<details class="civi-lifestory-disclosure" data-lifestory-disclosure="threads"><summary>Historietråder (' + allThreads.length + ')</summary><ul>' + (traaderHtml || '<li class="muted">Ingen tråder ennå.</li>') + '</ul></details>'
      + '<details class="civi-lifestory-disclosure" data-lifestory-disclosure="archive"><summary>Tidligere valg (' + view.arkiv.length + ')</summary><ul>' + arkivHtml + '</ul></details>'
      + renderStoryHistoryPeriods()
      + renderSymposiumHtml(symposium)
      + '</div></details>'
      + '</aside>';
  }



  // Archived choices, not inferred events, and never an assumed calendar date.
  function renderStoryHistoryPeriods() {
    const history = window.CivicationLifestoryState?.getHistoryPeriods?.(state);
    if (!history) return "";
    const periods = history.periods.map(period => {
      const days = new Map();
      for (const entry of period.entries) {
        if (!days.has(entry.livsdag)) days.set(entry.livsdag, []);
        days.get(entry.livsdag).push(entry);
      }
      const dayMarkup = [...days.entries()].map(([day, entries]) =>
        '<li><strong>Livsdag ' + day + '</strong><ul>' + entries.map(entry =>
          '<li><strong>' + escapeHtml(entry.sceneTittel) + '</strong> – ' + escapeHtml(entry.valgTekst)
          + (entry.rolle && !entry.shared ? ' <small>(' + escapeHtml(entry.rolle) + ')</small>' : '')
          + (entry.konsekvensTekst ? '<br><small>' + escapeHtml(entry.konsekvensTekst) + '</small>' : '')
          + '</li>').join("") + '</ul></li>').join("");
      return '<details class="civi-lifestory-disclosure" data-lifestory-disclosure="life-period-' + period.fromDay
        + '"><summary>Livsdag ' + period.fromDay + '–' + period.toDay + ' · '
        + period.entries.length + ' valg · ' + period.activeDays + ' dager med valg</summary><ul>'
        + dayMarkup + '</ul></details>';
    }).join("");
    const omitted = history.undatedCount + history.conflictCount;
    return '<details class="civi-lifestory-disclosure" data-lifestory-disclosure="life-periods"><summary>Livshistorikk – '
      + history.choiceCount + ' dokumenterte valg</summary><p class="muted">Viser lagrede fortellingsvalg fra nåværende og tidligere roller i perioder på 30 livsdager, ikke kalenderdatoer.</p>'
      + (periods || '<p class="muted">Ingen daterte valg i arkivet ennå.</p>')
      + (omitted ? '<p class="muted">' + omitted + ' arkivvalg uten sikker livsdag eller med motstridende opplysninger vises ikke her.</p>' : '')
      + '</details>';
  }

  // A projection of the SAME saved Life Story state, including role snapshots.
  // No past visit/meeting is invented from a scheduled calendar entry.
  function renderWaveAOverviewHtml() {
    if (!state) return "";
    const roles = [{ id: state.rolle, save: state }].concat(
      Object.entries(state.rolleTilstander || {}).map(([id, save]) => ({ id, save }))
    );
    const histories = roles.flatMap(({ id, save }) => (save?.arkiv || [])
      .filter(entry => WAVE_A_SCENE_ID.test(String(entry.sceneId || "")))
      .map(entry => ({ ...entry, savedRole: id })));
    const pending = getPendingWaveAEvent() ||
      window.CivicationWaveAPrivateRoleBridge?.getPendingEvent?.();
    const rows = Object.entries(WAVE_A_TITLES).map(([type, title]) => {
      const matching = histories.filter(entry => {
        const id = String(entry.sceneId);
        return id.startsWith("wave_a_" + type + "_") || id.startsWith("wave_b_" + type + "_");
      });
      const last = matching[matching.length - 1];
      const planned = content.scenes.filter(scene => {
        const match = String(scene.id).match(WAVE_A_SCENE_ID);
        return match?.[1] === type && !state.spilteScener.includes(scene.id);
      });
      const firstDay = planned.length ? Math.min(...planned.map(scene => scene.livsdagFra || scene.dag)) : null;
      const entryHint = firstDay && planned.every(scene => (scene.livsdagFra || scene.dag) > (scene.livsdagFra ? state.livsdag || state.dag : state.dag))
        ? "Tidligst dag " + firstDay + " i denne fortellingen; tidligere valg avgjør veien videre"
        : planned.length ? "Avhenger av tidligere valg og hvilke tråder du følger"
          : "Ikke åpnet i ditt nåværende forløp";
      const detail = pending?.story_type_id === type.toUpperCase()
        ? "Klar til svar i Min dag og innboksen"
        : last ? "Siste valg: " + String(last.sceneTittel || last.sceneId)
          + " (" + (last.savedRole === state.rolle ? "gjeldende rolle" : "tidligere rolle: " + last.savedRole) + ")"
        : entryHint;
      return "<li><strong>" + escapeLiteral(title)
        + "</strong> – " + escapeLiteral(detail)
        + (last ? " <small>(" + matching.length + " lagrede valg)</small>" : "")
        + "</li>";
    }).join("");
    const contracts = [
      ["wa_c01_tur_avtalt", "wa_c01_tur_gjennomfort", "wa_c01_tur_avlyst", "Tur med Jonas"],
      ["wa_c03_avtalt", "wa_c03_test_gjennomfort", "wa_c03_avlyst", "Prøve med Lea"],
      ["wa_c07_vakt_avtalt", "wa_c07_vakt_gjennomfort", "wa_c07_vakt_avlyst", "Vakt hos Arvid"]
    ];
    const agreements = roles.flatMap(({ id, save }) => contracts
      .filter(([agreed, done, canceled]) => save?.tidligereValg?.[agreed] === true &&
        save.tidligereValg[done] !== true && save.tidligereValg[canceled] !== true)
      .map(([, , , title]) => "<li>" + escapeLiteral(title + " (" + id + ")")
        + " – avtalt, gjennomføring ikke dokumentert</li>"));
    const buttons = Object.entries(state.threadState || {}).filter(([id, progress]) =>
      WAVE_A_THREAD_ID.test(id) && content?.threads?.some(thread => thread.id === id) &&
      (["active", "escalated"].includes(progress.status) ||
        (progress.status === "dormant" && state.tidligereValg["wa_paused_" + id]))
    ).map(([id, progress]) => {
      const paused = progress.status === "dormant";
      const label = paused ? "Fortsett" : "Sett på pause";
      const command = paused ? "resume" : "pause";
      return "<li>" + escapeLiteral(formatThreadTitle(content.threads.find(thread => thread.id === id) || { id }))
        + " <button type='button' data-wave-a-thread='" + escapeLiteral(id)
        + "' data-wave-a-command='" + command + "'>" + label + "</button>"
        + (paused ? "" : " <button type='button' data-wave-a-thread='"
          + escapeLiteral(id) + "' data-wave-a-command='end'>Avslutt historien</button>")
        + "</li>";
    }).join("");
    const controls = agreements.length || buttons
      ? '<details class="civi-lifestory-disclosure" data-lifestory-disclosure="story-controls"><summary>Avtaler og styring av historier</summary>'
        + (agreements.length ? '<h4>Åpne avtaler</h4><ul>' + agreements.join("") + '</ul>' : "")
        + (buttons ? '<h4>Styr dine historier</h4><ul>' + buttons + '</ul>' : "")
        + '</details>'
      : "";
    return '<section class="civi-lifestory-story-overview" data-wave-a-overview>'
      + '<details class="civi-lifestory-disclosure" data-lifestory-disclosure="stories"><summary>Mine historier – åtte forløp</summary><ul>'
      + rows + '</ul></details>'
      + controls
      + '</section>';
  }

  // Pause, resume and terminate operate on the canonical thread state. A
  // paused scene is not recorded as played; a terminated one is not replayed.
  function changeWaveAThread(id, command) {
    if (shellStoryUnavailable()) return false;
    if (!WAVE_A_THREAD_ID.test(id) || !content?.threads?.some(t => t.id === id)) return false;
    const current = state?.threadState?.[id];
    if (!current || current.status === "completed") return false;
    const State = window.CivicationLifestoryState;
    const pauseFlag = "wa_paused_" + id;
    let next = null, pausedBefore = false;
    if (command === "pause" && ["active", "escalated"].includes(current.status)) {
      next = "dormant"; pausedBefore = current.status;
    } else if (command === "resume" && current.status === "dormant" &&
      ["active", "escalated"].includes(state.tidligereValg[pauseFlag])) {
      next = state.tidligereValg[pauseFlag];
    } else if (command === "end" && ["active", "escalated", "dormant"].includes(current.status)) {
      next = "completed";
    }
    if (!next) return false;
    State.applyEffects(state, {
      threads: { [id]: { status: next } },
      flagg: {
        [pauseFlag]: pausedBefore,
        ["wa_ended_" + id]: command === "end"
      }
    });
    // The runner, not this UI, advances past newly unavailable scenes.
    // Without this, ending the only visible thread strands Min dag on an
    // unanswerable, unfinished phase and blocks the canonical calendar.
    // Ending a thread may close an otherwise empty phase. Pausing must NOT
    // consume that day: resuming should restore the exact unanswered scene.
    if (command === "end") window.CivicationLifestoryRunner.advance(state, content);
    State.save(state);
    window.dispatchEvent(new Event("civi:lifestoryChanged"));
    render();
    return true;
  }

  /** Den fulle historien kan åpnes uten å fylle NÅ-flaten med metadata. */
  function renderSymposiumHtml(book) {
    if (!book) return "";
    const timeline = book.tidslinje.map((e) => "<li><strong>Dag " + escapeHtml(e.dag) + " · " + escapeHtml(viewPhaseName(e.fase)) + " · " + escapeHtml(e.sceneTittel) + "</strong>"
      + (e.sted ? "<br>" + escapeHtml(e.sted.navn) : "")
      + (e.person ? " · " + escapeHtml(e.person.navn) : "")
      + "<p>" + escapeHtml(e.valgTekst) + "</p>"
      + (e.konsekvensTekst ? "<p>" + escapeHtml(e.konsekvensTekst) + "</p>" : "") + "</li>").join("");
    const plans = book.avtaler.map((a) => "<li>Dag " + escapeHtml(a.dag) + " · " + escapeHtml(viewPhaseName(a.fase)) + ": " + escapeHtml(a.tittel) + (a.sted ? " · " + escapeHtml(a.sted.navn) : "") + "</li>").join("");
    return "<section><details data-lifestory-symposium data-lifestory-disclosure=\"full-history\"><summary>Hele livshistorien</summary>"
      + "<h4>" + escapeHtml(book.tittel) + "</h4>"
      + (book.kapitler?.length ? "<h4>Avsluttede kapitler</h4><ul>" + book.kapitler.map((k) => "<li><strong>" + escapeHtml(k.tittel) + "</strong> · dag " + escapeHtml(k.fraDag) + "–" + escapeHtml(k.tilDag) + "<p>" + escapeHtml(k.ending.navn) + "</p><p>" + escapeHtml(k.ending.tekst) + "</p></li>").join("") + "</ul>" : "")
      + (book.hovedtraad ? "<p>Tråden i forgrunnen: <strong>" + escapeHtml(book.hovedtraad.tittel) + "</strong></p>" : "")
      + (book.rollebro ? "<p>Videre rollekontekst: " + escapeHtml(book.rollebro.navn) + "</p>" : "")
      + (book.rollebroer?.length > 1 ? "<p>Mulige livsroller: " + book.rollebroer.map((b) => escapeHtml(b.navn)).join(" · ") + "</p>" : "")
      + (getRoleSuggestion() || content.fortsettelse ? '<button type="button" data-lifestory-life-profile>Åpne livsprofilen igjen</button>' : "")
      + "<h4>Personer</h4>"
      + (book.personer.some(p => p.persontype) ? '<p class="muted">Persontypene beskriver funksjoner i historien. Samlede History Go-personer kan representere dem. Relasjoner, dialog og handling er dramatisert.</p>' : "")
      + "<ul>" + book.personer.map((p) => {
        const cast = state.personRepresentanter?.[p.id];
        // Keep a stable, anonymous type label in the person overview.
        // Story dialogue may resolve to a collected person's name separately.
        const typeLabel = ({
          medmusiker: "Medmusikeren",
          miljokontakt: "Miljøkontakten",
          prosjektbygger: "Prosjektbyggeren"
        })[p.persontype?.id] || p.navn;
        return "<li><strong>" + escapeLiteral(typeLabel) + "</strong>"
          + (p.persontype ? " <small>· Type: " + escapeLiteral(typeLabel) + "</small>" : "")
          + (p.persontype && cast?.personId ? " <span class=\"muted\">· " + escapeLiteral(cast.navn) + "</span>" : "")
          + ": " + escapeHtml(p.beskrivelse)
          + (cast?.personId && cast.beskrivelse ? "<p>Fra History Go: " + escapeLiteral(cast.beskrivelse) + "</p>" : "")
          + (p.persontype && !cast ? '<p class="muted">Denne typen kan representeres av en relevant person du har samlet i History Go.</p>' : "")
          + "</li>";
      }).join("") + "</ul>"
      + "<h4>Møter og avtaler</h4><ul>" + (book.moter.map((m) => "<li>Dag " + escapeHtml(m.dag) + " · " + escapeHtml(m.navn) + " · " + escapeHtml(m.sted.navn) + ": " + escapeHtml(({ avtalt: "Avtalt", gjennomfort: "Gjennomført", avslaatt: "Avslått", avbrutt: "Avbrutt" })[m.status]) + "</li>").join("") || "<li>Ingen møter avtalt ennå.</li>") + "</ul>"
      + (book.steder?.length ? "<h4>Steder</h4><ul>" + book.steder.map((p) => "<li>" + escapeHtml(p.navn) + "</li>").join("") + "</ul>" : "")
      + "<h4>Åpne scener</h4><ul>" + (plans || "<li>Ingen flere planlagte scener.</li>") + "</ul>"
      + "<h4>Tidslinje</h4><ol>" + (timeline || "<li>Ingen valg tatt ennå.</li>") + "</ol>"
      + (book.rolleBytter?.length ? "<h4>Rollebytter</h4><ul>" + book.rolleBytter.map((r) => "<li>Livsdag " + escapeHtml(r.livsdag) + ": " + escapeHtml(r.fra) + " → " + escapeHtml(r.til) + "</li>").join("") + "</ul>" : "")
      + (book.tidligereRoller?.length ? "<h4>Tidligere roller – faktiske valg</h4>" + book.tidligereRoller.map((role) => "<h5>" + escapeHtml(role.rolle) + "</h5><ol>" + role.tidslinje.map((entry) => "<li><strong>Dag " + escapeHtml(entry.dag) + " · " + escapeHtml(entry.sceneTittel) + "</strong><p>" + escapeHtml(entry.valgTekst) + "</p>" + (entry.konsekvensTekst ? "<p>" + escapeHtml(entry.konsekvensTekst) + "</p>" : "") + "</li>").join("") + "</ol>").join("") : "")
      + "</details></section>";
  }

  /**
   * v2-headeren: rolle, dag, fase og noen få statusverdier.
   * @param {any} view
   */
  function renderHeaderStatus(view) {
    const header = document.getElementById("civiLifestoryHeaderStatus");
    if (!header) return;

    if (window.CivicationDashboardUI?.updateHeaderStatus) {
      window.CivicationDashboardUI.updateHeaderStatus({
        state, view, lifeRole: content?.role?.navn || ""
      });
      return;
    }

    const chips = [
      // The isolated Life Story fallback stays compact; the real shell adds
      // its circular score control once CivicationDashboardUI has loaded.
      ["role is-empty", "Ingen aktiv rolle"],
      ["day", "Dag " + state.dag],
      ["phase", visiblePhaseLabel(view)]
    ];
    header.textContent = "";
    chips.map(function (chip) {
      const el = document.createElement("span");
      el.className = "civi-header-chip civi-header-chip--" + chip[0].replace(/\s+/g, " civi-header-chip--");
      el.textContent = chip[1];
      el.title = chip[1];
      return el;
    }).forEach(function (chip) { header.appendChild(chip); });
  }

  function renderDayEventHtml() {
    let action = null;
    let primary = null;
    try {
      action = window.CivicationNextActionSelector?.getCurrent?.() || null;
      const active = window.CivicationState?.getActivePosition?.();
      const scope = window.CivicationCareerRoleResolver?.resolveCareerRoleScope?.(active);
      const runtime = window.CivicationDailyMailBuilder?.inspect?.()?.runtime;
      if (action?.source === "day_phase" && runtime?.role_scope && runtime.role_scope !== scope) return "";
      const event = window.CivicationMailEngine?.getMail?.(action?.id)?.event;
      const eventScope = event?.role_scope || event?.role_model_meta?.role_scope;
      const jobEvent = window.CivicationEventChannels?.getMessageChannel?.(event) === "job"
        || event?.mail_class === "daily_workday" || event?.workday_related === true;
      if (jobEvent && eventScope && eventScope !== scope) return "";
      primary = window.CivicationLifePositions?.getLifeContext?.()?.primary_life_position;
    } catch { /* the normal recovery button remains available */ return ""; }
    if (!action || !window.CivicationNextActionUI?.open) return "";
    const situation = (Array.isArray(action.situation) && action.situation.length
      ? action.situation : [action.body || action.summary || ""])
      .map(line => String(line || "").trim()).filter(Boolean).slice(0, 6);
    const label = action.canStartNewDay ? "Se dagslutt" : "Åpne i innboksen";
    return '<div data-lifestory-day-event="' + escapeLiteral(action.id) + '">'
      + '<div class="civi-lifestory-kicker"><span>' + escapeLiteral(shellStory.title) + '</span>'
      + (action.phaseLabel ? '<span>' + escapeLiteral(action.phaseLabel) + '</span>' : "") + '</div>'
      + (primary?.label ? '<p class="muted">Livsrolle: ' + escapeLiteral(primary.label) + '</p>' : "")
      + '<h3>' + escapeLiteral(action.subject || "Dagens hendelse") + '</h3>'
      + situation.map(line => '<p>' + escapeLiteral(line) + '</p>').join("")
      + '<button class="civi-btn primary" type="button" data-lifestory-next-action>' + label + '</button></div>';
  }

  function renderShellStoryHtml() {
    const status = shellStory.status;
    const dayEvent = status === "unavailable" ? renderDayEventHtml() : "";
    const message = status === "unavailable"
      ? "Denne jobben har foreløpig ingen egen fortelling i Min dag. Du kan fortsette med dagens jobb, meldinger og hendelser. Tidligere fortellinger og valg er lagret."
      : status === "error"
        ? "Fortellingen kunne ikke lastes. Valgene dine er lagret. Prøv igjen, eller fortsett med dagens andre handlinger."
        : "Finner fortellingen som hører til jobben din …";
    return '<section class="civi-lifestory-scene" data-lifestory-role-status="' + escapeLiteral(status) + '" aria-live="polite">'
      + (dayEvent ? dayEvent + '<details><summary>Om fortellingen for denne jobben</summary><p>' + message + '</p></details>'
        : '<h3>' + escapeLiteral(shellStory.title) + '</h3><p>' + message + '</p>'
          + (window.CivicationNextActionUI?.open ? '<button class="civi-btn primary" type="button" data-lifestory-next-action>Åpne innboksen</button>' : ""))
      + (status === "error" ? '<button class="civi-btn" type="button" data-lifestory-retry>Prøv igjen</button>' : "")
      + '</section>';
  }

  function renderEmptyPhaseHtml() {
    const paused = hasPausedScene();
    return '<section class="civi-lifestory-scene" data-lifestory-empty-phase>'
      + '<h3>' + (paused ? "Historien venter på deg" : "Ingen ny hendelse akkurat nå") + '</h3>'
      + '<p>' + (paused ? 'Denne delen av historien er satt på pause. Velg «Fortsett» under «Styr dine historier» for å ta opp tråden.'
        : "Du kan gå videre til neste hendelse eller dagens oppsummering.") + '</p>'
      + (paused ? "" : '<button class="civi-btn primary" type="button" data-lifestory-advance>Fortsett dagen</button>')
      + '</section>';
  }

  /** @param {HTMLElement} panel @param {string} role */
  function rememberChoiceFocus(panel, role) {
    const active = document.activeElement;
    if (!active || !panel.contains(active) || !active.matches("[data-lifestory-choice]")
        || choiceRoles.get(active) !== role || document.body.classList.contains("civi-mapmode")) return null;
    return { role, sceneId: active.getAttribute("data-lifestory-scene"),
      choiceId: active.getAttribute("data-lifestory-choice") };
  }

  /**
   * @param {HTMLElement} panel
   * @param {string} role
   * @param {{role: string, sceneId: string|null, choiceId: string|null}|null} previous
   */
  function restoreChoiceFocus(panel, role, previous) {
    const buttons = /** @type {HTMLButtonElement[]} */ (Array.from(panel.querySelectorAll("[data-lifestory-choice]")));
    if (!previous || previous.role !== role || document.body.classList.contains("civi-mapmode")) return;
    // A dialog or another surface may deliberately acquire focus during render.
    // Only repair the focus that fell to body when the old button disappeared.
    if (document.activeElement && document.activeElement !== document.body) return;
    // A profile refresh can replace the unchanged scene. Restore only that
    // exact choice in the same role; real scene/role transitions own focus.
    const same = buttons.find(button => !button.disabled
      && button.getAttribute("data-lifestory-scene") === previous.sceneId
      && button.getAttribute("data-lifestory-choice") === previous.choiceId);
    same?.focus({ preventScroll: true });
  }

  function renderSharedPriceCase(row) {
    const bridge = window.CivicationSharedPriceCase;
    const choices = bridge.currentChoiceSet(row);
    const buttons = choices.map(choice => {
      const available = bridge.choiceAvailable(row.event, choice.id);
      return '<button class="civi-lifestory-choice" type="button" data-shared-price-choice="'
        + escapeHtml(choice.id) + '" data-lifestory-choice="' + escapeHtml(choice.id)
        + '" data-lifestory-letter="' + escapeHtml(choice.id) + '"'
        + (available ? "" : " disabled") + '><span>'
        + escapeHtml(choice.id + ". " + choice.label) + '</span>'
        + (available ? "" : ' <small class="civi-lifestory-skill-hint">Krever 2 i praktisk mestring</small>') + '</button>';
    }).join("");
    return '<article class="civi-lifestory-scene" data-shared-price-case>'
      + '<h3>' + escapeHtml(row?.event?.subject || "Prisfeilen i køen") + '</h3>'
      + (buttons
        ? (row.event.situation || []).map(line => '<p>' + escapeHtml(line) + '</p>').join("")
          + '<div class="civi-lifestory-choices" aria-label="Valg">' + buttons + '</div>'
        : '<p>Valget blir tilgjengelig når denne saken er åpnet i arbeidsdagen.</p>'
          + (window.CivicationNextActionUI?.open
            ? '<button class="civi-btn primary" type="button" data-lifestory-next-action>Åpne dagens oppgaver</button>' : ""))
      + '</article>';
  }

  function sharedPriceLoading(scene) {
    const bridge = window.CivicationSharedPriceCase;
    if (!bridge || scene?.id !== bridge.sceneId || state?.rolle !== "ekspeditor" || state.dag !== 1
        || !window.CivicationState?.getActivePosition?.()) return false;
    // Fast Life Story rendering must not offer a second decision before the
    // slow day layer reveals whether this saved day is using the pilot.
    return !window.CivicationDailyMailBuilder?.inspect?.()?.runtime && !sharedPriceDayReady;
  }

  function renderLayoffNotice() {
    const app = window.CivicationState;
    const jobLossDay = Number(app?.getState?.()?.last_layoff_day_index);
    const today = Number(window.CivicationCalendar?.getClock?.()?.dayIndex);
    if (!Number.isSafeInteger(today) || today < 1 || jobLossDay !== today
        || app?.getActivePosition?.()) return "";
    // An explanation, not a new task: the player's first jobless choice stays available.
    return '<section class="civi-lifestory-job-transition" data-lifestory-layoff-notice aria-labelledby="civiLayoffHeading">'
      + '<div class="civi-lifestory-kicker"><span>Fra arbeidsplassen</span></div>'
      + '<h3 id="civiLayoffHeading">Stillingen din er lagt ned</h3>'
      + '<p>Arbeidsplassen kutter bemanningen, og stillingen din er borte. Du har ingen vakt i dag. '
      + 'Det du tjente før nedbemanningen, inngår fortsatt i oppgjøret.</p></section>';
  }

  let sharedPriceDayReady = false;

  function render() {
    const panel = getPanel();
    if (!panel || !content || !state) return;
    const focusedChoice = choiceActionDepth === 0 ? rememberChoiceFocus(panel, String(state.rolle)) : null;

    if (shellStoryUnavailable()) {
      if (!audioOwner || audioOwner === panel) {
        handsFreeEnabled = false;
        audioEnabled = false;
        audioKey = "";
        stopStoryAudio();
        stopVoiceInput();
      }
      panel.removeAttribute?.("data-lifestory-listening");
      panel.innerHTML = renderLayoffNotice() + renderShellStoryHtml();
      window.CivicationWaveAInboxBridge?.sync?.();
      return;
    }

    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    let view = Runner.getView(state, content);
    const priceBridge = window.CivicationSharedPriceCase;
    let sharedPrice = priceBridge?.findCase(state, view.scene);
    const priceReceipt = priceBridge?.receipt(sharedPrice);
    if (priceReceipt) {
      const persisted = window.CivicationLifestoryState.load();
      if (!persisted?.rolle || persisted.rolle === state.rolle) {
        syncSharedPrivateState(persisted);
        if (priceBridge.recordReceipt(state, view.scene, priceReceipt)) {
          sisteKonsekvens = { tekst: priceReceipt.feedback, valgTekst: priceReceipt.label,
            sceneId: view.scene.id, choiceId: priceReceipt.choiceId, deltas: [], dramatisert: false };
          // The remaining price actions already live in the canonical mail
          // chain. Do not unlock a second report or verification path here.
          Runner.advance(state, content);
          window.CivicationLifestoryState.save(state);
          view = Runner.getView(state, content);
          sharedPrice = null;
        }
      }
    }
    const followUp = priceBridge?.currentFollowUp(state);
    const priceFollowUpHtml = followUp ? '<section data-shared-price-followup>'
      + '<small>Prisavviket i butikken</small><p>' + escapeHtml(followUp.subject) + '</p>'
      + '<button class="civi-btn" type="button" data-lifestory-next-action>Åpne oppfølgingen</button></section>' : "";
    const continuationRole = content.role.symposium?.rollebroer?.find((b) => b.role_scope === content.fortsettelse?.role_scope)?.navn || "kapittelets rolle";
    // Keep expanded archival sections expanded across ordinary profile/UI updates.
    // This is view-only state, never part of the canonical story save.
    const expanded = new Set(Array.from(panel.querySelectorAll?.("details[data-lifestory-disclosure][open]") || [])
      .map((detail) => detail.getAttribute("data-lifestory-disclosure")));

    renderHeaderStatus(view);
    const paused = Runner.isContinuationPaused?.(state, content);
    const storyWait = storyWaitPhase(view.scene);
    const jobless = isJoblessStoryDay();
    const retail = hasRetailCalendarRhythm();
    const occupation = window.CivicationSpatialDayBridge?.activeCultureWindow?.();
    const cultureHold = occupation && (!view.scene || storyWait || storyDeferredByCulture(view.scene, occupation))
      ? '<section class="civi-lifestory-scene" data-lifestory-culture-hold><h3>Du er på '
        + escapeHtml(occupation.title)
        + '</h3><p>Fortsett arrangementet i Min dag. Dagens løse tråder venter på deg etterpå.</p></section>' : "";
    // A completed private story can precede the end of the mapped workday.
    // Keep the normal phase control reachable, including the appointment warning.
    const needsClose = view.dagFerdig && (jobless || retail || !!calendarWaitKind())
      && window.CivicationCalendar?.getPhase?.() !== "day_end";
    const summaryHtml = view.dagFerdig && !paused && !needsClose ? renderSummaryHtml(view) : "";
    const personalBanner = shellStory?.status === "private-only"
      ? '<section class="civi-lifestory-personal-mode" data-lifestory-personal-only>'
        + '<h3>Privatlivet ditt fortsetter</h3>'
        + '<p>' + escapeHtml(shellStory.title)
        + ' har ennå ingen egen jobbfortelling her. Dine private historier og relasjoner fortsetter; '
        + 'arbeidsoppgaver og meldinger finner du i innboksen.</p></section>'
      : "";
    panel.innerHTML = audioControlsHtml(true, panel.getAttribute?.("data-lifestory-listening") === "true") + renderLayoffNotice()
      + personalBanner + renderKonsekvensHtml() + priceFollowUpHtml
      + (paused
        ? '<section data-lifestory-paused><h3>Historien er satt på pause</h3><p>Velg ' + escapeHtml(continuationRole) + ' som hovedrolle i livsprofilen for å fortsette der du slapp.</p><button type="button" data-lifestory-life-profile>Åpne livsprofilen</button></section>'
        : (cultureHold || (view.dagFerdig ? (needsClose ? renderCalendarWait("day_end") : summaryHtml)
          : (view.scene ? (waitsForCleaningShift(view.scene) ? renderCleaningShiftWait() : storyWait ? (jobless || mappedStoryRhythmKind(view.scene) || (retail && storyWait !== "forenoon")
            ? renderCalendarWait(storyWait, view.scene) : renderRetailWait(storyWait))
          : sharedPrice || sharedPriceLoading(view.scene)
            ? renderSharedPriceCase(sharedPrice) : renderSceneHtml(view.scene)) : renderEmptyPhaseHtml()))))
      + renderPreviousChoiceHtml(view)
      + renderStatusHtml(view)
      + renderPanelsHtml(view);
    const summary = panel.querySelector(".civi-lifestory-summary");
    if (summary) summaryMarkup.set(summary, summaryHtml);
    panel.querySelectorAll?.("details[data-lifestory-disclosure]").forEach((detail) => {
      if (expanded.has(detail.getAttribute("data-lifestory-disclosure"))) /** @type {HTMLDetailsElement} */ (detail).open = true;
    });
    panel.querySelectorAll("[data-lifestory-choice]").forEach(button => choiceRoles.set(button, String(state.rolle)));
    // When an asynchronous role adoption finishes, retire the prior role\x27s
    // unanswerable inbox projection and expose this role\x27s current scene.
    window.CivicationWaveAInboxBridge?.sync?.();
    restoreChoiceFocus(panel, String(state.rolle), focusedChoice);
    if (!audioOwner || audioOwner === panel) syncAudioActions(panel);
  }

  // A choice replaces its own button with a consequence/new scene. On phones,
  // keep the outcome in view; for keyboard/screen-reader activation also give
  // focus a meaningful landing point instead of letting it fall to <body>.
  // Navigation choices intentionally skip this: their destination owns focus.
  function revealChoiceOutcome(panel, keyboardActivated) {
    const outcome = panel.querySelector(".civi-lifestory-konsekvens")
      || panel.querySelector(".civi-lifestory-scene")
      || panel.querySelector(".civi-lifestory-summary");
    if (!outcome) return false;
    if (keyboardActivated) {
      const focusTarget = outcome.querySelector(".civi-lifestory-section-label, h3") || outcome;
      focusTarget.setAttribute("tabindex", "-1");
      focusTarget.focus({ preventScroll: true });
    }
    if (typeof outcome.scrollIntoView === "function") {
      outcome.scrollIntoView({ block: "start", behavior: "auto" });
    }
    return true;
  }

  function revealNextDay(panel, keyboardActivated) {
    // New scene, next-day summary or a deliberately paused day: each is
    // preferable to the now-removed previous day's start button.
    const destination = panel?.querySelector(".civi-lifestory-scene")
      || panel?.querySelector(".civi-lifestory-summary");
    if (!destination) return false;
    if (keyboardActivated) {
      const heading = destination.querySelector("h3") || destination;
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
    destination.scrollIntoView?.({ block: "start", behavior: "auto" });
    return true;
  }

  function revealBlockedDay(panel, keyboardActivated) {
    // A refused day transition keeps the current summary and scroll position.
    // The old next-day button is replaced by render(), so keyboard activation
    // must have an accessible landing point. role=alert announces the reason
    // for touch users without moving focus or altering the calendar.
    const warning = panel?.querySelector("[data-lifestory-day-blocker]");
    if (!warning) return false;
    if (keyboardActivated) warning.focus({ preventScroll: true });
    return true;
  }

  function bindDelegation(panel) {
    if (/** @type {any} */ (panel)._lifestoryBound) return;
    /** @type {any} */ (panel)._lifestoryBound = true;
    panel.addEventListener("click", (event) => {
      const target = /** @type {HTMLElement} */ (event.target);
      if (target.closest("[data-lifestory-listening-focus]")) {
        toggleListeningFocus(/** @type {HTMLElement} */ (panel));
        return;
      }
      if (typeof handleAudioPreferences === "function" && handleAudioPreferences(/** @type {HTMLElement} */ (panel), target)) return;
      if (target.closest("[data-lifestory-voice]")) {
        if (audioOwner && audioOwner !== panel) { stopVoiceInput(); stopStoryAudio(); audioKey = ""; }
        audioOwner = /** @type {HTMLElement} */ (panel);
        startVoiceInput(/** @type {HTMLElement} */ (panel));
        return;
      }
      if (target.closest("[data-lifestory-handsfree]")) {
        if (!audioSupported() || !voiceConstructor()) return;
        if (audioOwner && audioOwner !== panel) { stopVoiceInput(); stopStoryAudio(); audioKey = ""; }
        audioOwner = /** @type {HTMLElement} */ (panel);
        handsFreeEnabled = !handsFreeEnabled;
        stopVoiceInput();
        if (handsFreeEnabled) {
          audioEnabled = true;
          readStoryAudio(/** @type {HTMLElement} */ (panel), true);
        }
        return;
      }
      if (target.closest("[data-lifestory-audio-toggle]")) {
        if (audioOwner && audioOwner !== panel) { stopVoiceInput(); stopStoryAudio(); audioKey = ""; }
        audioOwner = /** @type {HTMLElement} */ (panel);
        handsFreeEnabled = false;
        stopVoiceInput();
        audioEnabled = !audioEnabled && audioSupported();
        audioKey = "";
        if (audioEnabled) readStoryAudio(/** @type {HTMLElement} */ (panel), true);
        else { stopStoryAudio(); updateAudioControls(/** @type {HTMLElement} */ (panel)); }
        return;
      }
      if (target.closest("[data-lifestory-audio-repeat]")) {
        if (audioOwner && audioOwner !== panel) { stopVoiceInput(); stopStoryAudio(); audioKey = ""; }
        audioOwner = /** @type {HTMLElement} */ (panel);
        stopVoiceInput();
        readStoryAudio(/** @type {HTMLElement} */ (panel), true);
        return;
      }
      const departure = target.closest("[data-retail-departure]");
      if (departure && !departure.disabled) {
        event.preventDefault();
        const action = window.CivicationNextActionSelector?.getCurrent?.();
        if (action?.slot !== "go_to_work" || action.isAnswerable !== true || retailCheckpoint("commute")) return;
        /** @type {HTMLButtonElement} */ (departure).disabled = true;
        window.CivicationNextActionUI?.answerCurrent?.(action.id, "go_to_work")?.then(result => {
          if (state?.dag === 2) render();
          else refreshSharedPriceCase();
          if (result?.ok && !document.body.classList.contains("civi-mapmode")
              && !document.querySelector("#civiSectionPopup.is-open")) revealChoiceOutcome(panel, event.detail === 0);
        });
        return;
      }

      const sharedChoice = target.closest("[data-shared-price-choice]");
      if (sharedChoice) {
        const bridge = window.CivicationSharedPriceCase;
        const scene = window.CivicationLifestoryRunner?.getView?.(state, content)?.scene;
        const row = bridge?.findCase(state, scene);
        const choiceId = sharedChoice.getAttribute("data-shared-price-choice");
        const canAnswer = bridge?.currentChoiceSet(row).some(choice => choice.id === choiceId)
          && bridge.choiceAvailable(row.event, choiceId);
        if (canAnswer) {
          const attempt = window.CivicationNextActionUI?.answerCurrent?.(row.event.id, choiceId);
          if (attempt?.finally) attempt.finally(refreshSharedPriceCase);
        }
        return;
      }
      const choiceBtn = target.closest("[data-lifestory-choice]");
      if (choiceBtn) {
        const sceneId = choiceBtn.getAttribute("data-lifestory-scene") || "";
        const choiceId = choiceBtn.getAttribute("data-lifestory-choice") || "";
        const scene = content?.scenes?.find((item) => item.id === sceneId);
        const choice = scene?.valg?.find((item) => item.id === choiceId);
        const staysInMinDag = !choice?.handling;
        if (typeof stopVoiceInput === "function" && voiceSession) stopVoiceInput();
        if (!staysInMinDag && typeof audioEnabled !== "undefined" && audioEnabled) {
          handsFreeEnabled = false;
          audioEnabled = false;
          audioKey = "";
          stopStoryAudio();
          updateVoiceControls(/** @type {HTMLElement} */ (panel));
          updateAudioControls(/** @type {HTMLElement} */ (panel));
        }
        const accepted = onChoose(sceneId, choiceId);
        if (accepted && staysInMinDag && !document.body.classList.contains("civi-mapmode")) {
          revealChoiceOutcome(panel, event.detail === 0);
        }
        return;
      }
      const threadBtn = target.closest("[data-wave-a-thread][data-wave-a-command]");
      if (threadBtn) {
        changeWaveAThread(threadBtn.getAttribute("data-wave-a-thread") || "",
          threadBtn.getAttribute("data-wave-a-command") || "");
        return;
      }
      const phaseAdvance = target.closest("[data-jobless-advance], [data-retail-advance], [data-museum-private-advance], [data-cleaning-calendar-advance]");
      if (phaseAdvance && !phaseAdvance.disabled) {
        event.preventDefault();
        advanceCalendarTo(phaseAdvance.getAttribute("data-jobless-advance") || phaseAdvance.getAttribute("data-retail-advance")
          || phaseAdvance.getAttribute("data-museum-private-advance") || phaseAdvance.getAttribute("data-cleaning-calendar-advance"), panel, event.detail === 0,
          phaseAdvance.getAttribute("data-calendar-stop"), phaseAdvance.getAttribute("data-calendar-skip"),
          phaseAdvance.getAttribute("data-calendar-destination"));
        return;
      }
      const nextActionButton = target.closest("[data-lifestory-next-action]");
      if (nextActionButton) {
        const promised = nextActionButton.getAttribute("data-cleaning-current-action");
        if (promised && window.CivicationNextActionSelector?.getCurrent?.()?.id !== promised) {
          render();
          return;
        }
        if (typeof stopVoiceInput === "function") {
          stopVoiceInput(); stopStoryAudio(); audioKey = ""; audioOwner = null;
          updateAudioControls(/** @type {HTMLElement} */ (panel));
        }
        window.CivicationNextActionUI?.open?.();
        return;
      }
      if (target.closest("[data-lifestory-retry]")) {
        if (window.CivicationState?.getActivePosition?.() && !window.CivicationCareerRoleResolver?.resolveCareerRoleScope) {
          window.location.reload();
          return;
        }
        window.CivicationJsonStore?.invalidate?.();
        if (content && state) maybeAdoptShellRole();
        else start();
        return;
      }
      if (target.closest("[data-lifestory-advance]")) {
        if (typeof stopVoiceInput === "function" && voiceSession) stopVoiceInput();
        if (!shellStoryUnavailable()) {
          syncSharedPrivateState(window.CivicationLifestoryState?.load?.());
          prepareStoryDay();
          window.CivicationLifestoryState.save(state);
          window.dispatchEvent(new Event("civi:lifestoryChanged"));
          render();
        }
        return;
      }
      if (target.closest("[data-lifestory-study]")) {
        if (typeof stopVoiceInput === "function") {
          handsFreeEnabled = false; audioEnabled = false; audioKey = "";
          stopVoiceInput(); stopStoryAudio(); updateAudioControls(/** @type {HTMLElement} */ (panel));
        }
        const suggestion = getRoleSuggestion();
        // A chosen profile without an explicit point threshold and the
        // open exploratory route both carry a valid guidance card. Completion
        // is never faked: the History Go toast only marks numeric goals done.
        window.CivicationHistoryGoDeepLink?.startLifePositionGuidance?.(suggestion);
        window.CivicationLifestoryActions?.perform?.({ type: "gaa_til_byen" });
        return;
      }
      if (target.closest("[data-lifestory-next-day]")) {
        if (typeof stopVoiceInput === "function" && voiceSession) stopVoiceInput();
        onNextDay(event.detail === 0); return;
      }
      const continueBtn = target.closest("[data-lifestory-continue]");
      if (continueBtn) {
        if (typeof stopVoiceInput === "function" && voiceSession) stopVoiceInput();
        onContinue(continueBtn.getAttribute("data-lifestory-continue") || ""); return;
      }
      if (target.closest("[data-lifestory-life-profile]")) {
        if (typeof stopVoiceInput === "function") {
          handsFreeEnabled = false; audioEnabled = false; audioKey = "";
          stopVoiceInput(); stopStoryAudio(); updateAudioControls(/** @type {HTMLElement} */ (panel));
        }
        /** @type {any} */ (window).CivicationLifestoryActions?.perform?.({ type: "aapne_livsposisjoner" });
        return;
      }
     });
  }

  async function start() {
    const panel = getPanel();
    if (!panel) return; // siden har ikke Min dag-seksjonen
    try {
      bindDelegation(panel);
      bindFooterRestart();
      await ensureLoaded();
      await maybeAdoptShellRole();
      ensureCalendarCheckpoint();
      syncToShellCalendar();
      render();
      // Første scene er oppe — vekk lyttere (kartmarkør, dashboard) som
      // trenger scenens sted/fase uten å måtte polle.
      window.dispatchEvent(new Event("civi:lifestoryChanged"));
    } catch (error) {
      // Innholdsfeil skal synes (fail fast), men aldri stoppe resten av appen.
      console.error("[CivicationLifestoryUI] kunne ikke starte", error);
      loading = null;
      panel.innerHTML = '<p role="alert">Min dag kunne ikke lastes. Valgene dine er lagret.</p><button type="button" data-lifestory-retry>Prøv igjen</button>';
    }
  }

  /**
   * Read-only view-model for NÅ-scenen — brukes av kartmarkøren
   * (CivicationLifestoryPlaceMarker) til å vise hvor dagen foregår.
   * null før innholdet er lastet.
   * @returns {{ sceneId: string|null, tittel: string|null, fase: string,
   *   dagFerdig: boolean, threadId: string|null, threadType: string|null,
   *   rolleNavn: string|null,
   *   sted: { id: string, navn: string, type?: string }|null }|null}
   */
  function getCurrentSceneInfo() {
    if (!content || !state || shellStoryUnavailable()) return null;
    const Runner = /** @type {any} */ (window).CivicationLifestoryRunner;
    const view = Runner.getView(state, content);
    const scene = storyWaitPhase(view.scene) || storyDeferredByCulture(view.scene) ? null : view.scene || null;
    const thread = scene ? (content.threads || []).find((t) => t.id === scene.threadId) : null;
    return {
      sceneId: scene ? scene.id : null,
      tittel: scene ? window.CivicationLifestoryState.presentText(state, content, scene.tittel) : null,
      fase: state.fase,
      dagFerdig: !!view.dagFerdig,
      threadId: thread ? thread.id : null,
      threadType: thread ? thread.type : null,
      rolleNavn: content.role && content.role.navn ? String(content.role.navn) : null,
      sted: scene ? (content.role.symposium?.steder || []).find((p) => p.id === scene.stedId) || null : null
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { start(); });
  } else {
    start();
  }


  // One canonical Life Story scene; inbox receives a read/action projection.
  function getPendingWaveAEvent() {
    if (shellStoryUnavailable()) return null;
    if (!state || !content || state.dagFerdig) return null;
    const currentSaveRole = window.CivicationLifestoryState?.load?.()?.rolle;
    if (currentSaveRole && currentSaveRole !== state.rolle) return null;
    const Runner = window.CivicationLifestoryRunner;
    const State = window.CivicationLifestoryState;
    const scene = Runner.selectNextScene(state, content);
    if (!scene || !WAVE_A_SCENE_ID.test(scene.id) || storyDeferredByCulture(scene)) return null;
    const storyId = scene.id.match(WAVE_A_SCENE_ID)[1];
    const isJob = storyId === "c06" || storyId === "c17";
    const phases = {
      morgen: "morning", formiddag: "forenoon", arbeidsdag: "workday",
      lunsj: "lunch", ettermiddag: "afternoon",
      middag: "dinner", kveld: "evening", natt: "day_end"
    };
    // The shell owns its phase clock. Never deliver an afternoon scene as
    // an actionable morning mail just because Min dag has reached it first.
    const shellPhase = window.CivicationCalendar?.getPhase?.();
    const order = ["morning", "forenoon", "workday", "lunch",
      "afternoon", "dinner", "evening", "day_end"];
    if (shellPhase && order.includes(shellPhase) &&
        order.indexOf(shellPhase) < order.indexOf(phases[scene.fase] || "afternoon")) return null;
    const text = State.presentText(state, content, scene.tekst || "");
    return {
      id: "wa_lifestory__" + state.rolle + "__" + scene.id,
      source_type: "lifestory_wave_a",
      lifestory_role: state.rolle,
      lifestory_scene_id: scene.id,
      lifestory_thread_id: scene.threadId,
      story_type_id: storyId.toUpperCase(),
      thread_key: "lifestory.wave_a." + state.rolle + "." + scene.id,
      from: State.presentText(state, content, scene.avsender || "Min dag"),
      source: "Min dag",
      subject: State.presentText(state, content, scene.tittel),
      situation: Array.isArray(text) ? text : [String(text)],
      mail_type: "story",
      mail_class: isJob ? "daily_workday" : "daily_private",
      channel: isJob ? "job" : "private",
      messageChannel: isJob ? "job" : "private",
      workday_related: isJob,
      phase_tag: phases[scene.fase] || "afternoon",
      lifestory_day: state.dag,
      choices: (scene.valg || []).map(choice => ({
        id: choice.id,
        label: State.presentText(state, content, choice.tekst),
        feedback: State.presentText(state, content, choice.konsekvensTekst || ""),
        effect: 0
      }))
    };
  }

  function answerWaveAChoice(eventId, choiceId) {
    const pending = getPendingWaveAEvent();
    if (!pending || pending.id !== eventId) return { ok: false, reason: "story_scene_not_current" };
    const choice = pending.choices.find(row => row.id === choiceId);
    if (!choice) return { ok: false, reason: "bad_choice" };
    return onChoose(pending.lifestory_scene_id, choiceId)
      ? { ok: true, feedback: choice.feedback }
      : { ok: false, reason: "runner_rejected_choice" };
  }

  /** Forslaget er et lagret ønske, ikke en aktivert identitet. */
  function getRoleSuggestion() {
    if (shellStoryUnavailable()) return null;
    if (!content?.role?.symposium?.rollevalgFlagg || !state) return null;
    const selected = state.tidligereValg[content.role.symposium.rollevalgFlagg];
    return (content.role.symposium.rollebroer || []).find((b) => b.role_scope === selected) || null;
  }

  // DayProgression leser denne for å hindre at maildagen ruller forbi
  // fortellingens uferdige valg. Ingen kalender-/jobbstate skrives her.
  function getDaySyncState() {
    // With Min dag mounted, loading its state must not be mistaken for an
    // absent story. Otherwise day_end can roll past unanswered scenes on slow
    // starts/reloads. Only an explicitly unsupported job has no story gate.
    if (!getPanel() || shellStory?.status === "unavailable") return null;
    if (shellStoryUnavailable() || !state || !content) {
      return { dagFerdig: false, rolle: state?.rolle || null, kalenderDag: state?.kalenderDag || null };
    }
    return { dagFerdig: !!state.dagFerdig, rolle: state.rolle, kalenderDag: state.kalenderDag || null };
  }

  window.CivicationLifestoryUI = {
    render, refresh: render, getCurrentSceneInfo, getRoleSuggestion, getDaySyncState,
    getPendingWaveAEvent, answerWaveAChoice, retailCheckpoint, workStoryCheckpoint, calendarStoryCheckpoint, reservesJoblessStoryMail, isJoblessRhythmPilot, usesJoblessPrivateFallback, hasRetailCalendarRhythm
  };
})();



