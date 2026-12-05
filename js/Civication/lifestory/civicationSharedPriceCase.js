// First shared playthrough: one workday price incident, two views.
// The existing daily mail and answer pipeline remain the only gameplay writer.
(function (W) {
  "use strict";

  const SCENE = "prisfeil_02_koen";
  const MAIL = "job_ekspeditor_week1_price_error_in_queue";
  const VERSION = "ekspeditor_price_day1_v1";
  const ADVANCED = "E";
  const FOLLOW_UPS = new Set([
    "ekspeditor_week1_checks_price_openly", "ekspeditor_week1_quick_price_fix",
    "ekspeditor_week1_system_over_customer", "ekspeditor_prisavvik_mottatt",
    "ekspeditor_prisavvik_kontroller_retting", "ekspeditor_prisavvik_amir_kontroll"
  ]);
  const ADVANCED_REQUIREMENT = { skill_id: "practical_mastery", min_score: 2 };

  // Only optional catalog draws on the new first shift. The authored cases
  // keep their choices and the role plan can still select these on later days.
  const FIRST_SHIFT_RESERVED_SOURCES = new Set([
    // Min dag owns the last customer and handover on this shift.
    "ekspeditor_lukking_001", "ekspeditor_lukking_002",
    // Empty shelf despite a stock count / return without the original receipt:
    // Min dag already has richer, causally connected cases for both.
    "ekspeditor_lager_001", "ekspeditor_conflict_lager_001",
    "job_ekspeditor_week1_item_not_available",
    "ekspeditor_kundemote_001", "job_ekspeditor_week1_customer_thinks_you_decide",
    // Don't invent past attempts or a Friday review before the shift is over.
    "ekspeditor_event_lager_001", "ekspeditor_people_lager_001",
    "job_ekspeditor_week1_first_week_behind_counter",
    // Two tellings of a returning customer who credits earlier advice.
    "ekspeditor_people_salg_001", "ekspeditor_salg_003"
  ]);

  function isLinked(event) {
    return event?.id === MAIL && event?.shared_price_case === VERSION &&
      event?.source_type === "planned" && event?.daily_mail_meta?.source_mail_id === MAIL;
  }

  function canStartPilot() {
    const saved = W.CivicationLifestoryState?.load?.();
    return saved?.rolle !== "ekspeditor" || (saved.dag === 1 && !saved.spilteScener?.includes(SCENE));
  }

  const SECOND_SHIFT_RESERVED_SOURCES = new Set([
    "ekspeditor_lukking_001", "ekspeditor_lukking_002",
    "job_ekspeditor_week1_first_week_behind_counter",
    "ekspeditor_kundemote_001", "job_ekspeditor_week1_customer_thinks_you_decide",
    // If an older save needs an empty-shelf case, keep the fuller one with
    // Lene and Amir. Keep Anne's named version of the returning customer.
    "ekspeditor_lager_001", "ekspeditor_conflict_lager_001", "ekspeditor_salg_003"
  ]);
  const EMPTY_SHELF_MAIL = "job_ekspeditor_week1_item_not_available";
  const EMPTY_SHELF_SCENE = "varen_01_som_ikke_finnes";

  function useSupplementalMail(mail, plannedMail, roleScope) {
    if (roleScope !== "ekspeditor") return true;
    const saved = W.CivicationLifestoryState?.load?.();
    const secondShift = saved?.rolle === "ekspeditor" && saved.dag === 2 &&
      saved.kalenderDag === Number(W.CivicationCalendar?.getClock?.()?.dayIndex);
    const firstShift = plannedMail?.id === MAIL && canStartPilot();
    if (!firstShift && !secondShift) return true;
    // Some "people" candidates are explicitly private even though their
    // catalog belongs to a role. Don't turn dinner at home into paid work.
    if (mail?.channel === "private" || mail?.messageChannel === "private" || mail?.mail_class === "private_message") return false;
    if (secondShift) {
      const playedEmptyShelf = saved.arkiv?.some(row => row.rolle === "ekspeditor" && row.dag === 1 &&
        row.livsdag === saved.livsdag - 1 && row.sceneId === EMPTY_SHELF_SCENE);
      if (mail?.id === EMPTY_SHELF_MAIL && playedEmptyShelf) return false;
      return !SECOND_SHIFT_RESERVED_SOURCES.has(mail?.id);
    }
    return !FIRST_SHIFT_RESERVED_SOURCES.has(mail?.id);
  }

  function preparePlannedEvent(event) {
    if (event?.id !== MAIL || event?.source_type !== "planned" || event?.role_scope !== "ekspeditor"
        || event?.daily_mail_meta?.source_mail_id !== MAIL) return event;
    // Don't reinterpret an already-played story choice as a new work answer.
    if (!canStartPilot()) return event;
    const choices = Array.isArray(event.choices) ? event.choices : [];
    const selfCheck = choices.find(choice => choice.id === "D");
    if (!selfCheck || choices.map(choice => choice.id).join(",") !== "A,B,C,D") return event;
    const flags = [...new Set([...(selfCheck.next_bias?.set_flags || []), "ekspeditor_pris_meldt"])];
    return {
      ...event,
      shared_price_case: VERSION,
      choices: [
        ...choices.map(choice => choice.id === "D" ? {
          ...choice,
          skills_practice: { skill_id: "practical_mastery", activity_type: "correct_till_price", delta: 2 }
        } : choice),
        {
          ...selfCheck,
          id: ADVANCED,
          label: "Kontroller varen, rett handelen og meld prisavviket til Lene",
          reply: "Jeg avklarer avløsning med Amir. Jeg kontrollerer varen og vilkårene, retter handelen og melder begge priser til Lene.",
          next_bias: { ...selfCheck.next_bias, set_flags: flags },
          tags: flags,
          triggers_on_choice: "ekspeditor_prisavvik_mottatt",
          feedback: "Du kontrollerer samme pakke og et gyldig tilbud, retter handelen til 39 og melder vare, begge priser og funn til Lene. Lene har ennå ikke bekreftet mottak eller retting."
        }
      ]
    };
  }

  function choiceAvailable(event, choiceId) {
    return !isLinked(event) || choiceId !== ADVANCED ||
      W.CivicationSkills?.checkRequirement?.(ADVANCED_REQUIREMENT)?.available === true;
  }

  function choiceAvailableForMail(mailId, choiceId) {
    if (mailId !== MAIL || choiceId !== ADVANCED) return true;
    const event = W.CivicationMailEngine?.getMail?.(mailId)?.event;
    return choiceAvailable(event, choiceId);
  }

  function findCase(state, scene) {
    if (state?.rolle !== "ekspeditor" || state.dag !== 1 || scene?.id !== SCENE) return null;
    const clock = W.CivicationCalendar?.getClock?.();
    if (!Number.isInteger(clock?.dayIndex) || state.kalenderDag !== clock.dayIndex) return null;
    const runtime = W.CivicationDailyMailBuilder?.inspect?.()?.runtime;
    if (runtime?.role_scope !== "ekspeditor" || runtime.calendar_day !== clock.dayIndex) return null;
    const row = runtime.items?.find(candidate => candidate.phase === "forenoon" && isLinked(candidate.event));
    if (!row || row.suppressed_duplicate === true) return null;
    return row;
  }

  function currentChoiceSet(row) {
    const action = W.CivicationNextActionSelector?.getCurrent?.();
    return row?.status === "delivered" && action?.id === row.event.id && action.isAnswerable === true
      && W.CivicationCalendar?.getPhase?.() === row.phase ? row.event.choices : [];
  }

  // Use both records: an optimistic queue write alone isn't a receipt. No
  // awards, follow-up insertion or gameplay effects are replayed by Min dag.
  function receipt(row) {
    if (row?.status !== "answered" || !row.answered_at || !isLinked(row.event)) return null;
    const envelope = W.CivicationMailEngine?.getMail?.(row.event.id);
    const choice = row.event.choices.find(option => option.id === row.choice_id);
    if (!choice || envelope?.resolved !== true || envelope.answeredChoiceId !== choice.id
        || envelope.event?.id !== row.event.id) return null;
    return { id: row.event.id, subject: row.event.subject,
      choiceId: choice.id, label: choice.label, feedback: choice.feedback };
  }

  function currentFollowUp(state) {
    if (state?.rolle !== "ekspeditor" || state.dag !== 1
        || !state.arkiv?.some(entry => entry.sceneId === SCENE && entry.canonicalMailId === MAIL)) return null;
    const id = W.CivicationNextActionSelector?.getCurrent?.()?.id;
    if (!FOLLOW_UPS.has(id)) return null;
    const mail = W.CivicationMailEngine?.getMail?.(id);
    if (mail?.status !== "pending" || mail?.event?.id !== id) return null;
    let cause = mail.event._triggered_by;
    const seen = new Set([id]);
    while (FOLLOW_UPS.has(cause) && !seen.has(cause)) {
      seen.add(cause);
      cause = W.CivicationMailEngine?.getMail?.(cause)?.event?._triggered_by;
    }
    return cause === MAIL ? { subject: mail.event.subject } : null;
  }

  function recordReceipt(state, scene, answer) {
    if (!answer || state.spilteScener.includes(scene.id)) return false;
    state.spilteScener.push(scene.id);
    const thread = state.threadState[scene.threadId];
    if (thread) thread.lastSceneId = scene.id;
    state.arkiv.push({
      dag: state.dag, livsdag: state.livsdag || state.dag, rolle: state.rolle, fase: state.fase,
      sceneId: scene.id, sceneTittel: answer.subject || scene.tittel, threadId: scene.threadId,
      valgId: answer.choiceId, valgTekst: answer.label, konsekvensTekst: answer.feedback,
      canonicalMailId: answer.id
    });
    return true;
  }

  W.CivicationSharedPriceCase = {
    sceneId: SCENE, isLinked, preparePlannedEvent, useSupplementalMail, choiceAvailable, choiceAvailableForMail, findCase,
    currentChoiceSet, currentFollowUp, receipt, recordReceipt
  };
})(window);
