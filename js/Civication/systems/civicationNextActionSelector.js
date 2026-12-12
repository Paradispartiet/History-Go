// ============================================================
// CIVICATION NEXT ACTION SELECTOR
// Hensikt:
// - Én autoritativ kilde for "hvilken mail er aktiv akkurat nå".
// - Leser primært CivicationDayProgression.inspect() slik at Dagens fase og
//   NextAction alltid peker på samme sak (samme id/tittel).
// - Faller bare tilbake til ikke-fasebaserte innboks-handlinger når ingen
//   fasehandling finnes.
// - Dette er ren utvelgelse (read-only) — ingen state-mutasjon, ingen DOM.
// ============================================================

(function () {
  "use strict";

  function norm(value) {
    return String(value ?? "").trim();
  }

  function normalizeChoices(rawChoices) {
    if (!Array.isArray(rawChoices)) return [];
    return rawChoices
      .map(function (choice) {
        return { id: norm(choice?.id), label: norm(choice?.label || choice?.text || choice?.id) };
      })
      .filter(function (choice) { return choice.id; });
  }

  function normalizeSituation(raw) {
    if (Array.isArray(raw)) return raw.map(norm).filter(Boolean);
    const single = norm(raw);
    return single ? [single] : [];
  }

  function isTaskGate(item) {
    return [item?.mail_type, item?.type, item?.slot, item?.kind]
      .map(function (value) { return String(value || "").toLowerCase(); })
      .join(" ")
      .includes("task_gate");
  }

  function actionabilityForStatus(status, fallbackStatus) {
    const normalized = norm(status || fallbackStatus || "").toLowerCase();
    return {
      status: normalized,
      isQueued: normalized === "queued",
      isAnswerable: normalized === "delivered" || normalized === "pending" || normalized === "open"
    };
  }

  function getInspection() {
    const prog = window.CivicationDayProgression;
    if (!prog || typeof prog.inspect !== "function") return null;
    try {
      return prog.inspect() || null;
    } catch (_e) {
      return null;
    }
  }

  // The day-phase rows are summarized by CivicationDayProgression.summarizeRow, so they
  // already carry choices, body, situation, slot, mail_type, status and task_id.
  function buildPhaseAction(item, inspection) {
    const id = norm(item?.id);
    if (!id) return null;
    const fallbackStatus = norm(item?.id) && norm(item?.id) === norm(inspection?.nextQueuedItem?.id)
      ? "queued"
      : (norm(item?.id) && norm(item?.id) === norm(inspection?.pendingItem?.id) ? "pending" : "delivered");
    const actionability = actionabilityForStatus(item?.status, fallbackStatus);
    return {
      source: "day_phase",
      id,
      subject: norm(item.subject) || norm(item.slot) || "Hendelse",
      body: norm(item.body || item.text || item.summary || item.description || item.prompt),
      situation: normalizeSituation(item.situation),
      summary: norm(item.summary),
      phase: norm(item.phase || inspection?.phase),
      phaseLabel: norm(inspection?.phaseLabel),
      mail_type: norm(item.mail_type || item.type),
      slot: norm(item.slot),
      status: actionability.status,
      isQueued: actionability.isQueued,
      isAnswerable: actionability.isAnswerable,
      choices: normalizeChoices(item.choices),
      isTaskGate: isTaskGate(item),
      taskId: norm(item.task_id)
    };
  }

  // The full summarized row (with choices) lives in the phase bundle. inspect() also exposes
  // nextActionableItem (delivered-first, then next queued) which is the same selection logic
  // Dagens fase uses (pendingItem || nextQueuedItem) — so the id/subject line up.
  function findFullRow(inspection, id) {
    const wanted = norm(id);
    if (!wanted) return null;
    const bundle = inspection?.phaseBundle || {};
    const pools = [bundle.pendingItems, bundle.queuedItems, bundle.items];
    for (const pool of pools) {
      if (!Array.isArray(pool)) continue;
      const hit = pool.find(function (row) { return norm(row?.id) === wanted; });
      if (hit) return hit;
    }
    const actionable = inspection?.nextActionableItem;
    if (actionable && norm(actionable.id) === wanted) return actionable;
    return null;
  }

  function getNextPhaseLabel(nextPhase) {
    if (!nextPhase) return "";
    const fromCalendar = window.CivicationCalendar?.getPhaseLabel?.(nextPhase);
    return norm(fromCalendar || nextPhase);
  }

  function buildStartNewDayAction(inspection) {
    // Day_end: dagen er ferdig besvart, men ruller IKKE automatisk videre (spilleren skal rekke
    // å se dagsoppsummeringen). NextAction eier det ene eksplisitte «Start ny dag»-valget. Det
    // gjenbruker advance-knappen/-handleren; advancePhaseIfReady ruller dagen (canResetAtDayEnd).
    const atDayEndComplete = norm(inspection?.reason) === "at_last_phase"
      && norm(inspection?.phase) === "day_end"
      && Number(inspection?.openItemsInPhase || 0) === 0;
    if (!atDayEndComplete) return null;
    const lifeStory = window.CivicationLifestoryUI?.getDaySyncState?.() || null;
    if (lifeStory && !lifeStory.dagFerdig) return null;
    return {
      source: "day_phase_advance",
      id: "start_new_day:" + norm(inspection.phase),
      subject: "Start ny dag",
      body: "Du har svart på alt i dag. Start en ny dag når du er klar.",
      situation: [],
      summary: "Dagslutt",
      phase: norm(inspection.phase),
      phaseLabel: norm(inspection.phaseLabel),
      mail_type: "phase_advance",
      slot: "",
      status: "ready",
      isQueued: false,
      isAnswerable: false,
      choices: [],
      isTaskGate: false,
      taskId: "",
      canAdvancePhase: true,
      canStartNewDay: true,
      nextPhase: "",
      nextPhaseLabel: ""
    };
  }

  function buildAdvancePhaseAction(inspection) {
    // Ordinary phase changes are engine-only: NextAction must not present
    // “Gå til neste fase” as a player action. The only explicit advance action
    // that remains visible is day_end → start new day, so players can read the
    // day summary before rolling the calendar.
    if (!inspection) return null;
    return buildStartNewDayAction(inspection);
  }

  function getPhaseAction(inspection) {
    if (!inspection) return null;
    // Primary: the delivered/pending item. If there is no phase-pending row but the
    // inbox already contains an open answerable mail, keep focus on that visible mail
    // before opening another queued row. This prevents "Neste handling" from jumping
    // ahead while the player is looking at an unanswered mail with real choices.
    const pendingRef = inspection.pendingItem || null;
    if (pendingRef && norm(pendingRef.id)) {
      const full = findFullRow(inspection, pendingRef.id);
      return buildPhaseAction(full || pendingRef, inspection);
    }
    const startNewDayAction = buildAdvancePhaseAction(inspection);
    if (startNewDayAction) return startNewDayAction;

    const openInboxAction = getInboxAction();
    if (openInboxAction) return openInboxAction;

    const queuedRef = inspection.nextQueuedItem || null;
    if (queuedRef && norm(queuedRef.id)) {
      const full = findFullRow(inspection, queuedRef.id);
      return buildPhaseAction(full || queuedRef, inspection);
    }
    // Defensive: nextActionableItem may still resolve when pending/next refs are missing.
    const actionable = inspection.nextActionableItem;
    if (actionable && norm(actionable.id)) return buildPhaseAction(actionable, inspection);

    return null;
  }

  function getInbox() {
    const fromEngine = window.CivicationMailEngine?.getInbox?.();
    if (Array.isArray(fromEngine)) return fromEngine;
    const fromState = window.CivicationState?.getInbox?.();
    if (Array.isArray(fromState)) return fromState;
    try {
      const stored = JSON.parse(localStorage.getItem("hg_civi_inbox_v1") || "[]");
      return Array.isArray(stored) ? stored : [];
    } catch (_e) {
      return [];
    }
  }

  function eventOf(item) {
    return item?.event || item || null;
  }

  function isOpenInboxItem(item) {
    if (!item) return false;
    if (item.deleted === true || item.archived === true || item.resolved === true) return false;
    const status = norm(item.status || "pending").toLowerCase();
    if (status !== "pending" && status !== "open") return false;
    // DayProgression already reconciles answered runtime IDs with consumed
    // life/role-mail state. Use the same answer truth here: a stale inbox copy
    // must never become "Neste handling" again after the player answered it.
    if (window.CivicationDayProgression?.isPreviouslyAnsweredInboxItem?.(item)) return false;
    if (window.CivicationDayProgression?.isOutsidePrivateInboxDay?.(item)) return false;
    return true;
  }

  // To rytmer: fallback til global innboks scopes etter DayFlow. I en privat fase
  // kan NextAction ALDRI returnere en arbeidslivsmail; i arbeidsdagsfasen kan den
  // returnere jobbmail. Ukjent kanal er tillatt i den private rytmen.
  function currentDayPhase() {
    const flow = window.CivicationDayFlow;
    if (flow?.getCurrentPhase) return norm(flow.getCurrentPhase()).toLowerCase();
    const cal = window.CivicationCalendar;
    if (cal?.getPhase) return norm(cal.getPhase()).toLowerCase();
    return "morning";
  }

  function isPrivatePhaseNow() {
    const flow = window.CivicationDayFlow;
    const phase = currentDayPhase();
    if (flow?.isPrivatePhase) return flow.isPrivatePhase(phase) === true;
    return ["morning", "lunch", "afternoon", "dinner", "evening", "day_end"].includes(phase);
  }

  function inboxItemChannel(item) {
    const ev = eventOf(item) || {};
    const channels = window.CivicationEventChannels;
    if (channels?.getMessageChannel) return norm(channels.getMessageChannel(ev)).toLowerCase();
    if (norm(ev.mail_class) === "daily_private" || norm(ev.source_type) === "daily_private_phase") return "private";
    if (norm(ev.mail_class) === "daily_workday") return "job";
    return "";
  }

  // Passer inbox-mailen inn i gjeldende fases rytme? Privat fase: aldri jobbmail.
  // Arbeidsfase: kun jobbmail.
  function inboxItemMatchesPhaseRhythm(item) {
    const channel = inboxItemChannel(item);
    if (isPrivatePhaseNow()) return channel !== "job";
    return channel === "job";
  }

  // Fallback only: an actionable inbox mail that is NOT already covered by a day-phase action.
  function getInboxAction() {
    const inbox = getInbox();
    const hit = (Array.isArray(inbox) ? inbox : []).find(function (item) {
      if (!isOpenInboxItem(item)) return false;
      // Scope til gjeldende fases rytme: ingen jobbmail i private faser.
      if (!inboxItemMatchesPhaseRhythm(item)) return false;
      const ev = eventOf(item) || {};
      const choices = Array.isArray(ev?.choices) ? ev.choices : [];
      if (choices.length > 0) return true;
      const kindText = [ev.mail_type, ev.type, ev.kind, ev.slot, ev.task_id, ev.source_type]
        .map(function (value) { return String(value || "").toLowerCase(); })
        .join(" ");
      return kindText.includes("task_gate") || ev.requiresAction === true;
    });
    if (!hit) return null;

    const ev = eventOf(hit) || {};
    const actionability = actionabilityForStatus(hit.status || "open");
    return {
      source: "inbox",
      id: norm(hit.id || ev.id),
      subject: norm(ev.subject || ev.title || ev.kind || "Innkommende"),
      body: norm(ev.body || ev.summary),
      situation: normalizeSituation(ev.situation),
      summary: norm(ev.summary),
      phase: norm(ev.phase || ev.phase_tag),
      phaseLabel: "",
      mail_type: norm(ev.mail_type || ev.type || ev.kind),
      slot: norm(ev.slot),
      status: actionability.status,
      isQueued: actionability.isQueued,
      isAnswerable: actionability.isAnswerable,
      choices: normalizeChoices(ev.choices),
      isTaskGate: isTaskGate(ev),
      taskId: norm(ev.task_id)
    };
  }

  /**
   * Returns exactly one active action, or null when nothing needs answering.
   * Pending phase actions win first, then open inbox mails, then queued phase rows.
   * Ordinary phase-advance actions are intentionally not returned.
   */
  function getCurrent() {
    const inspection = getInspection();
    const phaseAction = getPhaseAction(inspection);
    const action = phaseAction || getInboxAction();
    const culture = (/** @type {any} */ (window)).CivicationSpatialDayBridge;
    if (action && culture?.activeCultureWindow?.() && culture.deferrableCultureMail?.(action.id)) return null;
    const story = inspection?.storyCheckpoint;
    if (!action) return story ? {
      ...story, source: "lifestory", phase: inspection.phase, phaseLabel: inspection.phaseLabel,
      status: "story_checkpoint", isStoryCheckpoint: true, isQueued: false, isAnswerable: false, choices: []
    } : null;
    const event = window.CivicationMailEngine?.getMail?.(action.id)?.event;
    const kind = action.slot === "go_to_work" || event?.go_to_work === true ? "commute"
      : window.CivicationSharedPriceCase?.isLinked?.(event) ? "price" : null;
    const checkpoint = window.CivicationDailyMailBuilder?.isSharedLunchAction?.(action.id)
      ? { subject: "Lunsjpausen", body: "Velg i Min dag. Du trenger ikke svare her etterpå." }
      : kind && (window.CivicationLifestoryUI?.workStoryCheckpoint?.(kind) || window.CivicationLifestoryUI?.retailCheckpoint?.(kind));
    return checkpoint ? {
      ...action, ...checkpoint, summary: "", situation: [], choices: [], status: "story_checkpoint", isQueued: false,
      isAnswerable: false, isStoryCheckpoint: true
    } : action;
  }

  window.CivicationNextActionSelector = {
    getCurrent
  };
})();
