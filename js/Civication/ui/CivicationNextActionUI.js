// ============================================================
// CIVICATION NEXT ACTION UI
// Hensikt:
// - Eneste aktive svarflate i Civication. Her — og bare her — vises
//   svaralternativene for den aktive fasemailen.
// - Leser CivicationNextActionSelector.getCurrent() slik at saken som vises
//   er nøyaktig den samme som Dagens fase peker på.
// - Dagens fase, Innboks og WorkdayPanel åpner denne flaten i stedet for å
//   rendre egne svarvalg.
// ============================================================

(function () {
  "use strict";

  const MODAL_ID = "civiNextActionModal";
  const BODY_ID = "civiNextActionModalBody";
  // Keep this fail-closed scope available even when the lazy runtime fails.
  const EXPLICIT_ART_HISTORY_ROLES = new Set([
    "kunst_kuratering_og_program", "kunst_konservering_og_samling",
    "kunst_utstillingsproduksjon", "kunst_kunstnerisk_ledelse",
    "kunst_museumsledelse", "kunst_publikum_og_formidling"
  ]);

  // Module-scope references so render/open/close never depend on getElementById re-parsing
  // string innerHTML — keeps the surface testable with lightweight DOM mocks.
  let modalEl = null;
  let bodyEl = null;
  let answerInFlight = false;
  let dayAdvanceInFlight = false;
  let pendingRefresh = false;
  let answerDebugContext = null;
  let lastAnswerOutcome = null;
  let queuedUpdateFrame = 0;
  let roleMailPersonState = { mailId: "", personId: "", questionId: "" };

  function perfMark(name) {
    try { if (window.DEBUG && window.performance?.mark) window.performance.mark(name); } catch (_e) {}
  }

  function perfMeasureAnswer() {
    if (!window.DEBUG) return;
    try {
      const marks = [
        "civi-answer-click",
        "civi-answer-after-answerMail",
        "civi-answer-after-markAnswered",
        "civi-answer-after-advanceUntilNextRealAction",
        "civi-answer-after-render"
      ];
      console.debug("[CivicationNextActionUI] answer perf", marks.map(function (name) {
        const entries = window.performance?.getEntriesByName?.(name) || [];
        const last = entries[entries.length - 1];
        return { name, startTime: last ? Math.round(last.startTime) : null };
      }));
    } catch (_e) {}
  }


  function norm(value) {
    return String(value ?? "").trim();
  }

  function getActiveRole() {
    try { return window.CivicationState?.getActivePosition?.() || null; } catch (_e) { return null; }
  }

  function slugify(value) {
    return norm(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function resolveRoleScope(active) {
    const resolver = window.CivicationCareerRoleResolver?.resolveCareerRoleScope;
    if (typeof resolver === "function") {
      const resolved = norm(resolver(active));
      if (resolved && resolved !== "unknown") return resolved;
    }
    return slugify(active?.role_key || active?.title || "");
  }

  function getInboxSummary() {
    let inbox = [];
    try { inbox = window.CivicationMailEngine?.getInbox?.() || window.CivicationState?.getInbox?.() || []; } catch (_e) { inbox = []; }
    return (Array.isArray(inbox) ? inbox : []).map(function (item) {
      const ev = item?.event || item || {};
      return {
        id: norm(item?.id || ev?.id || ev?.mail_key),
        subject: norm(ev?.subject || ev?.title || ev?.kind),
        status: norm(item?.status || ev?.status),
        choiceCount: Array.isArray(ev?.choices) ? ev.choices.length : 0,
        source_type: norm(ev?.source_type),
        mail_type: norm(ev?.mail_type || ev?.type || ev?.kind),
        phase: norm(ev?.phase || ev?.phase_tag)
      };
    });
  }

  function getDayEndSummary() {
    try { return window.CivicationDayProgression?.getDayEndSummary?.() || null; } catch (_e) { return null; }
  }

  function runtimeNeedsRebuild(builderInspection, active) {
    const runtime = builderInspection?.runtime || null;
    const roleScope = resolveRoleScope(active);
    if (!runtime) return { needsRebuild: true, forceNew: false, reason: "missing_runtime" };
    if (norm(runtime.role_scope) !== roleScope) return { needsRebuild: true, forceNew: true, reason: "wrong_role_scope" };
    if (!Array.isArray(runtime.items) || runtime.items.length === 0) return { needsRebuild: true, forceNew: true, reason: "empty_runtime_items" };

    const statuses = runtime.items.map(function (row) { return norm(row?.status).toLowerCase(); });
    const allAnswered = statuses.length > 0 && statuses.every(function (status) { return status === "answered" || status === "resolved" || status === "closed"; });
    const hasDayEndSummary = runtime.items.some(function (row) {
      const ev = row?.event || {};
      const phase = norm(row?.phase || ev?.phase_tag || ev?.daily_mail_meta?.phase).toLowerCase();
      const type = norm(ev?.mail_type || ev?.type || row?.mail_type).toLowerCase();
      const status = norm(row?.status).toLowerCase();
      return (phase === "day_end" || type === "day_end") && (status === "delivered" || status === "pending" || status === "open" || status === "answered") && (getDayEndSummary() || norm(ev?.summary || ev?.subject));
    });
    if (allAnswered && !hasDayEndSummary) return { needsRebuild: true, forceNew: true, reason: "day_complete_without_day_end_summary" };
    return { needsRebuild: false, forceNew: false, reason: "runtime_ok" };
  }

  let lastNoActionDebug = null;

  function collectRecoveryDebug(reason, extra) {
    const active = getActiveRole();
    const detail = {
      reason: reason || "no_current_action",
      activeRole: active,
      resolvedRoleScope: active ? resolveRoleScope(active) : "",
      currentPhase: norm(window.CivicationCalendar?.getPhase?.()),
      dayProgression: null,
      dailyMailBuilder: null,
      inboxSummary: getInboxSummary(),
      extra: extra || null
    };
    try { detail.dayProgression = window.CivicationDayProgression?.inspect?.() || null; } catch (e) { detail.dayProgression = { error: String(e?.message || e) }; }
    try { detail.dailyMailBuilder = window.CivicationDailyMailBuilder?.inspect?.() || null; } catch (e) { detail.dailyMailBuilder = { error: String(e?.message || e) }; }
    lastNoActionDebug = detail;
    if (window.DEBUG) console.warn("[CivicationNextActionUI] recovery failed", detail);
    return detail;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function getSelector() {
    return window.CivicationNextActionSelector || null;
  }

  function getCurrentAction() {
    const selector = getSelector();
    if (!selector || typeof selector.getCurrent !== "function") return null;
    try {
      const action = selector.getCurrent() || null;
      if (!action) return null;
      const scope = resolveRoleScope(getActiveRole());
      const runtime = window.CivicationDailyMailBuilder?.inspect?.()?.runtime;
      if (String(action.source || "").startsWith("day_phase") && runtime?.role_scope && runtime.role_scope !== scope) return null;
      const event = window.CivicationMailEngine?.getMail?.(action.id)?.event;
      const eventScope = event?.role_scope || event?.role_model_meta?.role_scope;
      const jobEvent = window.CivicationEventChannels?.getMessageChannel?.(event) === "job"
        || event?.mail_class === "daily_workday" || event?.workday_related === true;
      if (jobEvent && eventScope && eventScope !== scope) return null;
      return action;
    } catch (_e) {
      return null;
    }
  }

  // In Civication, the active day-mail is rendered inside the existing inbox.
  // The historical standalone modal is only a compatibility fallback for pages
  // that do not have the Civication inbox (e.g. profile/test harnesses).
  function ensureModal() {
    if (modalEl && modalEl.isConnected !== false) return modalEl;
    const existing = document.getElementById(MODAL_ID);
    if (existing) {
      modalEl = existing;
      bodyEl = document.getElementById(BODY_ID) || existing;
      return modalEl;
    }
    const inboxSection = document.getElementById("civiInboxSection");
    // The mini-section popup moves its body out of the original section;
    // locate it through the inbox element when the popup is already open.
    const inboxContainer = document.getElementById("civiInbox")?.closest?.(".civi-section-body")
      || inboxSection?.querySelector?.(".civi-section-body") || inboxSection;
    if (inboxContainer) {
      const section = document.createElement("section");
      section.id = MODAL_ID;
      section.className = "civi-inbox-active-action";
      section.setAttribute("aria-hidden", "true");
      section.setAttribute("aria-label", "Aktuell melding");
      section.hidden = true;
      section.innerHTML = '<h3 class="civi-inbox-active-heading">Aktuell melding</h3>';
      const body = document.createElement("div");
      body.id = BODY_ID;
      body.className = "civi-inbox-active-body";
      section.appendChild(body);
      inboxContainer.insertBefore(section, inboxContainer.firstChild);
      modalEl = section;
      bodyEl = body;
      bindDelegation(section);
      return section;
    }
    if (!document.body) return null;

    const modal = document.createElement("div");
    modal.id = MODAL_ID;
    modal.className = "civi-modal";
    modal.setAttribute("aria-hidden", "true");

    const backdrop = document.createElement("div");
    backdrop.className = "civi-modal-backdrop";
    backdrop.setAttribute("data-civi-next-action-close", "1");

    const card = document.createElement("div");
    card.className = "civi-modal-card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    card.innerHTML = ""
      + "<div class=\"civi-modal-head\">"
      + "<div>"
      + "<div class=\"civi-task-kicker\">Melding</div>"
      + "<h2 id=\"civiNextActionModalTitle\">Melding</h2>"
      + "</div>"
      + "<button class=\"civi-modal-close\" type=\"button\" data-civi-next-action-close=\"1\" aria-label=\"Lukk\">×</button>"
      + "</div>";

    const body = document.createElement("div");
    body.className = "civi-modal-body";
    body.id = BODY_ID;

    card.appendChild(body);
    modal.appendChild(backdrop);
    modal.appendChild(card);
    document.body.appendChild(modal);

    modalEl = modal;
    bodyEl = body;
    bindDelegation(modal);
    return modal;
  }

  function metaLine(action) {
    const sender = norm(findInboxEventById(norm(action.id))?.from);
    const parts = (window.DEBUG
      ? [action.phaseLabel || action.phase, action.mail_type, action.slot, action.status]
      : [action.phaseLabel, sender ? "Fra " + sender : ""])
      .map(function (part) { return String(part || "").trim(); })
      .filter(Boolean);
    if (!parts.length) return "";
    return "<div class=\"civi-next-action-meta muted\">" + parts.map(escapeHtml).join(" · ") + "</div>";
  }

  function findInboxEventById(mailId) {
    const inbox = window.CivicationMailEngine?.getInbox?.() || window.CivicationState?.getInbox?.() || [];
    const item = Array.isArray(inbox)
      ? inbox.find(function (row) {
        const ev = row?.event || row || {};
        return String(row?.id || ev?.id || "").trim() === mailId || String(ev?.id || "").trim() === mailId;
      })
      : null;
    return item?.event || item || null;
  }

  function roleMetaText(item) {
    if (typeof item === "string") return norm(item);
    return norm(item?.label || item?.title || item?.name || item?.description || item?.text || item?.id);
  }

  function roleMetaTexts(items, limit) {
    return (Array.isArray(items) ? items : [])
      .map(roleMetaText)
      .filter(Boolean)
      .slice(0, Number(limit) || 2);
  }

  // Personer er alltid hentet fra den konkrete rollemailens role_model_meta.
  // Ingen global people_collected-liste brukes som samtaleinngang her.
  function getRoleMailHistoryPeople(mailId) {
    const ev = findInboxEventById(norm(mailId)) || {};
    // Persisted mail from before the explicit cutover has no reviewed binding.
    // Keep it answerable, but never show its former category-only person list.
    const category = norm(ev.category || ev.role_model_meta?.category);
    const roleScope = norm(ev.role_scope || ev.role_model_meta?.role_scope);
    const explicit = category === "kunst" && EXPLICIT_ART_HISTORY_ROLES.has(roleScope);
    if (explicit && ev.role_model_meta?.history_people_relevance?.status !== "linked") return [];
    const collected = explicit ? new Set(window.CivicationHistoryPeopleBridge?.getCollectedIds?.() || []) : null;
    const people = ev?.role_model_meta?.history_people;
    return (Array.isArray(people) ? people : [])
      .map(function (person) {
        return {
          id: norm(person?.id),
          name: norm(person?.name),
          category: norm(person?.category),
          description: norm(person?.description || person?.desc),
          place_id: norm(person?.place_id || person?.placeId) || null,
          year: Number.isFinite(Number(person?.year)) ? Number(person.year) : null,
          image: norm(person?.image) || null,
          relevance: person?.relevance || null
        };
      })
      .filter(function (person) { return person.id && person.name && (!collected || collected.has(person.id)); })
      .slice(0, 3);
  }

  function findRoleMailHistoryPerson(mailId, personId) {
    const pid = norm(personId);
    if (!pid) return null;
    return getRoleMailHistoryPeople(mailId).find(function (person) { return person.id === pid; }) || null;
  }

  function roleMailSituationText(ev) {
    if (Array.isArray(ev?.situation)) {
      const joined = ev.situation.map(norm).filter(Boolean).join(" ");
      if (joined) return joined;
    }
    return norm(ev?.situation || ev?.body || ev?.summary || ev?.message);
  }

  // Bygger et deterministisk faglig svar av eksisterende rolle-/mailmetadata.
  // Personen brukes som historisk perspektivanker; teksten utgir seg ikke for
  // å være et autentisk sitat fra den historiske personen.
  function buildRoleMailHistoryPersonAnswer(mailId, personId, questionId) {
    const mid = norm(mailId);
    const person = findRoleMailHistoryPerson(mid, personId);
    if (!person) return null;

    const ev = findInboxEventById(mid) || {};
    const meta = ev.role_model_meta || {};
    const task = window.CivicationTaskEngine?.getTaskByMailId?.(mid) || null;
    const payload = ev.task_payload || task?.task_payload || {};
    const subject = norm(ev.subject || ev.title || "denne oppgaven");
    const roleTitle = norm(meta.title || getActiveRole()?.title || "rollen");
    const expected = norm(task?.task_payload?.expected_output || payload.expected_output);
    const domain = norm(ev.task_domain || task?.kind || ev.task_kind);
    const situation = roleMailSituationText(ev);
    const professional = roleMetaTexts(meta.professional_description, 2);
    const competence = roleMetaTexts(meta.selected_competence_axes, 2);
    const dilemmas = roleMetaTexts(meta.selected_ideal_type_problems, 2);
    const connections = roleMetaTexts(meta.people_connections, 2);
    const qid = ["task", "role", "dilemma"].includes(norm(questionId)) ? norm(questionId) : "task";

    let answer = "";
    if (qid === "role") {
      const roleParts = [];
      if (professional.length) roleParts.push(professional.join(" "));
      if (competence.length) roleParts.push("Her trener du særlig: " + competence.join("; ") + ".");
      if (connections.length) roleParts.push("Rollen er også knyttet til: " + connections.join(", ") + ".");
      answer = "I rollen «" + roleTitle + "» er dette en del av arbeidslivet bak mailen. "
        + (roleParts.join(" ") || "Se på hva situasjonen krever av ansvar, vurdering og faglig skjønn.");
    } else if (qid === "dilemma") {
      answer = dilemmas.length
        ? "Det sentrale dilemmaet i denne rollen kan leses gjennom: " + dilemmas.join("; ") + ". Se hvordan valget ditt i «" + subject + "» treffer disse spenningene."
        : "Se etter spenningen mellom det oppgaven ber deg levere, hvem som berøres, og hvilket ansvar rollen faktisk gir deg i «" + subject + "».";
    } else {
      const taskParts = [];
      if (expected) taskParts.push("Forventet leveranse er: " + expected + ".");
      else if (situation) taskParts.push(situation);
      if (domain) taskParts.push("Arbeidstype: " + domain + ".");
      if (competence.length) taskParts.push("Det viktigste å legge merke til faglig er " + competence.join(" og ") + ".");
      answer = "I «" + subject + "» bør du først forstå hva jobben faktisk krever. "
        + (taskParts.join(" ") || "Les situasjonen som en konkret del av rolleutøvelsen, ikke bare som et svarvalg.");
    }

    const relevance = person.relevance;
    if (relevance?.reason && relevance?.question) {
      const claims = (Array.isArray(relevance.evidence) ? relevance.evidence : []).map(item => norm(item?.claim)).filter(Boolean);
      answer += " Historisk eksempel: " + claims.join(" ") + " " + norm(relevance.reason) + " Spørsmål til saken: " + norm(relevance.question);
    }

    return {
      mailId: mid,
      personId: person.id,
      personName: person.name,
      questionId: qid,
      personContext: person.description,
      evidence: Array.isArray(relevance?.evidence) ? relevance.evidence : [],
      answer: answer
    };
  }

  function historyPeopleSection(action) {
    const mailId = norm(action?.id);
    if (!mailId) return "";
    const people = getRoleMailHistoryPeople(mailId);
    if (!people.length) return "";

    if (roleMailPersonState.mailId && roleMailPersonState.mailId !== mailId) {
      roleMailPersonState = { mailId: "", personId: "", questionId: "" };
    }

    const buttons = people.map(function (person) {
      return "<button class=\"civi-btn secondary\" type=\"button\" data-civi-role-person=\"1\" data-mail-id=\""
        + escapeHtml(mailId) + "\" data-person-id=\"" + escapeHtml(person.id) + "\">Snakk med "
        + escapeHtml(person.name) + "</button>";
    }).join(" ");

    let conversation = "";
    if (roleMailPersonState.mailId === mailId && roleMailPersonState.personId) {
      const person = findRoleMailHistoryPerson(mailId, roleMailPersonState.personId);
      if (person) {
        const questionId = roleMailPersonState.questionId || "task";
        const result = buildRoleMailHistoryPersonAnswer(mailId, person.id, questionId);
        const personMeta = [person.category, person.year].filter(Boolean).join(" · ");
        const questionButtons = [
          ["task", "Hva betyr oppgaven?"],
          ["role", "Hva må jeg forstå om rollen?"],
          ["dilemma", "Hvor ligger dilemmaet?"]
        ].map(function (entry) {
          const selected = entry[0] === questionId ? " aria-pressed=\"true\"" : "";
          return "<button class=\"civi-btn secondary\" type=\"button\" data-civi-role-person-question=\""
            + entry[0] + "\" data-mail-id=\"" + escapeHtml(mailId) + "\" data-person-id=\""
            + escapeHtml(person.id) + "\"" + selected + ">" + entry[1] + "</button>";
        }).join(" ");

        conversation = "<div class=\"civi-next-action-task-sheet\" data-civi-role-person-conversation=\""
          + escapeHtml(person.id) + "\">"
          + "<div class=\"civi-task-kicker\">Samtale med " + escapeHtml(person.name) + "</div>"
          + (personMeta ? "<div class=\"civi-next-action-meta muted\">" + escapeHtml(personMeta) + "</div>" : "")
          + (person.description ? "<p>" + escapeHtml(person.description) + "</p>" : "")
          + "<p class=\"muted\">Dette perspektivet hører til denne rollemailen og utdyper oppgaven; det er ikke et historisk sitat.</p>"
          + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Spørsmål til rolleperspektivet\">" + questionButtons + "</div>"
          + (result?.answer ? "<div class=\"civi-task-box\" style=\"margin-top:8px;\"><div class=\"civi-task-kicker\">Perspektiv på oppgaven</div><div>" + escapeHtml(result.answer) + "</div></div>" : "")
          + historyPeopleEvidenceHtml(result?.evidence)
          + "</div>";
      }
    }

    return "<section class=\"civi-next-action-role-people\" style=\"margin:10px 0;\">"
      + "<div class=\"civi-next-action-meta muted\">Personer fra History Go som er relevante for denne rollen:</div>"
      + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Rolleperspektiver\">" + buttons + "</div>"
      + conversation
      + "</section>";
  }

  function historyPeopleEvidenceHtml(evidence) {
    return (Array.isArray(evidence) ? evidence : []).map(function (item) {
      const links = (Array.isArray(item?.sources) ? item.sources : []).filter(source => /^https:\/\//.test(norm(source?.url)));
      return "<p class=\"muted\">" + escapeHtml(item?.application_limit || "") + "</p>"
        + (links.length ? "<p>Kilde: " + links.map(source => "<a href=\"" + escapeHtml(source.url) + "\" target=\"_blank\" rel=\"noopener noreferrer\">" + escapeHtml(source.title || source.id) + "</a>").join(" · ") + "</p>" : "");
    }).join("");
  }

  function bodyLines(action) {
    const lines = Array.isArray(action.situation) && action.situation.length
      ? action.situation
      : [action.body || action.summary || ""];
    return lines
      .map(function (line) { return String(line || "").trim(); })
      .filter(Boolean)
      .slice(0, 6);
  }

  function isQueuedAction(action) {
    return action?.isQueued === true || String(action?.status || "").trim().toLowerCase() === "queued";
  }

  function isAnswerableAction(action) {
    if (!action) return false;
    if (action.canAdvancePhase) return false;
    if (action.isAnswerable === true) return true;
    const status = String(action.status || "").trim().toLowerCase();
    return status === "delivered" || status === "pending" || status === "open";
  }

  function dispatchNextActionUpdates() {
    if (queuedUpdateFrame) return;
    const flush = function () {
      queuedUpdateFrame = 0;
      ["civi:inboxChanged", "civi:dayPhaseChanged", "updateProfile"].forEach(function (eventName) {
        if (answerDebugContext) answerDebugContext.dispatchCount += 1;
        try { window.dispatchEvent(new Event(eventName)); } catch (_e) {}
      });
    };
    if (typeof window.requestAnimationFrame === "function") {
      queuedUpdateFrame = window.requestAnimationFrame(flush);
    } else {
      queuedUpdateFrame = 1;
      setTimeout(flush, 0);
    }
  }

  function disableAnswerButtons() {
    if (!modalEl || typeof modalEl.querySelectorAll !== "function") return;
    modalEl.querySelectorAll("[data-civi-next-action-answer]").forEach(function (button) {
      button.disabled = true;
      button.setAttribute("aria-disabled", "true");
    });
  }

  function notifyFailure(message, detail) {
    if (window.DEBUG) console.warn("[CivicationNextActionUI] " + message, detail || "");
    try { window.showToast?.(message); } catch (_e) {}
  }

  // Hvilken task-gate som viser oppgavearket sitt inline (én om gangen).
  let expandedTaskGateId = "";

  function buildTaskGateSheetHtml(action, mailId) {
    const ev = findInboxEventById(mailId) || {};
    const task = window.CivicationTaskEngine?.getTaskByMailId?.(mailId) || null;
    const payload = ev.task_payload || {};
    const expected = String(task?.task_payload?.expected_output || payload.expected_output || "").trim();
    const minutes = Number(task?.durationMinutes || ev.work_minutes || ev.duration_minutes || 0);
    const domain = String(ev.task_domain || task?.kind || "").trim();

    const facts = []
      .concat(expected ? ["<div class=\"civi-task-box\"><div class=\"civi-task-kicker\">Forventet leveranse</div><div>" + escapeHtml(expected) + "</div></div>"] : [])
      .concat(minutes ? ["<div class=\"civi-task-box\"><div class=\"civi-task-kicker\">Arbeidstid</div><div>" + escapeHtml(String(minutes)) + " min</div></div>"] : [])
      .concat(domain ? ["<div class=\"civi-task-box\"><div class=\"civi-task-kicker\">Arbeidstype</div><div>" + escapeHtml(domain) + "</div></div>"] : [])
      .join("");

    const choices = resolveActionChoices(action);
    const deliveryButtons = choices.length
      ? choices.map(function (choice) {
        const choiceId = String(choice?.id || "").trim();
        if (!choiceId) return "";
        return "<button class=\"civi-btn\" type=\"button\" data-civi-next-action-answer=\"1\" data-mail-id=\""
          + escapeHtml(mailId) + "\" data-choice-id=\"" + escapeHtml(choiceId) + "\">"
          + escapeHtml(choice?.label || choiceId) + "</button>";
      }).join("")
      : "<button class=\"civi-btn\" type=\"button\" data-civi-next-action-answer=\"1\" data-mail-id=\"" + escapeHtml(mailId) + "\" data-choice-id=\"\">Lever oppgaven</button>";

    return ""
      + "<div class=\"civi-next-action-task-sheet\">"
      + facts
      + "<p class=\"civi-next-action-sub muted\">Velg hvordan du leverer. Leveransen fullfører oppgaven og åpner resten av dagen.</p>"
      + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Lever oppgaven\">" + deliveryButtons + "</div>"
      + "</div>";
  }

  // Some role packs lack a real workday task for the program's task_gate
  // slot. The day builder then provides an ordinary generated phase decision
  // (mail_type=phase), not a TaskEngine task. It still requires a genuine
  // player choice, but must not be presented as a phantom task gate.
  function generatedPhaseDecisionInTaskSlot(action) {
    if (!action || action.source !== "day_phase" || action.slot !== "task_gate"
        || action.mail_type !== "phase" || action.taskId) return null;
    const runtime = window.CivicationDailyMailBuilder?.inspect?.()?.runtime;
    const row = Array.isArray(runtime?.items)
      ? runtime.items.find(function (item) { return String(item?.event?.id || "") === String(action.id || ""); })
      : null;
    if (!row || row?.event?.source_type !== "daily_generated"
        || row?.event?.mail_type !== "phase"
        || row?.event?.task_id || row?.event?.task_payload
        || window.CivicationTaskEngine?.getTaskByMailId?.(action.id)) return null;
    return row;
  }

  function currentMealContextHtml(action) {
    if (isQueuedAction(action) || !isAnswerableAction(action)) return "";
    const ev = findInboxEventById(String(action.id || ""));
    if (ev?.source_type !== "daily_private_phase") return "";
    // Only meal decisions, not unrelated conversations in a meal phase.
    const meals = {
      private_morning_frokost_004: "breakfast",
      private_lunch_mat_001: "lunch",
      private_lunch_okonomi_profile_003: "lunch",
      private_dinner_mat_001: "dinner",
      private_dinner_okonomi_profile_002: "dinner",
      private_dinner_ro_profile_003: "dinner"
    };
    const meal = meals[ev.source_mail_id];
    if (!meal) return "";
    let info;
    try { info = window.CivicationMealPlan?.getCurrentMealContext?.(meal); }
    catch { return ""; }
    if (!info) return "";
    const notes = [];
    const kr = amount => new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 2 }).format(amount / 100) + " kr";
    if (info.kind === "restaurant") {
      notes.push("Planlagt: " + info.name + " hos " + info.restaurantName + ".");
      const prefix = info.priceKind === "from" || info.priceKind === "multiple" ? "Fra " : "";
      notes.push(info.totalMinor === null ? "Pris ikke oppgitt."
        : prefix + kr(info.totalMinor) + " for planlagte porsjoner"
          + (info.priceKind === "unspecified" ? " (pristype ukjent)." : "."));
      if (info.paid) notes.push("Allerede betalt i spillet.");
      if (info.nokActive && info.balanceMinor !== null) notes.push("Kronekonto: " + kr(info.balanceMinor) + ".");
      if (info.insufficientFunds) notes.push("Oppgitt pris overstiger saldoen.");
      if (info.remainingMinor !== null && info.remainingMinor < 0) notes.push("Restaurantplanen er over ukesbudsjettet.");
    } else if (info.kind === "home") {
      notes.push("Planlagt hjemme: " + info.name + ". Ingredienser og pris må kontrolleres i matplanen.");
    } else notes.push("Du har ikke planlagt dette måltidet.");
    notes.push("Planlegging og fortellingssvar er ikke et kjøp.");
    return '<section aria-label="Dagens matplan" class="civi-next-action-sub">'
      + '<strong>' + escapeHtml(info.mealLabel + " i matplanen") + '</strong><p>'
      + escapeHtml(notes.join(" ")) + '</p>'
      + '<p class="muted">Se Kommers for matplan, handleliste og restaurantvalg.</p></section>';
  }

  function activityForecastHtml(mailId, choiceId) {
    const forecast = /** @type {any} */ (window.CivicationSpatialDayBridge)?.previewActivityTime?.(mailId, choiceId);
    if (!forecast) return "";
    const label = minute => String(Math.floor(minute / 60)).padStart(2, "0")
      + "." + String(minute % 60).padStart(2, "0");
    const end = forecast.crossesMidnight
      ? "Varigheten rekker forbi dagslutt."
      : "Beregnet ferdig kl. " + label(forecast.end) + ", før eventuelt faseskifte.";
    const notes = [end];
    if (forecast.crossesPhase && !forecast.crossesMidnight) notes.push("Aktiviteten når neste fase.");
    const appointment = forecast.appointment;
    if (appointment) {
      const place = appointment.placeName + " (senest kl. " + label(appointment.deadline) + ")";
      if (appointment.travelMinutes === 0) {
        notes.push("Registrert framme ved " + place + ".");
      } else if (appointment.travelMinutes !== null) {
        notes.push("Til " + place + ": ca. " + appointment.travelMinutes
          + " min til fots herfra.");
        if (appointment.latestDeparture >= 0) {
          notes.push("Beregnet seneste avreise kl. " + label(appointment.latestDeparture) + ".");
        }
      } else {
        notes.push("Avtale ved " + place + ". Reisetid er ikke tilgjengelig.");
      }
      if (appointment.conflict || appointment.phaseConflict) {
        notes.push("Kan kollidere med avtalen, inkludert reise eller faseskifte.");
      }
    }
    const playerMeet = /** @type {any} */ (window).CivicationPlayerMeetForecast;
    const direct = !forecast.crossesMidnight && playerMeet?.leisureArrivalWarning?.(forecast.end);
    if (direct) {
      const starts = "Spillavtale kl. " + label(direct.startMinute) + ": ";
      notes.push(starts + (direct.arrivalMinute === forecast.end
        ? "valget varer til kl. " + label(forecast.end) + "."
        : "beregnet framme kl. " + label(direct.arrivalMinute) + ", selv om du går straks etterpå."));
    }
    if (!forecast.crossesMidnight) {
      const departure = playerMeet?.departureBeforePhase?.(forecast.end);
      if (departure) {
        notes.push("Spillavtale kl. " + label(departure.startMinute) +
          ": går du straks etterpå, er beregnet ankomst kl. " + label(departure.arrivalMinute) + ".");
      }
    }
    return '<small class="civi-next-action-sub" data-civi-activity-forecast>'
      + escapeHtml(notes.join(" ")) + '</small>';
  }

  function awaitingAnswerEngine(mailId) {
    return window.CivicationMailEngine?.isAnswerEngineReady?.(mailId) === false;
  }

  function answerLoadingHtml() {
    return '<p class="civi-next-action-sub muted" role="status">Gjør klar svaret …</p>';
  }

  function buildChoicesHtml(action) {
    const mailId = String(action.id || "");
    if (action.isStoryCheckpoint) {
      return '<div class="civi-next-action-choices"><button class="civi-btn primary" type="button" data-civi-next-action-story>Til Min dag</button></div>';
    }
    if (isQueuedAction(action)) {
      return ""
        + "<p class=\"civi-next-action-sub muted\">Saken er klar, men må åpnes i innboksen før den kan besvares.</p>"
        + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Åpne handling\">"
        + "<button class=\"civi-btn\" type=\"button\" data-civi-next-action-open-queued=\"1\" data-mail-id=\"" + escapeHtml(mailId) + "\">Åpne saken</button>"
        + "</div>";
    }

    if (action.isTaskGate && !generatedPhaseDecisionInTaskSlot(action)) {
      if (expandedTaskGateId === mailId) {
        if (awaitingAnswerEngine(mailId)) return answerLoadingHtml();
        return ""
          + "<p class=\"civi-next-action-sub muted\">Oppgave som må gjøres før du kan gå videre.</p>"
          + buildTaskGateSheetHtml(action, mailId);
      }
      return ""
        + "<p class=\"civi-next-action-sub muted\">Oppgave som må gjøres før du kan gå videre.</p>"
        + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Oppgave\">"
        + "<button class=\"civi-btn\" type=\"button\" data-civi-next-action-task=\"" + escapeHtml(mailId) + "\">Gjør oppgave</button>"
        + "</div>";
    }

    if (action.canAdvancePhase) {
      if (action.canStartNewDay !== true) return "";
      return ""
        + "<p class=\"civi-next-action-sub muted\">Dagen er ferdig. Du kan starte en ny dag.</p>"
        + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Fasehandling\">"
        + "<button class=\"civi-btn\" type=\"button\" data-civi-next-action-advance=\"1\">Start ny dag</button>"
        + "</div>";
    }

    if (!isAnswerableAction(action)) {
      const info = '<p class="civi-next-action-sub muted">Dette er en beskjed eller statusmelding som ikke krever svar.</p>';
      // Closing an embedded card would not dismiss its source event. Avoid
      // a misleading OK button that leaves the same message on screen.
      if (document.getElementById(MODAL_ID)?.classList?.contains("civi-inbox-active-action")) return info;
      return info
        + '<div class="civi-next-action-choices" role="group" aria-label="Lukk melding">'
        + '<button class="civi-btn secondary" type="button" data-civi-next-action-close="1">OK</button>'
        + "</div>";
    }

    // A delivered day-end summary is intentionally read-only. It must be
    // acknowledged through the real queue before "Start ny dag" appears;
    // treating its empty choices as a broken mail traps players on day 8.
    // All other answerable mails without choices still fail closed.
    if (action.source === "day_phase" && action.phase === "day_end"
        && ["day_summary", "score_summary", "role_progress_summary", "sleep_or_recovery", "carryover"].includes(action.slot) && action.status === "delivered"
        && !action.isTaskGate && !resolveActionChoices(action).length) {
      return ""
        + '<p class="civi-next-action-sub muted">Dagens oppsummering er klar. Les den før du avslutter dagen.</p>'
        + '<div class="civi-next-action-choices" role="group" aria-label="Dagsoppsummering">'
        + '<button class="civi-btn" type="button" data-civi-next-action-acknowledge="1" data-mail-id="' + escapeHtml(mailId) + '">Lest oppsummeringen</button>'
        + '</div>';
    }

    if (action.slot === "go_to_work" && window.CivicationDayFlow?.workplaceArrivalPending?.()) {
      return '<p>Du må komme fram til arbeidsstedet før vakta starter.</p>'
        + '<button type="button" class="civi-btn" data-civi-museum-commute>Gå til arbeidsstedet</button>';
    }
    if (action.slot === "go_to_work" && window.CivicationDayFlow?.mappedWorkplace?.()
        && typeof window.HG_CiviEngine?.answer !== "function") {
      return '<p role="status">Gjør vakta klar …</p>';
    }
    // The saved queue can render before the day boot has an answer engine.
    // Keep the message readable and let the normal day-ready event reveal its choices.
    if (awaitingAnswerEngine(mailId)) return answerLoadingHtml();
    const choices = resolveActionChoices(action);
    if (!choices.length) {
      if (isAnswerableAction(action)) {
        notifyFailure("Handlingsmail mangler svaralternativer", action);
        return ""
          + "<p class=\"civi-next-action-sub muted\">Denne åpne saken mangler svaralternativer i aktiv runtime. Prøv å åpne innboksen på nytt.</p>"
          + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Svaralternativer\">"
          + "<button class=\"civi-btn secondary\" type=\"button\" data-civi-next-action-close=\"1\">Lukk</button>"
          + "</div>";
      }
      // Read-only message / automatic event: a single acknowledge button.
      return ""
        + "<p class=\"civi-next-action-sub muted\">Dette er en beskjed eller automatisk hendelse.</p>"
        + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Svaralternativer\">"
        + "<button class=\"civi-btn\" type=\"button\" data-civi-next-action-answer=\"1\" data-mail-id=\"" + escapeHtml(mailId) + "\" data-choice-id=\"\">OK</button>"
        + "</div>";
    }

    const spatial = /** @type {any} */ (window).CivicationSpatialDayBridge;
    const appointment = spatial?.getAppointmentForAction?.(mailId);
    return (appointment?.message
      ? '<p class="civi-next-action-sub" role="status">' + escapeHtml(appointment.message) + '</p>'
      : "")
      + "<div class=\"civi-next-action-choices\" role=\"group\" aria-label=\"Svaralternativer\">"
      + choices.map(function (choice) {
        const choiceId = String(choice?.id || "").trim();
        if (!choiceId) return "";
        if (appointment && (
          (choiceId === appointment.meetChoice && appointment.state !== "ready") ||
          (choiceId === appointment.lateChoice && appointment.state !== "late")
        )) return "";
        if (window.CivicationSharedPriceCase?.choiceAvailableForMail?.(mailId, choiceId) === false) {
          return '<button class="civi-btn" type="button" disabled>'
            + escapeHtml(choice?.label || choiceId) + ' · Krever 2 i praktisk mestring</button>';
        }
        const forecast = activityForecastHtml(mailId, choiceId);
        return "<button class=\"civi-btn\" type=\"button\" data-civi-next-action-answer=\"1\" data-mail-id=\""
          + escapeHtml(mailId) + "\" data-choice-id=\"" + escapeHtml(choiceId) + "\">"
          + escapeHtml(action.slot === "go_to_work" && window.CivicationDayFlow?.mappedWorkplace?.()
            ? (window.CivicationDayFlow?.shiftStartLabel?.() || "Start vakta") : (choice?.label || choiceId)) + (forecast ? "<br>" + forecast : "") + "</button>";
      }).join("")
      + "</div>";
  }

  function resolveActionChoices(action) {
    if (Array.isArray(action?.choices) && action.choices.length) return action.choices;
    const mailId = String(action?.id || "").trim();
    if (!mailId) return [];

    const inbox = window.CivicationMailEngine?.getInbox?.() || window.CivicationState?.getInbox?.() || [];
    const inboxItem = Array.isArray(inbox)
      ? inbox.find(function (item) {
        const ev = item?.event || item || {};
        return String(item?.id || ev?.id || ev?.mail_key || "").trim() === mailId;
      })
      : null;
    const inboxChoices = inboxItem?.event?.choices || inboxItem?.choices;
    if (Array.isArray(inboxChoices) && inboxChoices.length) {
      return inboxChoices.map(function (choice) {
        return {
          id: String(choice?.id || "").trim(),
          label: String(choice?.label || choice?.text || choice?.id || "").trim()
        };
      }).filter(function (choice) { return choice.id; });
    }
    return [];
  }

  // Rendering the same action repeatedly must not detach its live buttons.
  // Profile/day updates can arrive while a player is about to click.
  let lastRenderedBody = null;
  let lastRenderedMarkup = null;
  let queuedDeliveryInFlight = false;
  function setActionBodyMarkup(body, markup) {
    if (body === lastRenderedBody && markup === lastRenderedMarkup && body.isConnected) {
      const disabledQueued = body.querySelector?.("[data-civi-next-action-open-queued]:disabled");
      const disabledAnswer = body.querySelector?.("[data-civi-next-action-answer]:disabled");
      // Preserve the DOM while an action is actually pending. Once the
      // promise settles, unchanged markup is not proof that an old disabled
      // button is still usable: rebuild it so real retries remain possible.
      const queuedNeedsReset = !!disabledQueued && !queuedDeliveryInFlight;
      const answerNeedsReset = !!disabledAnswer && !answerInFlight;
      const advanceNeedsReset = !!body.querySelector?.("[data-civi-next-action-advance]:disabled") && !dayAdvanceInFlight;
      if (!queuedNeedsReset && !answerNeedsReset && !advanceNeedsReset) return;
    }
    body.innerHTML = markup;
    lastRenderedBody = body;
    lastRenderedMarkup = markup;
  }

  function renderInto(body) {
    const action = getCurrentAction();
    if (!action) {
      const active = /** @type {{ title?: string, role_key?: string }|null} */ (getActiveRole());
      if (active && lastNoActionDebug) {
        const roleScope = lastNoActionDebug.resolvedRoleScope || resolveRoleScope(active);
        setActionBodyMarkup(body, "<div class=\"civi-next-action-empty\" role=\"alert\">"
          + "<p><strong>Dagens hendelser kunne ikke hentes.</strong></p>"
          + "<p>Prøv igjen for å fortsette dagen. Tidligere valg er bevart.</p>"
          + (window.DEBUG ? "<details class=\"civi-next-action-debug-error\"><summary>Tekniske detaljer</summary><dl class=\"civi-debug-list\">"
          + "<dt>Rolle</dt><dd>" + escapeHtml(active.title || active.role_key || "Aktiv rolle") + "</dd>"
          + "<dt>role_scope</dt><dd>" + escapeHtml(roleScope) + "</dd>"
          + "<dt>Fase</dt><dd>" + escapeHtml(lastNoActionDebug.currentPhase || "ukjent") + "</dd>"
          + "<dt>Årsak</dt><dd>" + escapeHtml(lastNoActionDebug.reason || "no_current_action") + "</dd>"
          + "</dl></details>" : "")
          + "</div>"
          + "<div class=\"civi-next-action-choices\"><button class=\"civi-btn primary\" type=\"button\" data-civi-next-action-retry=\"1\">Hent dagens hendelser</button>"
          + "<button class=\"civi-btn secondary\" type=\"button\" data-civi-next-action-close=\"1\">Lukk</button></div>");
        return action;
      }
      setActionBodyMarkup(body, "<p class=\"civi-next-action-empty muted\">Ingen handling krever svar nå. Innboksen er ajour.</p>"
        + "<div class=\"civi-next-action-choices\"><button class=\"civi-btn secondary\" type=\"button\" data-civi-next-action-close=\"1\">Lukk</button></div>");
      return action;
    }

    lastNoActionDebug = null;

    if (expandedTaskGateId && String(action.id || "") !== expandedTaskGateId) {
      expandedTaskGateId = "";
    }

    // An unchanged queued mail must retain its live pointer target even if
    // asynchronous profile metadata refreshes in the surrounding inbox.
    const queuedButton = body.querySelector("[data-civi-next-action-open-queued]");
    if (isQueuedAction(action) && queuedButton
        && queuedButton.getAttribute("data-mail-id") === String(action.id || "")
        && (queuedDeliveryInFlight || !queuedButton.disabled)) {
      return action;
    }

    const lines = bodyLines(action);
    setActionBodyMarkup(body, ""
      + "<article class=\"civi-next-action-card\" data-mail-id=\"" + escapeHtml(action.id) + "\">"
      + "<h3 class=\"civi-next-action-subject\">" + escapeHtml(action.subject) + "</h3>"
      + metaLine(action)
      + historyPeopleSection(action)
      + (lines.length ? "<div class=\"civi-next-action-body\">" + lines.map(function (line) {
        return "<p>" + escapeHtml(line) + "</p>";
      }).join("") + "</div>" : "")
      + currentMealContextHtml(action)
      + (action.phase === "day_end" && action.slot === "day_summary" && !isQueuedAction(action)
        ? (window.CivicationSpatialDayBridge?.renderDayLeisureRecap?.() || "") : "")
      + buildChoicesHtml(action)
      + "</article>");
    return action;
  }

  function render() {
    const modal = ensureModal();
    if (!modal || !bodyEl) return false;
    if (answerDebugContext) answerDebugContext.renderCount += 1;
    const active = renderInto(bodyEl);
    if (modal.classList.contains("civi-inbox-active-action")) {
      modal.hidden = !active && !lastNoActionDebug;
      modal.setAttribute("aria-hidden", String(modal.hidden));
    }
    if (!answerInFlight && !dayAdvanceInFlight && !queuedDeliveryInFlight) {
      /** @type {any} */ (window).CivicationAudio?.syncInboxAudio?.(bodyEl);
    }
    return true;
  }

  function refresh() {
    if (!modalEl || modalEl.isConnected === false || !modalEl.classList) return false;
    // The embedded answer card is permanently mounted inside the inbox, and
    // unlike the old modal it is not necessarily opened through open().
    // Keep it in sync after external answer, role and day-phase updates too.
    const embedded = modalEl.classList.contains("civi-inbox-active-action");
    if (!embedded && !modalEl.classList.contains("is-open")) return false;
    if (answerInFlight) {
      pendingRefresh = true;
      return false;
    }
    return render();
  }

  function open() {
    const modal = ensureModal();
    if (!modal) return false;
    // Open the existing inbox rather than a second mail-style dialog.
    if (modal.classList.contains("civi-inbox-active-action")) {
      const section = document.getElementById("civiInboxSection");
      if (section && window.CivicationMiniSectionsUI?.openPopup) {
        window.CivicationMiniSectionsUI.openPopup(section, { label: "Innkommende", accent: "📨", category: "personlig" });
      } else {
        section?.scrollIntoView?.({ block: "start", behavior: "smooth" });
      }
    }
    // Varm alle svaralternativenes datagrunnlag i bakgrunnen mens spilleren
    // leser — svaret skal aldri vente på nettverket.
    try { window.CivicationAnswerPrewarm?.prewarm?.(); } catch {}
    const immediate = getCurrentAction();
    if (immediate) render();
    else if (bodyEl) { lastRenderedMarkup = null; bodyEl.innerHTML = "<p class=\"civi-next-action-empty muted\">Finner neste handling…</p>"; }
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    if (bodyEl) /** @type {any} */ (window).CivicationAudio?.syncInboxAudio?.(bodyEl, true);
    prepareNextActionSurface()
      .then(function () { render(); })
      .catch(function (error) {
        collectRecoveryDebug("prepare_exception", { error: String(error?.message || error) });
        render();
      });
    return true;
  }

  function close() {
    if (!modalEl) return false;
    /** @type {any} */ (window).CivicationAudio?.closeInboxAudio?.();
    if (modalEl.classList.contains("civi-inbox-active-action")) {
      // Do not close the whole inbox after answering the last mail.
      render();
      return true;
    }
    modalEl.classList.remove("is-open");
    modalEl.setAttribute("aria-hidden", "true");
    return true;
  }

  function deliverQueuedAction(queuedEventId = "") {
    queuedDeliveryInFlight = true;
    let result;
    try {
      result = window.CivicationDailyMailBuilder?.enqueueNext?.(window.HG_CiviEngine || null, {
        ignorePending: true,
        ...(queuedEventId ? { queuedEventId } : {})
      });
    } catch (error) {
      result = Promise.reject(error);
    }
    return Promise.resolve(result)
      .then(function (delivery) {
        dispatchNextActionUpdates();
        render();
        return delivery;
      })
      .catch(function (error) {
        notifyFailure("Kunne ikke åpne saken", error);
        render();
        return { enqueued: false, reason: "exception", error };
      })
      .finally(function () {
        queuedDeliveryInFlight = false;
        // Rendering after settlement must recover a queued action left behind
        // by an async update, while never bypassing the mail itself.
        render();
      });
  }


  async function prepareNextActionSurface() {
    lastNoActionDebug = null;

    const existing = getCurrentAction();
    // Day end is intentionally a stable stopping point. Do not force-build a
    // fresh day just because every current mail is answered or the summary
    // event is missing: only "Start ny dag" may roll the calendar.
    const phase = norm(window.CivicationDayProgression?.inspect?.()?.phase
      || window.CivicationCalendar?.getPhase?.()).toLowerCase();
    if (phase === "day_end") {
      return { ok: true, action: existing, stage: "day_end_no_rebuild" };
    }
    const active = getActiveRole();
    if (!active) {
      // No workday exists for an unemployed player. Progress through empty
      // phases only; the controller stops at any unanswered private message.
      const advance = existing ? null : await advanceUntilNextRealAction();
      return { ok: true, action: advance?.action || getCurrentAction(), stage: "no_active_role", advance };
    }

    let initialInspection = null;
    try { initialInspection = window.CivicationDailyMailBuilder?.inspect?.() || null; } catch (_e) { initialInspection = null; }
    const initialRebuild = runtimeNeedsRebuild(initialInspection, active);
    if (existing && !initialRebuild.needsRebuild) return { ok: true, action: existing, stage: "current" };

    // A reload immediately after accepting a mapped job can restore the
    // position before its first daily queue has been saved. Build that queue
    // in place; an empty morning is not permission to skip the commute.
    const recoverMappedMorning = phase === "morning" && initialRebuild.needsRebuild
      && window.CivicationDayFlow?.mappedWorkplace?.(active);
    const advanceResult = (existing && initialRebuild.needsRebuild) || recoverMappedMorning
      ? { advanced: false, action: null, reason: initialRebuild.reason }
      : await advanceUntilNextRealAction();
    let current = existing && initialRebuild.needsRebuild ? null : (advanceResult?.action || getCurrentAction());
    if (current) return { ok: true, action: current, stage: "advanced", advance: advanceResult };
    if (["player_meet_departure", "museum_lunch_time"].includes(advanceResult?.reason)) {
      return { ok: true, action: null, stage: advanceResult.reason, advance: advanceResult };
    }

    const builder = window.CivicationDailyMailBuilder || null;
    if (!builder || typeof builder.startToday !== "function") {
      const debug = collectRecoveryDebug("missing_daily_mail_builder", { advance: advanceResult });
      return { ok: false, action: null, reason: debug.reason, debug };
    }

    let inspection = null;
    try { inspection = typeof builder.inspect === "function" ? builder.inspect() : null; } catch (_e) { inspection = null; }
    const rebuild = runtimeNeedsRebuild(inspection, active);

    let startResult = null;
    try {
      startResult = await builder.startToday({
        active,
        engine: window.HG_CiviEngine || null,
        forceNew: rebuild.forceNew === true,
        ignorePending: false
      });
    } catch (error) {
      const debug = collectRecoveryDebug("start_today_exception", { error: String(error?.message || error), rebuild, advance: advanceResult });
      return { ok: false, action: null, reason: debug.reason, debug };
    }

    dispatchNextActionUpdates();
    current = getCurrentAction();
    if (current) return { ok: true, action: current, stage: "start_today", start: startResult, rebuild };

    if (rebuild.needsRebuild && rebuild.forceNew !== true) {
      try {
        startResult = await builder.startToday({
          active,
          engine: window.HG_CiviEngine || null,
          forceNew: true,
          ignorePending: false
        });
        dispatchNextActionUpdates();
        current = getCurrentAction();
        if (current) return { ok: true, action: current, stage: "force_rebuild", start: startResult, rebuild };
      } catch (error) {
        const debug = collectRecoveryDebug("force_start_today_exception", { error: String(error?.message || error), rebuild, advance: advanceResult });
        return { ok: false, action: null, reason: debug.reason, debug };
      }
    }

    const debug = collectRecoveryDebug("no_current_action_after_recovery", {
      advance: advanceResult,
      rebuild,
      startToday: startResult
    });
    return { ok: false, action: null, reason: debug.reason, debug };
  }

  async function advanceUntilNextRealAction(holdForPlans = true) {
    const maxLoops = 12;
    for (let i = 0; i < maxLoops; i += 1) {
      const current = getCurrentAction();
      if (current) return { advanced: i > 0, action: current };

      const inspection = window.CivicationDayProgression?.inspect?.();
      if (!inspection) return { advanced: i > 0, action: null, reason: "no_progression" };
      if (String(inspection.phase || "").trim() === "day_end" || String(inspection.reason || "").trim() === "at_last_phase") {
        return { advanced: i > 0, action: getCurrentAction(), reason: "day_end" };
      }
      if (!inspection.canAdvance) {
        return { advanced: i > 0, action: null, reason: inspection.reason || "not_ready" };
      }

      // Do not erase a usable walking window by jumping the clock to the
      // next phase after an answer. Explicit phase advance and travel still
      // use the shared controller and cannot bypass required choices.
      if (holdForPlans && window.CivicationDailyMailBuilder?.hasAnsweredMuseumLunch?.()) {
        return { advanced: i > 0, action: null, reason: "museum_lunch_time" };
      }
      const meeting = /** @type {any} */ (window).CivicationPlayerMeetForecast;
      if (holdForPlans && meeting?.availableDeparture?.()) {
        return { advanced: i > 0, action: null, reason: "player_meet_departure" };
      }
      const result = await Promise.resolve(window.CivicationDayProgression?.advancePhaseIfReady?.({holdForCulture:holdForPlans}));
      dispatchNextActionUpdates();
      if (!result || result.advanced === false) {
        return { advanced: i > 0, action: getCurrentAction(), reason: result?.reason || "advance_failed" };
      }
    }
    if (window.DEBUG) console.warn("[CivicationNextActionUI] advanceUntilNextRealAction stopped by loop guard; day program may be empty or broken.");
    return { advanced: true, action: getCurrentAction(), reason: "loop_guard" };
  }

  function answer(mailId, choiceId) {
    if (!mailId) return Promise.resolve({ ok: false, reason: "missing_mail_id" });
    if (answerInFlight) return Promise.resolve({ ok: false, reason: "answer_in_flight" });
    if (getCurrentAction()?.id !== mailId) {
      open();
      return Promise.resolve({ ok: false, reason: "action_changed" });
    }
    if (awaitingAnswerEngine(mailId)) {
      render();
      return Promise.resolve({ ok: false, reason: "answer_initializing" });
    }

    perfMark("civi-answer-click");
    answerInFlight = true;
    lastAnswerOutcome = null;
    pendingRefresh = false;
    disableAnswerButtons();

    const action = getCurrentAction();
    const spatial = /** @type {any} */ (window).CivicationSpatialDayBridge;
    const appointment = spatial?.getAppointmentForAction?.(mailId);
    const mailEvent = window.CivicationMailEngine?.getMail?.(mailId)?.event;
    const joblessDay = window.CivicationLifestoryUI?.usesJoblessPrivateFallback?.() === true;
    const isStandaloneLifeReply = action?.source === "inbox"
      && mailEvent?.source_type === "life" && joblessDay;
    const isJoblessMorningReply = joblessDay && mailEvent?.source_type === "daily_private_phase"
      && action?.slot === "private_morning" && window.CivicationCalendar?.getPhase?.() === "morning";
    answerDebugContext = {
      mailId,
      choiceId,
      actionSource: action?.source || "",
      eventSourceType: action?.source_type || "",
      eventMailClass: action?.mail_class || action?.event?.mail_class || "",
      hasDailyMailMeta: !!(action?.daily_mail_meta || action?.event?.daily_mail_meta),
      answerInFlight: true,
      dispatchCount: 0,
      renderCount: 0
    };

    const result = window.CivicationMailEngine?.answerMail
      ? window.CivicationMailEngine.answerMail(mailId, choiceId)
      : window.HG_CiviEngine?.answer?.(mailId, choiceId);

    return Promise.resolve(result)
      .then(function (answerResult) {
        const runtimeRow = window.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items?.find(function (row) {
          return String(row?.event?.id || "") === String(mailId);
        });
        lastAnswerOutcome = {
          mailId, choiceId, ok: answerResult?.ok !== false,
          reason: String(answerResult?.reason || ""),
          runtimeStatus: runtimeRow?.status || null,
          runtimeSource: runtimeRow?.event?.source_type || null,
          runtimeMailType: runtimeRow?.event?.mail_type || null,
          hasTaskPayload: !!runtimeRow?.event?.task_payload,
          taskEngineTask: !!window.CivicationTaskEngine?.getTaskByMailId?.(mailId)
        };
        perfMark("civi-answer-after-answerMail");
        if (answerResult?.dailyRuntimeAnswered === true) perfMark("civi-answer-after-markAnswered");
        if (answerDebugContext) {
          answerDebugContext.legacyFollowupSuppressed = answerResult?.legacyImmediateFollowupSuppressed === true;
          answerDebugContext.legacyFollowupEnqueued = answerResult?.legacyImmediateFollowupEnqueued === true;
        }
        // A real generated phase choice can outlive a stale inbox projection.
        // Even a successful MailEngine reply is insufficient if it never
        // recorded the selected answer in the canonical day runtime. Only
        // reconcile a delivered daily_generated/phase decision with a valid
        // authored choice and no TaskEngine task or task payload.
        const generatedRow = generatedPhaseDecisionInTaskSlot(action);
        const allowedGeneratedChoice = generatedRow?.event?.choices?.some(function (choice) {
          return String(choice?.id || "") === String(choiceId || "");
        });
        // A legacy task-contract guard can misclassify the task_gate *slot*
        // as a task even when this is a genuine generated phase choice. The
        // strict generatedPhaseDecisionInTaskSlot guard above confirms there
        // is no task id, task payload, or TaskEngine task to bypass.
        const missingInboxProjection = answerResult?.ok === false
          && ["not_found", "not_pending", "task_requires_contract"].includes(String(answerResult.reason || ""));
        const mailSucceeded = answerResult !== false && answerResult?.ok !== false;
        if (generatedRow?.status === "delivered" && allowedGeneratedChoice
            && (mailSucceeded || missingInboxProjection)) {
            return Promise.resolve(window.CivicationDailyMailBuilder?.markHandled?.(mailId, choiceId))
              .then(function () {
                const rows = window.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items;
                const resolved = Array.isArray(rows) && rows.some(function (row) {
                  return String(row?.event?.id || "") === mailId
                    && row?.status === "answered" && String(row.choice_id || "") === choiceId;
                });
                if (!resolved) throw new Error("Generated phase decision was not recorded");
                dispatchNextActionUpdates();
                return advanceUntilNextRealAction().then(function () {
                  render();
                  return { ok: true, dailyRuntimeAnswered: true, generatedPhaseFallback: true };
                });
              });
          }
        if (answerResult?.ok === false) {
          notifyFailure(answerResult.reason === "appointment_not_available"
            ? "Avtalen har endret seg. Se valgene som fortsatt er åpne."
            : answerResult.reason === "workplace_arrival_required" ? "Kom fram til arbeidsstedet før du starter vakta."
            : answerResult.reason === "story_checkpoint_pending" ? "Fortsett i Min dag før du besvarer denne saken."
              : "Kunne ikke svare på mail", answerResult);
          if (answerResult.reason === "not_found" && action?.source === "day_phase"
              && action?.status === "queued") {
            return deliverQueuedAction();
          }
          render();
          return answerResult;
        }
        if (appointment && answerResult?.ok === true && answerResult.feedback) {
          try { window.showToast?.(String(answerResult.feedback)); } catch (_e) {}
        }
        dispatchNextActionUpdates();
        // Reading a dismissal or sending a standalone reply is not a phase
        // choice. Return to Min dag with the rest of that time still available.
        // Finishing a short morning routine likewise leaves a usable morning
        // for the rest of the world, rather than automatically skipping to lunch.
        if (answerResult?.careerOutcomeStatus === "FIRED" || isStandaloneLifeReply || isJoblessMorningReply) {
          close();
          return answerResult;
        }
        return advanceUntilNextRealAction().then(function (progressResult) {
          const next = progressResult?.action || getCurrentAction();
          perfMark("civi-answer-after-advanceUntilNextRealAction");
          if (next) render();
          else close();
          perfMark("civi-answer-after-render");
          return answerResult;
        });
      })
      .catch(function (error) {
        lastAnswerOutcome = { mailId, choiceId, ok: false, reason: String(error?.message || error) };
        notifyFailure("Kunne ikke svare på mail", error);
        render();
        return { ok: false, reason: "exception", error };
      })
      .finally(function () {
        const debug = answerDebugContext;
        answerInFlight = false;
        answerDebugContext = null;
        // A rejected/no-op answer may leave the same action current. Restore
        // its real answer buttons after in-flight state clears, even when no
        // separate profile event requested a rerender.
        const staleDisabledAnswers = !!bodyEl?.querySelector?.("[data-civi-next-action-answer]:disabled");
        if (pendingRefresh || staleDisabledAnswers) {
          pendingRefresh = false;
          render();
        }
        if (bodyEl) /** @type {any} */ (window).CivicationAudio?.syncInboxAudio?.(bodyEl);
        if (window.DEBUG) {
          debug.finalRenderCount = debug.renderCount;
          debug.finalDispatchCount = debug.dispatchCount;
          console.debug("[CivicationNextActionUI] answer complete", debug);
          perfMeasureAnswer();
        }
      });
  }

  function openTaskGate(mailId) {
    if (window.CivicationUI?.openTaskModalByMailId) {
      window.CivicationUI.openTaskModalByMailId(mailId);
    }
  }

  function advancePhase() {
    if (dayAdvanceInFlight) return;
    dayAdvanceInFlight = true;
    const current = getCurrentAction();
    const previousDay = Number(window.CivicationCalendar?.getClock?.()?.dayIndex);
    const sourceModal = modalEl;
    const sourcePopup = sourceModal?.closest?.("#civiSectionPopup.is-open");
    const runner = current?.canStartNewDay === true
      ? new Promise(function (resolve) {
        resolve(window.CivicationDayProgression?.advancePhaseIfReady?.());
      }).then(function (result) {
        dispatchNextActionUpdates();
        return { advanced: result?.advanced === true, action: getCurrentAction(), reason: result?.reason };
      })
      : advanceUntilNextRealAction(false);

    runner
      .then(function (progressResult) {
        dispatchNextActionUpdates();
        const next = progressResult?.action || getCurrentAction();
        if (next) render();
        else close();
        // An answered inbox remains open for reading. Explicitly starting a
        // NEW day is different: reveal Min dag after the calendar confirms it.
        // Never dismiss a different popup/map the player opened while waiting.
        const nextDay = Number(window.CivicationCalendar?.getClock?.()?.dayIndex);
        const stillOwnsSurface = sourcePopup
          ? sourcePopup.classList.contains("is-open") && sourcePopup.contains(sourceModal)
          : sourceModal?.classList.contains("is-open");
        if (current?.canStartNewDay === true && progressResult?.advanced === true
            && nextDay > previousDay && stillOwnsSurface
            && !document.body.classList.contains("civi-mapmode")) {
          if (sourcePopup) window.CivicationMiniSectionsUI?.closePopup?.();
          else close();
          const dayButton = /** @type {HTMLButtonElement|null} */ (document.querySelector('.civi-footer button[data-category="minDag"]'));
          dayButton?.click();
          const heading = /** @type {HTMLElement|null} */ (document.querySelector("#civiLifestoryPanel h3"));
          if (heading) {
            heading.setAttribute("tabindex", "-1");
            heading.focus({ preventScroll: true });
          }
        }
      })
      .catch(function (error) {
        notifyFailure("Dagskiftet kunne ikke fullføres. Prøv igjen.", error);
      })
      .finally(function () {
        dayAdvanceInFlight = false;
        render(); // Refused/failed transitions must leave a usable retry.
      });
  }

  function bindDelegation(modal) {
    if (!modal || typeof modal.addEventListener !== "function" || modal.__civiNextActionDelegated) return;
    modal.__civiNextActionDelegated = true;
    modal.addEventListener("click", function (event) {
      const target = event.target;
      if (!target || typeof target.closest !== "function") return;
      if (bodyEl && /** @type {any} */ (window).CivicationAudio?.handleInboxAudioClick?.(bodyEl, target)) {
        event.preventDefault();
        return;
      }

      const closeEl = target.closest("[data-civi-next-action-close]");
      if (closeEl && modal.contains(closeEl)) {
        event.preventDefault();
        close();
        return;
      }

      const story = target.closest("[data-civi-next-action-story]");
      if (story && modal.contains(story)) {
        event.preventDefault();
        if (!getCurrentAction()?.isStoryCheckpoint) return;
        if (modal.closest("#civiSectionPopup.is-open")) window.CivicationMiniSectionsUI?.closePopup?.();
        else close();
        /** @type {HTMLButtonElement|null} */ (document.querySelector('.civi-footer button[data-category="minDag"]'))?.click();
        const heading = /** @type {HTMLElement|null} */ (document.querySelector("#civiLifestoryPanel h3"));
        if (heading) {
          heading.setAttribute("tabindex", "-1");
          heading.focus({ preventScroll: true });
        }
        return;
      }

      const retryBtn = target.closest("[data-civi-next-action-retry]");
      if (retryBtn && modal.contains(retryBtn) && !retryBtn.disabled && !answerInFlight) {
        event.preventDefault();
        retryBtn.disabled = true;
        open();
        return;
      }

      const personBtn = target.closest("[data-civi-role-person]");
      if (personBtn && modal.contains(personBtn) && !personBtn.disabled) {
        event.preventDefault();
        const mailId = norm(personBtn.getAttribute("data-mail-id"));
        const personId = norm(personBtn.getAttribute("data-person-id"));
        if (!findRoleMailHistoryPerson(mailId, personId)) return;
        roleMailPersonState = { mailId, personId, questionId: "task" };
        render();
        return;
      }

      const personQuestionBtn = target.closest("[data-civi-role-person-question]");
      if (personQuestionBtn && modal.contains(personQuestionBtn) && !personQuestionBtn.disabled) {
        event.preventDefault();
        const mailId = norm(personQuestionBtn.getAttribute("data-mail-id"));
        const personId = norm(personQuestionBtn.getAttribute("data-person-id"));
        const questionId = norm(personQuestionBtn.getAttribute("data-civi-role-person-question"));
        if (!findRoleMailHistoryPerson(mailId, personId)) return;
        if (!["task", "role", "dilemma"].includes(questionId)) return;
        roleMailPersonState = { mailId, personId, questionId };
        render();
        return;
      }

      const taskBtn = target.closest("[data-civi-next-action-task]");
      if (taskBtn && modal.contains(taskBtn) && !taskBtn.disabled) {
        event.preventDefault();
        // Oppgavearket vises inline i NextAction (eneste svarflate) — den
        // gamle stien åpnet en modal som ikke fantes, så knappen var død.
        expandedTaskGateId = String(taskBtn.getAttribute("data-civi-next-action-task") || "").trim();
        render();
        return;
      }

      const openQueuedBtn = target.closest("[data-civi-next-action-open-queued]");
      if (openQueuedBtn && modal.contains(openQueuedBtn) && !openQueuedBtn.disabled) {
        event.preventDefault();
        openQueuedBtn.disabled = true;
        // Deliver the exact queued mail the player opened; requesting an
        // unspecified next item can keep re-delivering an older runtime row.
        deliverQueuedAction(String(openQueuedBtn.getAttribute("data-mail-id") || ""));
        return;
      }

      const acknowledgeBtn = target.closest("[data-civi-next-action-acknowledge]");
      if (acknowledgeBtn && modal.contains(acknowledgeBtn) && !acknowledgeBtn.disabled) {
        event.preventDefault();
        const mailId = String(acknowledgeBtn.getAttribute("data-mail-id") || "").trim();
        const current = getCurrentAction();
        // Never let this read-only shortcut answer a job, task gate, private
        // choice, different phase or stale/forged mail pointer.
        if (!mailId || current?.id !== mailId || current?.source !== "day_phase"
            || current?.phase !== "day_end" || !["day_summary", "score_summary", "role_progress_summary", "sleep_or_recovery", "carryover"].includes(current?.slot)
            || current?.status !== "delivered" || current?.isTaskGate || resolveActionChoices(current).length) return;
        acknowledgeBtn.disabled = true;
        Promise.resolve(window.CivicationDailyMailBuilder?.markHandled?.(mailId, "read"))
          .then(function (result) {
            if (!result) throw new Error("Dagsoppsummeringen kunne ikke bekreftes");
            dispatchNextActionUpdates();
            render();
          })
          .catch(function (error) {
            notifyFailure("Kunne ikke fullføre dagsoppsummeringen", error);
            render();
          });
        return;
      }

      const advanceBtn = target.closest("[data-civi-next-action-advance]");
      if (advanceBtn && modal.contains(advanceBtn) && !advanceBtn.disabled) {
        event.preventDefault();
        advanceBtn.disabled = true;
        advancePhase();
        return;
      }

      const commute = target.closest("[data-civi-museum-commute]");
      if (commute && modal.contains(commute)) {
        event.preventDefault();
        if (window.CivicationDayFlow?.openWorkCommute?.()) close();
        return;
      }

      const answerBtn = target.closest("[data-civi-next-action-answer]");
      if (answerBtn && modal.contains(answerBtn) && !answerBtn.disabled) {
        event.preventDefault();
        if (answerInFlight) return;
        disableAnswerButtons();
        const mailId = String(answerBtn.getAttribute("data-mail-id") || "").trim();
        const rawChoice = answerBtn.getAttribute("data-choice-id");
        const choiceId = rawChoice == null ? null : String(rawChoice).trim();
        answer(mailId, choiceId);
      }
    });
  }

  function setupEvents() {
    ["civi:dayReady", "civi:dayPhaseChanged", "civi:inboxChanged", "civi:travelStateUpdated", "civi:lifestoryChanged", "civi:playerMeetAgendaUpdated", "updateProfile"].forEach(function (eventName) {
      window.addEventListener(eventName, refresh);
    });
  }

  setupEvents();

  window.CivicationNextActionUI = {
    open,
    close,
    render,
    refresh,
    getCurrent: getCurrentAction,
    getRoleMailHistoryPeople,
    buildRoleMailHistoryPersonAnswer,
    advanceUntilNextRealAction,
    prepareNextActionSurface,
    answerCurrent: answer,
    isAnswerInFlight: function () { return answerInFlight; },
    getLastAnswerOutcome: function () { return lastAnswerOutcome ? { ...lastAnswerOutcome } : null; }
  };
})();

