// js/Civication/systems/day/dayProgressionController.js
// CivicationDayProgression — eier fasefremdriften gjennom maildagen: finner gjeldende/neste
// fase, avgjør om fasen kan avanseres og avanserer når dagen er klar.
// Dispatcher civi:dayPhaseChanged / civi:inboxChanged / updateProfile.
(function () {
  "use strict";

  /**
   * @typedef {Record<string, unknown>} DayProgRecord
   * @typedef {DayProgRecord & {
   *  id?: string,
   *  status?: string,
   *  subject?: string,
   *  phase?: string,
   *  resolved?: boolean,
   *  answered_at?: string,
   *  answeredAt?: string,
   *  event?: DayProgMailEvent
   * }} DayProgRuntimeItem
   * @typedef {DayProgRecord & {
   *  id?: string,
   *  subject?: string,
   *  phase?: string,
   *  phase_tag?: string,
   *  daily_mail_meta?: DayProgRecord
   * }} DayProgMailEvent
   * @typedef {DayProgRecord & {
   *  phase: string,
   *  phaseLabel: string,
   *  dayIndex: number,
   *  openItemsInPhase: number,
   *  openItemSubjects: string[],
   *  nextPhase: string|null,
   *  canAdvance: boolean,
   *  reason: string
   * }} DayProgInspection
   * @typedef {DayProgRecord & {
   *  advanced: boolean,
   *  reason?: string,
   *  fromPhase?: string,
   *  toPhase?: string
   * }} DayProgAdvanceResult
   */

  const OPEN_STATUSES = new Set(["queued", "pending", "delivered", "open"]);

  function norm(value) {
    return String(value || "").trim();
  }

  function uniqueStrings(values) {
    return [...new Set((Array.isArray(values) ? values : []).map(norm).filter(Boolean))];
  }

  function getCalendar() {
    return window.CivicationCalendar || null;
  }

  function getBuilderInspect() {
    return window.CivicationDailyMailBuilder?.inspect?.() || null;
  }

  /**
   * @returns {DayProgRuntimeItem[]}
   */
  function getRuntimeItems() {
    const inspected = getBuilderInspect();
    const runtime = inspected?.runtime;
    return Array.isArray(runtime?.items) ? runtime.items : [];
  }

  function getInboxItems() {
    const fromEngine = window.CivicationMailEngine?.getInbox?.();
    if (Array.isArray(fromEngine)) return fromEngine;
    const fromState = window.CivicationState?.getInbox?.();
    return Array.isArray(fromState) ? fromState : [];
  }

  function inboxEventOf(item) {
    return item?.event || item || null;
  }

  function isOpenActionableInboxItem(item, answeredRuntimeIds) {
    if (!item || item.deleted === true || item.archived === true || item.resolved === true) return false;
    const ev = inboxEventOf(item);
    const status = norm(item.status || ev?.status || "pending").toLowerCase();
    if (status !== "pending" && status !== "open") return false;
    // Dagsruntimen eier sannheten for dagens saker: er runtime-raden besvart,
    // skal en hengende innbokskopi ikke blokkere faseavansering.
    if (isPreviouslyAnsweredInboxItem(item, answeredRuntimeIds)) return false;
    return Array.isArray(ev?.choices) && ev.choices.length > 0;
  }

  // To rytmer: en privat fase blokkeres BARE av private fase-mailer, og
  // arbeidsdagsfasen blokkeres BARE av arbeidslivsmail. En åpen jobbmail i den
  // globale innboksen skal ikke stoppe lunsj/middag/kveld/dagslutt, og en åpen
  // privat mail skal ikke stoppe arbeidsdagen.
  const PRIVATE_PHASES = new Set(["morning", "lunch", "afternoon", "dinner", "evening", "day_end"]);

  function inboxItemChannel(item) {
    const ev = inboxEventOf(item) || {};
    const channels = window.CivicationEventChannels;
    if (channels?.getMessageChannel) return norm(channels.getMessageChannel(ev)).toLowerCase();
    // Fallback uten EventChannels: bruk klassene direkte.
    if (norm(ev.mail_class) === "daily_private" || norm(ev.source_type) === "daily_private_phase") return "private";
    if (norm(ev.mail_class) === "daily_workday") return "job";
    return "";
  }

  // Blokkerer inbox-item denne fasen? En privat fase blokkeres kun av private
  // mailer; en arbeidsfase kun av jobbmailer. Ukjent kanal blokkerer den fasen
  // den «hører hjemme» i via faserytmen (privat som standard).
  function inboxItemBlocksPhase(item, phase) {
    const channel = inboxItemChannel(item);
    const phaseIsPrivate = PRIVATE_PHASES.has(norm(phase));
    if (channel === "job") return !phaseIsPrivate;
    if (channel === "private") return phaseIsPrivate;
    // Ukjent: la den blokkere i privat rytme (defensiv), aldri jobbfasen.
    return phaseIsPrivate;
  }

  // Innboksen og dagskøen kan beholde ulike statuser for samme mail. Bruk
  // registrerte svar fra alle autoritative runtimer, ikke bare inbox.status.
  function getAnsweredMailIds() {
    const runtime = getBuilderInspect()?.runtime || {};
    const state = window.CivicationState?.getState?.() || {};
    const consumed = state.consumed && typeof state.consumed === "object" ? state.consumed : {};
    const rows = Array.isArray(runtime.items) ? runtime.items : [];
    return new Set(uniqueStrings([
      ...rows
        .filter(row => ["answered", "resolved"].includes(norm(row?.status).toLowerCase())
          || row?.resolved === true || row?.answered_at || row?.answeredAt)
        .flatMap(row => [row?.id, row?.event?.id]),
      ...(Array.isArray(runtime.answered_ids) ? runtime.answered_ids : []),
      ...Object.keys(consumed).filter(id => !!consumed[id]),
      ...(Array.isArray(state.life_mail_runtime_v1?.consumed_ids) ? state.life_mail_runtime_v1.consumed_ids : []),
      ...(Array.isArray(state.mail_runtime_v1?.consumed_ids) ? state.mail_runtime_v1.consumed_ids : []),
      ...(Array.isArray(state.mail_system?.consumed_mail_ids) ? state.mail_system.consumed_mail_ids : []),
      ...(Array.isArray(state.mail_director_v2?.answered_ids) ? state.mail_director_v2.answered_ids : [])
    ]));
  }

  function isPreviouslyAnsweredInboxItem(item, answeredIds = getAnsweredMailIds()) {
    const ev = inboxEventOf(item);
    // New instances of explicitly repeatable content remain playable.
    if (ev?.repeatable === true && norm(ev?.cycle_policy) !== "once") return false;
    const id = norm(ev?.id || item?.id);
    return !!id && answeredIds.has(id);
  }

  function getOpenInboxActionItems(phase) {
    const answeredIds = getAnsweredMailIds();
    const openItems = getInboxItems().filter((item) => isOpenActionableInboxItem(item, answeredIds));
    if (!phase) return openItems;
    // A delivered daily mail is also mirrored into MailEngine.getInbox.
    // It is one pending decision, not two separate items blocking this phase.
    const phaseRuntimeIds = new Set(getPhaseItems(phase)
      .filter(isOpenRow)
      .flatMap((row) => [row?.event?.id, row?.id].map(norm).filter(Boolean)));
    return openItems.filter((item) => inboxItemBlocksPhase(item, phase)
      && !phaseRuntimeIds.has(norm(inboxEventOf(item)?.id || item?.id)));
  }

  function getCurrentPhase() {
    return norm(getCalendar()?.getPhase?.() || "morning") || "morning";
  }

  function getPhaseLabel(phase) {
    const calendar = getCalendar();
    if (typeof calendar?.getPhaseLabel === "function") return calendar.getPhaseLabel(phase);
    return norm(phase || "morning") || "morning";
  }

  function getDayIndex() {
    const clock = getCalendar()?.getClock?.() || {};
    return Number(clock.dayIndex || 1);
  }

  /**
   * @param {DayProgRuntimeItem} row
   * @returns {string}
   */
  function getPhaseForRow(row) {
    if (!row || typeof row !== "object") return "";
    return norm(row.phase || row?.event?.phase_tag || row?.event?.daily_mail_meta?.phase);
  }

  /**
   * @param {DayProgRuntimeItem} row
   * @param {string} phase
   * @returns {boolean}
   */
  function belongsToPhase(row, phase) {
    const wanted = norm(phase);
    if (!wanted) return false;
    return getPhaseForRow(row) === wanted;
  }


  /**
   * @param {DayProgRuntimeItem} row
   * @returns {DayProgRuntimeItem|null}
   */
  function findInboxItemForRow(row) {
    const rowId = norm(row?.id || row?.event?.id);
    if (!rowId) return null;

    const inbox = window.CivicationState?.getInbox?.();
    if (!Array.isArray(inbox)) return null;

    return inbox.find((item) => norm(item?.event?.id || item?.id) === rowId) || null;
  }

  /**
   * @param {DayProgRuntimeItem} row
   * @returns {boolean}
   */
  function isOpenRow(row) {
    if (!row || typeof row !== "object") return false;
    const status = norm(row.status || "queued").toLowerCase();
    if (!OPEN_STATUSES.has(status)) return false;
    if (row.resolved === true) return false;

    const inboxItem = findInboxItemForRow(row);
    const inboxStatus = norm(inboxItem?.status).toLowerCase();
    const inboxEventStatus = norm(inboxItem?.event?.status).toLowerCase();
    if (
      inboxItem?.resolved === true
      || inboxStatus === "resolved"
      || inboxItem?.event?.resolved === true
      || inboxEventStatus === "resolved"
    ) return false;

    if (row.answered_at || row.answeredAt) return false;
    return true;
  }

  function getPhaseList() {
    const phases = getCalendar()?.DAY_PHASES;
    return Array.isArray(phases) && phases.length
      ? phases.map(norm).filter(Boolean)
      : ["morning", "forenoon", "workday", "lunch", "afternoon", "dinner", "evening", "day_end"];
  }

  function getNextPhase(phase) {
    const phases = getPhaseList();
    const idx = phases.indexOf(norm(phase));
    if (idx < 0) return phases[0] || "morning";
    return phases[idx + 1] || null;
  }

  function getPhaseItems(phase) {
    const wanted = norm(phase || getCurrentPhase());
    return getRuntimeItems().filter((row) => belongsToPhase(row, wanted));
  }

  function getQueuedItemsForPhase(phase) {
    return getPhaseItems(phase).filter((row) => norm(row?.status).toLowerCase() === "queued" && isOpenRow(row));
  }

  function getDeliveredItemsForPhase(phase) {
    return getPhaseItems(phase).filter((row) => ["delivered", "pending", "open"].includes(norm(row?.status).toLowerCase()) && isOpenRow(row));
  }

  function getAnsweredItemsForPhase(phase) {
    return getPhaseItems(phase).filter((row) => norm(row?.status).toLowerCase() === "answered" || row?.resolved === true || row?.answered_at || row?.answeredAt);
  }

  function isRequiredRow(row) {
    return norm(row?.required).toLowerCase() !== "false" && row?.optional !== true;
  }

  function summarizeRow(row) {
    const event = row?.event || {};
    const choices = Array.isArray(event?.choices) ? event.choices : [];
    return { id: norm(event?.id || row?.id), subject: norm(event?.subject || row?.subject), mail_type: norm(event?.mail_type || event?.type || row?.mail_type), type: norm(event?.type), slot: norm(row?.slot || event?.daily_mail_meta?.slot), status: norm(row?.status || "queued"), phase: getPhaseForRow(row), required: isRequiredRow(row), optional: row?.optional === true, hasChoices: choices.length > 0, choiceCount: choices.length, choices: choices.map((choice) => ({ id: norm(choice?.id), label: norm(choice?.label || choice?.text || choice?.id) })).filter((choice) => choice.id), body: norm(event?.body), text: norm(event?.text), situation: Array.isArray(event?.situation) ? event.situation.map(norm).filter(Boolean) : norm(event?.situation), description: norm(event?.description), snippet: norm(event?.snippet), prompt: norm(event?.prompt), summary: norm(event?.summary), task_id: norm(event?.task_id || row?.task_id) };
  }

  function getPhaseCompletion(phase) {
    const rows = getPhaseItems(phase);
    const required = rows.filter(isRequiredRow);
    const answered = getAnsweredItemsForPhase(phase);
    const completedRequired = required.filter((row) => answered.includes(row) || norm(row?.status).toLowerCase() === "answered");
    return { requiredCount: required.length, completedCount: completedRequired.length, isComplete: required.length === 0 || completedRequired.length >= required.length };
  }

  function getCurrentPhaseItems() {
    return getPhaseItems(getCurrentPhase()).map(summarizeRow);
  }

  function getCurrentPhaseBundle() {
    const phase = getCurrentPhase();
    const items = getPhaseItems(phase);
    const pendingItems = getDeliveredItemsForPhase(phase);
    const queuedItems = getQueuedItemsForPhase(phase);
    const answeredItems = getAnsweredItemsForPhase(phase);
    const completion = getPhaseCompletion(phase);
    return {
      phase,
      phaseLabel: getPhaseLabel(phase),
      items: items.map(summarizeRow),
      pendingItems: pendingItems.map(summarizeRow),
      queuedItems: queuedItems.map(summarizeRow),
      answeredItems: answeredItems.map(summarizeRow),
      requiredCount: completion.requiredCount,
      completedCount: completion.completedCount,
      isComplete: completion.isComplete && queuedItems.length === 0 && pendingItems.length === 0,
      nextPhase: getNextPhase(phase)
    };
  }

  /**
   * @returns {DayProgInspection}
   */
  // Story phases are authored labels, not a second simulation clock. The
  // private no-job pilot uses the existing calendar phase anchors only.
  const STORY_CLOCK_PHASES = { morgen: "morning", formiddag: "forenoon", ettermiddag: "afternoon", kveld: "evening" };
  function inspectStoryClock() {
    if (window.CIVICATION_SIMULATED_OVERNIGHT_PILOT !== true || window.CivicationState?.getActivePosition?.()) return null;
    const storyUI = window.CivicationLifestoryUI;
    // A standalone preview may have no active job even though its authored
    // role is renholder or another profession. Only the verified unemployed
    // story uses this first clock-coupled rhythm; preserve every other role.
    if (storyUI?.getDaySyncState?.()?.rolle !== "arbeidsledig") return null;
    const story = storyUI?.getStoryClockPhase ? storyUI.getStoryClockPhase() : storyUI?.getCurrentSceneInfo?.();
    if (!story) return null;
    const wanted = STORY_CLOCK_PHASES[story.fase], current = getCurrentPhase(), phases = getPhaseList();
    const targetIndex = phases.indexOf(wanted), currentIndex = phases.indexOf(current);
    if (!wanted || targetIndex < 0 || currentIndex < 0) return null;
    return { wanted, current, targetIndex, currentIndex, dagFerdig: story.dagFerdig === true,
      needsAdvance: story.dagFerdig !== true && currentIndex < targetIndex,
      storyPending: story.dagFerdig !== true && currentIndex >= targetIndex,
      eveningChoice: story.dagFerdig === true && current === "evening" };
  }
  async function reachStoryClockPhase() {
    const initial = inspectStoryClock();
    if (!initial?.needsAdvance) return { advanced: false, reason: "story_clock_not_needed" };
    let last = null;
    for (let i=0; i<8; i++) {
      const pending = inspectStoryClock();
      if (!pending?.needsAdvance) return { advanced: true, reason: "story_phase_ready", phase: getCurrentPhase() };
      if (!inspect().canAdvance) return { advanced: false, reason: inspect().reason };
      last = await advancePhaseIfReady();
      if (!last?.advanced) return last;
    }
    return { advanced: false, reason: "phase_guard" };
  }
  async function finishSimulatedEvening() {
    if (!inspectStoryClock()?.eveningChoice) return { advanced: false, reason: "evening_choice_unavailable" };
    return advancePhaseIfReady({ finishEvening: true });
  }

  function inspect() {
    const phase = getCurrentPhase();
    /** @type {DayProgRuntimeItem[]} */
    const items = getRuntimeItems();
    const openRows = items.filter((row) => belongsToPhase(row, phase) && isOpenRow(row));
    const queuedRows = getQueuedItemsForPhase(phase);
    const deliveredRows = getDeliveredItemsForPhase(phase);
    const nextQueuedRow = queuedRows[0] || null;
    const pendingRow = deliveredRows[0] || null;
    // Kun inbox-mailer som hører til DENNE fasens rytme kan blokkere fasen.
    const openInboxRows = getOpenInboxActionItems(phase);
    const nextPhase = getNextPhase(phase);

    let reason = "ready_to_advance";
    let canAdvance = true;

    if (!nextPhase) {
      canAdvance = false;
      reason = "at_last_phase";
    } else if (openRows.length > 0) {
      canAdvance = false;
      reason = "open_items_in_phase";
    } else if (openInboxRows.length > 0) {
      canAdvance = false;
      reason = "open_inbox_items";
    } else if (queuedRows.length > 0) {
      canAdvance = false;
      reason = "queued_items_in_phase";
    } else if (deliveredRows.length > 0) {
      canAdvance = false;
      reason = "delivered_items_in_phase";
    }

    // Mail and required work retain priority. Empty phase loops stop before
    // leaving an authored pending phase or completed social evening.
    const storyClock = inspectStoryClock();
    if (canAdvance && storyClock?.storyPending) { canAdvance = false; reason = "story_phase_choice_required"; }
    if (canAdvance && storyClock?.eveningChoice) { canAdvance = false; reason = "evening_choice_required"; }
    const bundle = getCurrentPhaseBundle();
    const nextActionableItem = deliveredRows[0] ? summarizeRow(deliveredRows[0]) : (nextQueuedRow ? summarizeRow(nextQueuedRow) : null);

    return {
      phase,
      phaseLabel: getPhaseLabel(phase),
      dayIndex: getDayIndex(),
      openItemsInPhase: openRows.length + openInboxRows.length,
      openInboxItems: openInboxRows.length,
      queuedItemsInPhase: queuedRows.length,
      deliveredItemsInPhase: deliveredRows.length,
      completedItemsInPhase: items.filter((row) => belongsToPhase(row, phase) && norm(row?.status).toLowerCase() === "answered").length,
      openItemSubjects: openRows.map((row) => norm(row?.event?.subject || row?.subject || row?.event?.id)).filter(Boolean).concat(openInboxRows.map((item) => norm(inboxEventOf(item)?.subject || item?.subject || item?.id)).filter(Boolean)),
      pendingItem: pendingRow ? { id: norm(pendingRow?.event?.id || pendingRow?.id), subject: norm(pendingRow?.event?.subject || pendingRow?.subject), status: norm(pendingRow?.status), phase: getPhaseForRow(pendingRow) } : null,
      nextQueuedItem: nextQueuedRow ? { id: norm(nextQueuedRow?.event?.id || nextQueuedRow?.id), subject: norm(nextQueuedRow?.event?.subject || nextQueuedRow?.subject), status: norm(nextQueuedRow?.status), phase: getPhaseForRow(nextQueuedRow) } : null,
      phaseBundle: bundle,
      requiredCount: bundle.requiredCount,
      completedCount: bundle.completedCount,
      isComplete: bundle.isComplete,
      blockingReason: reason,
      nextActionableItem,
      nextPhase,
      canAdvance,
      reason
    };
  }

  /**
   * @returns {boolean}
   */
  function canAdvancePhase() {
    return !!inspect().canAdvance;
  }

  // Only one transition may own the calendar while the next mail queue is
  // being delivered. The async wrapper also unlocks on early return/failure.
  let phaseAdvanceInFlight = false;

  /**
   * @returns {Promise<DayProgAdvanceResult>}
   */
  async function advancePhaseIfReady(options = {}) {
    if (phaseAdvanceInFlight) return { advanced: false, reason: "advance_in_flight" };
    phaseAdvanceInFlight = true;
    try {
      return await advancePhaseOnce(options);
    } finally {
      phaseAdvanceInFlight = false;
    }
  }

  async function advancePhaseOnce(options = {}) {
    const state = inspect();
    const canAdvanceToNextPhase = state.canAdvance || (options.finishEvening === true && state.reason === "evening_choice_required" && inspectStoryClock()?.eveningChoice === true);
    const canResetAtDayEnd = state.reason === "at_last_phase"
      && state.phase === "day_end"
      && Number(state.openItemsInPhase || 0) === 0
      && Number(state.queuedItemsInPhase || 0) === 0
      && Number(state.deliveredItemsInPhase || 0) === 0;

    if (!canAdvanceToNextPhase && !canResetAtDayEnd) {
      return { advanced: false, reason: state.reason };
    }

    const calendar = getCalendar();
    const fromPhase = state.phase;
    // A guest cannot silently teleport home at the ordinary day reset.
    if (fromPhase === "day_end" && window.CivicationTravelState?.inspectHostOvernight?.()?.atHost
        && !hostOvernightInFlight) {
      return { advanced: false, reason: "host_overnight_choice_required" };
    }

    // Den kanoniske kalenderen kan ikke hoppe over uferdige Min dag-valg.
    // Life Story gjør aldri kalender-, mail- eller ukes-tick selv.
    // Null betyr at Min dag ikke finnes på siden, og beholder gammel flyt.
    const lifeStory = window.CivicationLifestoryUI?.getDaySyncState?.() || null;
    if (fromPhase === "day_end" && lifeStory && !lifeStory.dagFerdig) {
      return { advanced: false, reason: "lifestory_day_incomplete" };
    }

    // PR F: dagsrullnings (day_end → ny dag) skal ferdigstille ukesoppsummeringen. For daily-events
    // kjører ikke lenger dayPatches.answer sin day_end-gren (PR A), så `saveDailySummaryToWeek` +
    // `finalizeWeekIfNeeded` var foreldreløse — uke-review ble aldri skrevet, og det inert-gjorde
    // det ukentlige carryover-signalet (visibility/process/fatigue). Vi lagrer dagens summary til
    // uken FØR rullnings, fordi `advancePhase()` ved day_end nullstiller dagen og fjerner
    // dailySummary. Begge helperne er idempotente (dag-oppdatering by index + applied-flagg).
    if (fromPhase === "day_end") {
      try {
        const summary = calendar?.getDailySummary?.();
        if (summary && typeof window.saveDailySummaryToWeek === "function") {
          window.saveDailySummaryToWeek(summary);
        }
        if (typeof window.finalizeWeekIfNeeded === "function") {
          const activePosition = /** @type {{ career_id?: unknown } | null | undefined} */ (
            window.CivicationState?.getActivePosition?.()
          );
          const careerId = activePosition?.career_id || "";
          window.finalizeWeekIfNeeded(careerId);
        }
      } catch {}
    }

    const previousDay = getDayIndex();
    // Authored no-job life decisions use the actual EventEngine elapsed time.
    // Forward phases keep it monotonic when a required mail crosses an
    // earlier nominal anchor; the next future anchor still defines rhythm.
    if (fromPhase !== "day_end" && inspectStoryClock()) {
      calendar?.advancePhase?.({ preserveElapsed: true });
    } else {
      calendar?.advancePhase?.();
    }
    const toPhase = getCurrentPhase();
    // The actual day_end transition is the sole owner of weekly wallet
    // settlement. Boot can also retry safely; the wallet checkpoint prevents
    // duplicate pay or expenses on reload.
    if (fromPhase === "day_end" && getDayIndex() > previousDay) {
      // Lock yesterday's actual career before settling a seven-day period.
      // Both operations are idempotent on reload and duplicate phase calls.
      window.CivicationEconomyEngine?.recordCompletedDay?.(previousDay);
      window.CivicationEconomyEngine?.tickWeekly?.();
    }


    try { window.dispatchEvent(new Event("civi:dayPhaseChanged")); } catch {}
    try { window.dispatchEvent(new Event("civi:inboxChanged")); } catch {}
    // Dagsrullnings (day_end → ny dag) gjenbruker IKKE gårsdagens (ferdigbesvarte) bunke:
    // runtime er datokeyet (todayKey), så en ny in-game-dag i samme kalenderdøgn må tvinge en
    // ny buildQueue. Uten forceNew finner enqueueNext ingen ubesvarte items → tom/fast ny dag.
    try { await window.CivicationDailyMailBuilder?.enqueueNext?.(window.HG_CiviEngine || null, { ignorePending: false, forceNew: fromPhase === "day_end" }); } catch {}
    try { window.dispatchEvent(new Event("updateProfile")); } catch {}

    return { advanced: true, fromPhase, toPhase };
  }

  function getDayEndSummary() {
    const items = getRuntimeItems();
    const phases = getPhaseList();
    const phaseBundles = phases.map((phase) => {
      const rows = getPhaseItems(phase);
      const answered = getAnsweredItemsForPhase(phase);
      const required = rows.filter(isRequiredRow);
      const completedRequired = required.filter(row => answered.includes(row) || norm(row?.status).toLowerCase() === "answered");
      return { phase, phaseLabel: getPhaseLabel(phase), total: rows.length, answered: answered.length, required: required.length, complete: rows.length > 0 && completedRequired.length >= required.length && getQueuedItemsForPhase(phase).length === 0 && getDeliveredItemsForPhase(phase).length === 0 };
    });
    const answeredItems = items.filter(row => norm(row?.status).toLowerCase() === "answered");
    const openRequired = items.filter(row => isRequiredRow(row) && isOpenRow(row));
    const peopleContacts = new Set(answeredItems.filter(row => /people|person|kollega|friend|family/i.test(`${row?.event?.mail_type || ""} ${row?.slot || ""} ${row?.event?.mail_family || ""}`)).map(row => norm(row?.event?.source || row?.event?.from || row?.event?.id)).filter(Boolean));
    const tasksCompleted = answeredItems.filter(row => norm(row?.event?.mail_type) === "task_gate" || norm(row?.slot) === "task_gate").length;
    const learningTags = uniqueStrings(answeredItems.flatMap(row => [row?.event?.competency, ...(Array.isArray(row?.event?.mail_tags) ? row.event.mail_tags : []), ...(Array.isArray(row?.event?.choices) ? row.event.choices.flatMap(c => c.tags || []) : [])]).filter(tag => /learn|kompet|fag|jurid|plan|process|knowledge/i.test(norm(tag))));
    const relationshipTags = answeredItems.flatMap(row => Array.isArray(row?.event?.choices) ? row.event.choices.flatMap(c => c.tags || []) : []).filter(tag => /relasjon|trust|people|social|tillit/i.test(norm(tag))).length;
    const completedPhases = phaseBundles.filter(p => p.complete).length;
    const score = Math.max(0, Math.min(100, Math.round(answeredItems.length * 4 + completedPhases * 6 + tasksCompleted * 8 + learningTags.length * 2 + relationshipTags * 2 - openRequired.length * 8)));
    return {
      title: "Dagen er over",
      dayIndex: getDayIndex(),
      completedPhases,
      totalPhases: phases.length,
      handledItems: answeredItems.length,
      peopleMet: peopleContacts.size,
      tasksCompleted,
      importantChoices: answeredItems.map(row => norm(row?.event?.subject || row?.subject)).filter(Boolean).slice(0, 6),
      score,
      scoreExplanation: "Score = besvarte saker + fullførte bolker + task gates + læring/relasjon - åpne required saker.",
      roleDevelopment: learningTags.length ? `Rolleutvikling: Du har styrket ${learningTags.slice(0, 3).join(", ")}.` : "Ingen tydelig rolleutvikling i dag",
      learning: learningTags.slice(0, 8),
      effects: { psyche: null, energy: null, money: null },
      carryover: openRequired.length ? `${openRequired.length} required saker følger med.` : "Ingen åpne required saker følger med til i morgen.",
      phases: phaseBundles
    };
  }

  // Optional, explicit game-only overnight choice. The existing day transition
  // remains sole owner of calendar, Min dag, mail, weekly money and carryover.
  let hostOvernightInFlight = false;
  async function endDayAtSimulatedHost(visitId, {explicit = false} = {}) {
    if (window.CIVICATION_SIMULATED_OVERNIGHT_PILOT !== true || !explicit) return { advanced: false, reason: "pilot_or_choice_required" };
    if (hostOvernightInFlight || phaseAdvanceInFlight) return { advanced: false, reason: "advance_in_flight" };
    hostOvernightInFlight = true;
    const travel = window.CivicationTravelState;
    try {
      const prepared = travel?.prepareHostOvernight?.(visitId);
      if (!prepared?.ok) return { advanced: false, reason: prepared?.reason || "host_overnight_not_verified" };
      const result = await advancePhaseIfReady();
      if (!result.advanced) {
        travel.abortHostOvernight?.(visitId);
        return result;
      }
      // Recoverable pending receipt remains if storage fails after the existing
      // day owner advances. Never re-run/reset the day to repair travel state.
      const completed = travel.completeHostOvernight(visitId);
      return {...result, hostOvernight: completed};
    } catch (error) {
      travel?.abortHostOvernight?.(visitId);
      throw error;
    } finally { hostOvernightInFlight = false; }
  }

  window.CivicationDayProgression = {
    inspect,
    canAdvancePhase,
    advancePhaseIfReady,
    endDayAtSimulatedHost, inspectStoryClock, reachStoryClockPhase, finishSimulatedEvening,
    getCurrentPhaseItems,
    getCurrentPhaseBundle,
    getOpenItemsForPhase: (phase) => getPhaseItems(phase).filter(isOpenRow).map(summarizeRow),
    getQueuedItemsForPhase: (phase) => getQueuedItemsForPhase(phase).map(summarizeRow),
    getDeliveredItemsForPhase: (phase) => getDeliveredItemsForPhase(phase).map(summarizeRow),
    getAnsweredItemsForPhase: (phase) => getAnsweredItemsForPhase(phase).map(summarizeRow),
    getPhaseCompletion,
    getDayEndSummary,
    isPreviouslyAnsweredInboxItem
  };
  // Publish readiness after the actual phase owner is installed, not an
  // inferred phase or a second clock. Earlier shell renders can now refresh.
  try { window.dispatchEvent(new Event("civi:dayProgressionReady")); } catch {}
})();
