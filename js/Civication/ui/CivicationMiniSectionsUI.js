// ============================================================
// CIVICATION MINI SECTIONS UI
// Civication Home:
// - Forsiden viser livsområder og rik status.
// - Mail/Inbox vises ikke som et konkurrerende toppkort; Dagens fase eier fase-mail.
// - Fullt innhold og alle valg åpnes i mørk popup.
// - Ingen state-mutasjon: kun DOM-struktur og presentasjon.
// ============================================================

(function () {
  const CATEGORY_STORAGE_KEY = "hg_civi_selected_life_category_v1";

  const CATEGORY_CONFIG = {
    minDag: { label: "Min dag" },
    personlig: { label: "Personlig" },
    karriere: { label: "Karriere" },
    fritid: { label: "Fritid" },
    kommers: { label: "Kommers" },
    kultur: { label: "Kultur" }
  };

  const SECTION_CONFIG = {
    civiLifestorySection: {
      category: "minDag",
      label: "Min dag",
      source: "civiLifestoryPanel",
      noMiniCard: true
    },

    activeJobSection: {
      category: "karriere",
      label: "Aktiv rolle",
      accent: "💼",
      source: "activeJobCard",
      empty: "Ingen aktiv rolle ennå.",
      action: "Åpne rolle",
      urgentAction: "Svar på tilbud",
      // Profile controls are editable even after accepting a job; only a real
      // pending offer should turn this card into an action requiring a reply.
      actionRequired: function () {
        return !!window.CivicationJobs?.getLatestPendingOffer?.();
      },
      summary: function () {
        const active = /** @type {any} */ (window.CivicationState?.getActivePosition?.());
        if (!active) return "Ingen aktiv rolle ennå.";
        return String(active.title || active.career_name || active.career_id || "Aktiv rolle");
      },
      details: function () {
        const active = /** @type {any} */ (window.CivicationState?.getActivePosition?.()) || {};
        const wallet = firstText("civiDashWallet");
        const income = firstText("civiDashIncome");
        return [
          active.brand_name ? `Arbeidssted: ${active.brand_name}` : null,
          active.workplace ? `Arbeidssted: ${active.workplace}` : null,
          income && income !== "Ingen ukeinntekt" ? income : null,
          wallet && wallet !== "0 PC" ? `Saldo: ${wallet}` : null,
          active.status ? `Jobbstatus: ${active.status}` : null
        ];
      }
    },

    civiWorkdaySection: {
      category: "karriere",
      label: "Arbeidsdag",
      accent: "🕐",
      source: "civiWorkdayPanel",
      empty: "Ingen arbeidsdag uten aktiv rolle.",
      action: "Åpne arbeidsdag",
      urgentAction: "Åpne oppgave",
      forceUrgent: function () {
        const split = splitInbox();
        if ((split.workday || []).some(isActionableInboxItem)) return true;
        return hasBodyAction("civiWorkdaySection");
      },
      summary: function () {
        const split = splitInbox();
        const pending = (split.workday || []).find(isActionableInboxItem);
        const ev = pending?.event || null;
        if (ev?.subject) return String(ev.subject);
        const active = /** @type {any} */ (window.CivicationState?.getActivePosition?.());
        return active ? "Arbeidsdag, oppgaver og kontraktspress." : "Ingen arbeidsdag uten aktiv rolle.";
      },
      details: function () {
        const split = splitInbox();
        const workday = (split.workday || []).filter(isActionableInboxItem);
        const active = /** @type {any} */ (window.CivicationState?.getActivePosition?.()) || null;
        const first = workday[0]?.event || workday[0] || null;
        return [
          active?.title ? `Rolle: ${active.title}` : null,
          workday.length ? `Ventende arbeidsvalg: ${workday.length}` : null,
          first?.pressure ? `Press: ${Array.isArray(first.pressure) ? first.pressure.join(", ") : first.pressure}` : null,
          first?.task_domain ? `Domene: ${String(first.task_domain).replace(/_/g, " ")}` : null
        ];
      }
    },

    // Systemseksjon: skal IKKE vises som eget kort i kategorigridet.
    // Den åpnes kun via toppkortet "Krever svar".
    civiInboxSection: {
      category: "system",
      hideFromGrid: true,
      label: "Innkommende",
      accent: "📨",
      source: "civiInbox",
      empty: "Ingen åpne hendelser.",
      action: "Åpne inbox",
      urgentAction: "Svar nå",
      forceUrgent: function () {
        const split = splitInbox();
        const actionable = (split.messages || []).concat(split.unknown || [], split.workday || []).filter(isActionableInboxItem);
        const milestones = (split.milestones || []).filter(isOpenInboxItem);
        return actionable.length > 0 || milestones.length > 0;
      },
      summary: function () {
        const split = splitInbox();
        const actionable = (split.messages || []).concat(split.unknown || [], split.workday || []).filter(isActionableInboxItem);
        const openInfo = (split.messages || []).concat(split.unknown || [], split.system || []).filter(function (item) {
          return isOpenInboxItem(item) && !hasChoices(item);
        });
        const milestones = (split.milestones || []).filter(isOpenInboxItem);
        const inbox = actionable.concat(openInfo, milestones);
        if (!inbox.length) return "Ingen åpne meldinger.";
        const first = eventOf(inbox[0]);
        const title = first?.subject || first?.title || first?.kind || "Åpen hendelse";
        return `${inbox.length} melding${inbox.length === 1 ? "" : "er"} · ${title}`;
      }
    },

    civiHomeStatus: {
      category: "personlig",
      label: "Hjem",
      accent: "🏠",
      source: "homeStatusContent",
      empty: "Ikke valgt nabolag.",
      action: "Åpne hjem",
      urgentAction: "Velg nabolag",
      ignoreBodyActionsWhenSettled: true,
      forceUrgent: function () {
        const home = /** @type {any} */ (window.CivicationHome?.getState?.())?.home || null;
        return home?.status !== "settled";
      },
      summary: function () {
        const home = /** @type {any} */ (window.CivicationHome?.getState?.())?.home || null;
        if (home?.status === "settled") return `Bosatt: ${home.district || "valgt nabolag"}`;
        return "Ikke valgt nabolag.";
      },
      details: function () {
        const home = /** @type {any} */ (window.CivicationHome?.getState?.())?.home || null;
        return [
          home?.district ? `Nabolag: ${home.district}` : "Nabolag ikke valgt",
          home?.status ? `Bostatus: ${home.status}` : null,
          home?.cost ? `Kostnad: ${home.cost}` : null
        ];
      }
    },

    civiOnboardingSection: {
      category: "karriere",
      label: "Neste steg",
      accent: "🎯",
      source: "civiOnboardingPanel",
      empty: "Ingen neste steg akkurat nå.",
      action: "Åpne neste steg",
      urgentAction: "Fortsett",
      summary: function () {
        return firstText("civiOnboardingPanel") || "Neste anbefalte Civication-steg.";
      },
      details: function () {
        const host = document.getElementById("civiOnboardingPanel");
        const buttons = host ? host.querySelectorAll("button:not([disabled])").length : 0;
        return [
          buttons ? `Mulige valg: ${buttons}` : null,
          hasBodyAction("civiOnboardingSection") ? "Handling tilgjengelig" : null,
          firstText("civiDashFocus") ? `Fokus: ${firstText("civiDashFocus")}` : null
        ];
      }
    },

    civiCapital: {
      category: "kultur",
      selector: ".civi-capital",
      label: "Kapital",
      accent: "💎",
      source: "capEconomic",
      empty: "Kapitalverdier ikke beregnet ennå.",
      action: "Se kapital",
      summary: function () {
        const values = capitalPairs().filter(function (pair) { return pair.value && pair.value !== "—"; });
        if (!values.length) return "Kapitalverdier ikke beregnet ennå.";
        return values.map(function (pair) { return `${pair.short} ${pair.value}`; }).join(" · ");
      },
      details: function () {
        const values = capitalPairs().filter(function (pair) { return pair.value && pair.value !== "—"; });
        const ranked = values
          .map(function (pair) { return { ...pair, num: Number(String(pair.value).replace(",", ".")) }; })
          .filter(function (pair) { return Number.isFinite(pair.num); })
          .sort(function (a, b) { return b.num - a.num; });

        return [
          ranked[0] ? `Sterkest: ${ranked[0].label}` : null,
          ranked.length > 1 ? `Svakest: ${ranked[ranked.length - 1].label}` : null,
          values.length ? `Kapitalfelt: ${values.length}/5 aktive` : null
        ];
      }
    },

    civiPsyche: {
      category: "personlig",
      selector: ".civi-psyche",
      label: "Psyke",
      accent: "🧠",
      source: "psyAutonomy",
      empty: "Psykeverdier ikke beregnet ennå.",
      action: "Åpne Psykologrommet",
      openMode: "psychologyRoom",
      summary: function () {
        const auto = textOf("psyAutonomy");
        const trust = textOf("psyTrust");
        if (auto && auto !== "—") return `Selvstendighet ${auto}${trust && trust !== "—" ? ` · Tillit ${trust}` : ""}`;
        return "Psykeverdier ikke beregnet ennå.";
      },
      details: function () {
        const resilience = /** @type {{ competence?: unknown, reductionPct?: unknown }|null} */ (window.CivicationPsyche?.getPsychologyResilience?.() || null);
        const competence = Number(resilience?.competence ?? window.CivicationPsyche?.getPsychologyCompetence?.() ?? 0);
        const reductionPct = Number(resilience?.reductionPct || 0);
        const lastEvent = /** @type {{ metricLabel?: unknown, originalDelta?: unknown, adjustedDelta?: unknown }|null} */ (window.CivicationPsyche?.getLastResilienceEvent?.() || null);
        return [
          validText("psyIntegrity") ? `Integritet: ${textOf("psyIntegrity")}` : null,
          validText("psyVisibility") ? `Synlighet: ${textOf("psyVisibility")}` : null,
          validText("psyEconomic") ? `Handlingsrom: ${textOf("psyEconomic")}` : null,
          textOf("psyBurnout") ? `Burnout/stress: ${textOf("psyBurnout")}` : null,
          `Psykologisk kompetanse: ${competence}`,
          reductionPct > 0
            ? `Resiliens: demper negative psyke-treff med ${reductionPct}%`
            : "Resiliens: øv i Psykologrommet for å dempe negative psyke-treff",
          lastEvent ? `Sist dempet: ${lastEvent.metricLabel} ${lastEvent.originalDelta} → ${lastEvent.adjustedDelta}` : null
        ];
      }
    },

    civiSkillsSection: {
      category: "personlig",
      label: "Skills",
      accent: "✦",
      source: "civiSkillsPanel",
      empty: "Skills blir synlige etter dokumentert praksis.",
      action: "Se Skills",
      summary: function () {
        const snapshot = window.CivicationSkills?.getViewModel?.(window.CivicationState?.getState?.() || {});
        if (!snapshot) return "Seks Skills under utvikling.";
        return snapshot.documented_count
          ? snapshot.documented_count + " av 6 Skills med dokumentert praksis"
          : "Seks Skills · ingen dokumentert praksis ennå";
      },
      details: function () {
        const snapshot = window.CivicationSkills?.getViewModel?.(window.CivicationState?.getState?.() || {});
        if (!snapshot) return [];
        return snapshot.skills.map(function (entry) {
          return entry.label + ": " + (entry.measured ? entry.score + "/100" : "ikke målt");
        });
      }
    },

    civiIdentity: {
      category: "personlig",
      selector: ".civi-identity",
      label: "Identitet",
      accent: "🧭",
      source: "identityDominant",
      empty: "Identitet ikke beregnet ennå.",
      action: "Se identitet",
      summary: function () {
        return firstText("identityDominant") || "Identitet og hvordan du blir oppfattet.";
      },
      details: function () {
        const perception = firstText("identityPerception");
        return [
          identityCompassLine(),
          perception ? `Persepsjon: ${perception}` : null,
          document.getElementById("identityPerceptionBtn") ? "Kan vise hvordan andre oppfatter deg" : null
        ];
      }
    },

    civiPublicFeedSection: {
      category: "kultur",
      label: "Offentlig",
      accent: "📢",
      source: "civiPublicFeed",
      empty: "Ingen offentlig feed akkurat nå.",
      action: "Åpne offentlig",
      summary: function () {
        return firstText("civiPublicFeed") || "Ingen offentlig feed akkurat nå.";
      },
      details: function () {
        const host = document.getElementById("civiPublicFeed");
        const count = host ? host.children.length : 0;
        return [
          count ? `Offentlige elementer: ${count}` : null,
          hasBodyAction("civiPublicFeedSection") ? "Handling tilgjengelig" : null,
          count ? "Påvirker synlighet og omdømme" : null
        ];
      }
    },

    civiDebateSection: {
      category: "kultur",
      label: "Debatt",
      accent: "💬",
      source: "civiDebatePanel",
      empty: "Ingen aktiv debatt.",
      action: "Åpne debatt",
      urgentAction: "Svar nå",
      forceUrgent: function () {
        return hasBodyAction("civiDebateSection");
      },
      summary: function () {
        return firstText("civiDebatePanel") || "Ingen aktiv debatt.";
      },
      details: function () {
        const host = document.getElementById("civiDebatePanel");
        const buttons = host ? host.querySelectorAll("button:not([disabled])").length : 0;
        return [
          buttons ? `Svarvalg: ${buttons}` : null,
          hasBodyAction("civiDebateSection") ? "Debatt krever valg" : null,
          host?.children?.length ? `Debattelementer: ${host.children.length}` : null
        ];
      }
    },

    civiPeopleSection: {
      category: "personlig",
      label: "Mennesker",
      accent: "👥",
      source: "civiPeoplePanel",
      empty: "Ingen aktive møter.",
      action: "Se mennesker",
      urgentAction: "Svar nå",
      forceUrgent: function () {
        return hasBodyAction("civiPeopleSection");
      },
      summary: function () {
        return firstText("civiPeoplePanel") || "Ingen aktive møter.";
      },
      details: function () {
        const host = document.getElementById("civiPeoplePanel");
        const buttons = host ? host.querySelectorAll("button:not([disabled])").length : 0;
        return [
          host?.children?.length ? `Møter/elementer: ${host.children.length}` : null,
          buttons ? `Mulige svar: ${buttons}` : null,
          hasBodyAction("civiPeopleSection") ? "Relasjon krever valg" : null
        ];
      }
    },

    civiStoreSection: {
      category: "kommers",
      label: "Butikker",
      accent: "🛒",
      source: "civiStorePanel",
      empty: "Ingen åpne butikker eller pakker.",
      action: "Åpne butikk",
      summary: function () {
        const host = document.getElementById("civiStorePanel");
        const count = host ? host.children.length : 0;
        if (!count) return "Ingen åpne butikker eller pakker.";
        return count === 1
          ? "1 butikk eller pakke tilgjengelig i livsverdenen din."
          : `${count} butikker og pakker tilgjengelig i livsverdenen din.`;
      },
      details: function () {
        const host = document.getElementById("civiStorePanel");
        const wallet = firstText("civiDashWallet");
        const buttons = host ? host.querySelectorAll("button:not([disabled])").length : 0;
        return [
          wallet ? `PC: ${wallet}` : null,
          host?.children?.length ? `Tilbud/elementer: ${host.children.length}` : null,
          buttons ? `Kjøpsvalg: ${buttons}` : null
        ];
      }
    },

    civiTrackHUD: {
      category: "karriere",
      label: "Aktiv retning",
      accent: "🎯",
      source: "civiTrackName",
      empty: "Ingen aktiv retning.",
      action: "Se retning",
      summary: function () {
        const name = firstText("civiTrackName");
        const progress = firstText("civiTrackProgress");
        if (!name || name === "–" || name === "-") return "Ingen aktiv retning.";
        return progress && progress !== "–" ? `${name} · ${progress}` : name;
      },
      details: function () {
        const tags = firstText("civiTrackTags");
        return [
          validText("civiTrackProgress") ? `Fremdrift: ${firstText("civiTrackProgress")}` : null,
          tags ? `Tagger: ${tags}` : null,
          validText("civiTrackName") ? "Karriereretning aktiv" : null
        ];
      }
    }
  };

  let activeModalSection = null;
  let activeModalBody = null;
  /** @type {HTMLElement|null} */
  let activeModalTrigger = null;
  let activeModalReturnSectionId = "";
  let selectedCategory = null;

  function getPreferredDefaultCategory() {
    return "minDag";
  }

  function getSelectedCategory() {
    const stored = String(localStorage.getItem(CATEGORY_STORAGE_KEY) || "").toLowerCase();
    if (CATEGORY_CONFIG[stored]) return stored;
    return getPreferredDefaultCategory();
  }

  function setSelectedCategory(category) {
    const next = CATEGORY_CONFIG[category] ? category : getPreferredDefaultCategory();
    selectedCategory = next;
    try {
      localStorage.setItem(CATEGORY_STORAGE_KEY, next);
    } catch {}
  }

  function getInbox() {
    const fromMailEngine = window.CivicationMailEngine?.getInbox?.();
    if (Array.isArray(fromMailEngine)) return fromMailEngine;

    const fromState = window.CivicationState?.getInbox?.();
    if (Array.isArray(fromState)) return fromState;

    try {
      const stored = JSON.parse(localStorage.getItem("hg_civi_inbox_v1") || "[]");
      return Array.isArray(stored) ? stored : [];
    } catch {
      return [];
    }
  }

  function splitInbox() {
    const inbox = getInbox();
    const splitter = window.CivicationEventChannels?.splitInbox;
    if (typeof splitter !== "function") {
      return { messages: inbox, workday: [], milestones: [], system: [], unknown: [] };
    }
    return splitter(inbox);
  }


  function eventOf(item) {
    return item?.event || item || null;
  }

  function normalize(value) {
    return String(value || "").trim().toLowerCase();
  }

  function isOpenInboxItem(item) {
    if (!item) return false;
    if (item.deleted === true || item.archived === true || item.resolved === true) return false;
    const status = normalize(item.status || "pending");
    if (status !== "pending" && status !== "open") return false;
    // A legacy copy can remain in history without demanding a new response.
    const progression = window.CivicationDayProgression;
    return !progression?.isPreviouslyAnsweredInboxItem?.(item)
      && !progression?.isOutsidePrivateInboxDay?.(item);
  }

  function hasChoices(item) {
    const ev = eventOf(item);
    return Array.isArray(ev?.choices) && ev.choices.length > 0;
  }

  function isActionableInboxItem(item) {
    return isOpenInboxItem(item) && hasChoices(item);
  }

  window.CivicationInboxItemFilters = window.CivicationInboxItemFilters || {
    eventOf,
    normalize,
    isOpenInboxItem,
    hasChoices,
    isActionableInboxItem
  };

  function textOf(id) {
    const el = document.getElementById(id);
    return String(el?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function firstText(id) {
    const el = document.getElementById(id);
    if (!el) return "";
    const text = String(el.textContent || "").replace(/\s+/g, " ").trim();
    if (text.length <= 140) return text;
    // Klipp på ordgrense i stedet for midt i et ord.
    const cut = text.slice(0, 140);
    const lastSpace = cut.lastIndexOf(" ");
    return `${cut.slice(0, lastSpace > 80 ? lastSpace : 140).replace(/[,.:;·—-]+$/, "")} …`;
  }

  function validText(id) {
    const value = textOf(id);
    return !!value && value !== "—" && value !== "–" && value !== "-";
  }

  /** @type {Record<string, string>} */
  const IDENTITY_FOCUS_LABELS = {
    economic: "økonomi",
    cultural: "kultur",
    social: "sosial",
    symbolic: "symbolsk",
    subculture: "subkultur",
    political: "politikk"
  };

  /* Les kompasset fra identitetsdataene i stedet for å dumpe SVG-ens
     textContent (som blir "economicculturalsocial…" uten mellomrom). */
  function identityCompassLine() {
    const identity = /** @type {{ focus?: Record<string, unknown> }|null|undefined} */ (window.HG_IdentityCore?.getIdentity?.());
    const focus = identity && typeof identity === "object" ? identity.focus : null;
    if (!focus || typeof focus !== "object") return null;

    const ranked = Object.entries(focus)
      .map(function ([key, value]) {
        return { label: IDENTITY_FOCUS_LABELS[key] || key, num: Number(value) };
      })
      .filter(function (entry) { return Number.isFinite(entry.num) && entry.num > 0; })
      .sort(function (a, b) { return b.num - a.num; });

    if (!ranked.length) return null;
    const top = ranked.slice(0, 2).map(function (entry) { return entry.label; });
    return `Kompass: sterkest i ${top.join(" og ")}`;
  }

  function capitalPairs() {
    return [
      { short: "Øk", label: "Økonomisk", value: textOf("capEconomic") },
      { short: "Kul", label: "Kulturell", value: textOf("capCultural") },
      { short: "Sos", label: "Sosial", value: textOf("capSocial") },
      { short: "Sym", label: "Symbolsk", value: textOf("capSymbolic") },
      { short: "Pol", label: "Politisk", value: textOf("capPolitical") }
    ];
  }

  function normalizeUiLine(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[•·:;,.!?()[\]{}"'«»]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function uniqueDetailLines(lines, summary) {
    const out = [];
    const seen = new Set();
    const summaryNorm = normalizeUiLine(summary);

    (Array.isArray(lines) ? lines : []).forEach(function (line) {
      const text = String(line || "").replace(/\s+/g, " ").trim();
      const norm = normalizeUiLine(text);
      if (!text || !norm || seen.has(norm)) return;

      const duplicateOfSummary = summaryNorm && norm.length > 5 && (
        norm === summaryNorm ||
        summaryNorm.includes(norm) ||
        norm.includes(summaryNorm)
      );
      if (duplicateOfSummary) return;

      seen.add(norm);
      out.push(text);
    });

    return out.slice(0, 4);
  }

  function resolveSection(key, config) {
    if (config?.selector) return document.querySelector(config.selector);
    return document.getElementById(key);
  }

  function getDirectChildByClass(parent, className) {
    if (!parent || !className) return null;
    return Array.from(parent.children || []).find(function (child) {
      return child.classList?.contains(className);
    }) || null;
  }

  function getDirectMiniCard(section) {
    return getDirectChildByClass(section, "civi-mini-card");
  }

  function getDirectBody(section) {
    return getDirectChildByClass(section, "civi-section-body");
  }

  function hasBodyAction(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return false;
    const body = getDirectBody(section) || section;
    const selector = [
      "button:not(.civi-mini-action):not(.civi-popup-close):not([disabled])",
      "input:not([type='hidden']):not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])"
    ].join(",");
    return !!body.querySelector(selector);
  }

  function getSectionSource(section, config) {
    if (!section || !config?.source) return null;
    return document.getElementById(config.source);
  }

  function hasActionRequired(section, config) {
    if (!section) return false;

    // Explicit action state is authoritative for sections containing passive
    // editing controls (for example the active job life-profile selectors).
    if (typeof config.actionRequired === "function") {
      try { return !!config.actionRequired(); } catch { return false; }
    }

    if (typeof config.forceUrgent === "function") {
      try {
        if (config.forceUrgent()) return true;
      } catch {}
    }

    if (config.ignoreBodyActionsWhenSettled === true) {
      const home = /** @type {any} */ (window.CivicationHome?.getState?.())?.home || null;
      if (home?.status === "settled") return false;
    }

    const body = getDirectBody(section);
    if (!body) return false;

    const selector = [
      "button:not(.civi-mini-action):not(.civi-popup-close):not([disabled])",
      "input:not([type='hidden']):not([disabled])",
      "select:not([disabled])",
      "textarea:not([disabled])"
    ].join(",");

    return !!body.querySelector(selector);
  }

  function getTopAction() {
    // The same selector owns the active action in Min dag, the inbox and the
    // calendar. A queued mail is a "read" action, not yet an answered one.
    const current = window.CivicationNextActionSelector?.getCurrent?.();
    if (current?.id) {
      const isDayEnd = current.canStartNewDay === true;
      const needsAnswer = current.isAnswerable === true && !isDayEnd;
      const subject = String(current.subject || "Dagens sak").trim();
      return {
        mode: "urgent",
        title: isDayEnd ? "Dagen er ferdig" : (needsAnswer ? "Melding som krever svar" : "Ny hendelse"),
        summary: isDayEnd ? "Les dagsoppsummeringen og start neste dag når du er klar."
          : subject + (current.phaseLabel ? " · " + current.phaseLabel : ""),
        action: isDayEnd ? "Se dagslutt" : "Åpne innboksen",
        sectionKey: "civiInboxSection",
        chip: isDayEnd ? "Dagslutt" : (needsAnswer ? "Krever svar" : "Ny sak")
      };
    }

    const split = splitInbox();

    const milestonePending = (split.milestones || []).find(isOpenInboxItem);
    if (milestonePending) {
      const ev = eventOf(milestonePending);
      return {
        mode: "urgent",
        tone: "milestone",
        title: "Ny milepæl",
        summary: ev?.subject || "Du har låst opp en milepæl.",
        action: "Se milepæl",
        sectionKey: "civiInboxSection"
      };
    }

    const actionable = (split.messages || []).concat(split.unknown || [], split.workday || []).filter(isActionableInboxItem);
    if (actionable.length) {
      const first = eventOf(actionable[0]);
      return {
        mode: "urgent",
        title: "Krever svar",
        summary: `${first?.subject || first?.title || "Du har en åpen hendelse i inbox."} · ${first?.kind || "Innkommende"}`,
        action: "Svar nå",
        sectionKey: "civiInboxSection"
      };
    }

    const openInfoMessages = (split.messages || []).concat(split.unknown || [], split.system || []).filter(isOpenInboxItem);
    if (openInfoMessages.length) {
      const first = eventOf(openInfoMessages[0]);
      return {
        mode: "info",
        title: "Ny melding",
        summary: `${first?.subject || first?.title || "Du har en ny melding i inbox."} · ${first?.kind || "Innkommende"}`,
        action: "Åpne innkommende",
        sectionKey: "civiInboxSection"
      };
    }

    const home = /** @type {any} */ (window.CivicationHome?.getState?.())?.home || null;
    if (home?.status !== "settled") {
      return {
        mode: "urgent",
        title: "Oppgave venter",
        summary: "Du må velge nabolag før hverdagen stabiliseres.",
        action: "Velg nabolag",
        sectionKey: "civiHomeStatus"
      };
    }

    if (hasBodyAction("civiWorkdaySection")) {
      return {
        mode: "urgent",
        title: "Oppgave venter",
        summary: "Arbeidsdagen inneholder en oppgave som venter på deg.",
        action: "Åpne oppgave",
        sectionKey: "civiWorkdaySection"
      };
    }

    if (hasBodyAction("civiDebateSection")) {
      return {
        mode: "urgent",
        title: "Oppgave venter",
        summary: "Debatten trenger svar for å holde momentum.",
        action: "Åpne hendelse",
        sectionKey: "civiDebateSection"
      };
    }

    if (hasBodyAction("civiPeopleSection")) {
      return {
        mode: "urgent",
        title: "Oppgave venter",
        summary: "En relasjon venter på et valg fra deg.",
        action: "Åpne hendelse",
        sectionKey: "civiPeopleSection"
      };
    }

    return {
      mode: "calm",
      title: "Ingen handling krever svar nå",
      summary: "Du kan utforske valgt livsområde i roligere tempo.",
      action: "Ingen handling nødvendig",
      sectionKey: null
    };
  }

  function ensureHomeControls() {
    // Kategori-navigasjonen ligger i den faste footeren. Ikke opprett en
    // ekstra tab-rad over panelene; innholdet skal starte høyere på mobil.
    return document.getElementById("civiLifeHomeControls");
  }

  function refreshCategoryNav() {
    const footer = document.querySelector(".civi-footer");
    if (!footer) return;

    Object.entries(CATEGORY_CONFIG).forEach(function ([key, item]) {
      let btn = footer.querySelector(`button[data-category="${key}"]`);
      if (!btn) {
        btn = document.createElement("button");
        btn.type = "button";
        btn.className = "civi-btn civi-category-tab";
        btn.dataset.category = key;
        btn.textContent = item.label;
        footer.appendChild(btn);
      }
      btn.classList.toggle("is-active", key === selectedCategory);
      btn.setAttribute("aria-label", item.label || key);
      if (key === selectedCategory) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
  }

  function applyCategoryFilter() {
    if (!selectedCategory) selectedCategory = getSelectedCategory();

    Object.entries(SECTION_CONFIG).forEach(function ([key, config]) {
      const section = resolveSection(key, config);
      if (!section) return;

      const shouldHide = config.hideFromGrid || config.category === "system" || config.category !== selectedCategory;
      section.classList.toggle("civi-hidden-by-category", shouldHide);
      section.dataset.civiLifeCategory = config.category || "system";
    });

    decorateLeisureEntry();
  }

  function decorateLeisureEntry() {
    const panels = document.querySelector(".civi-panels");
    if (!panels) return;
    const isCulture = selectedCategory === "kultur";
    const show = isCulture || selectedCategory === "fritid";
    let card = document.getElementById("civiLeisureEntry");
    if (!card && show) {
      card = document.createElement("article");
      card.id = "civiLeisureEntry";
      card.className = "civi-leisure-entry";
      card.innerHTML = '<h2></h2><p></p><button type="button" class="civi-btn" data-civi-leisure-entry>Se steder og arrangementer</button>';
      card.querySelector("button")?.addEventListener("click", function () {
        showLifeCategory("minDag", false);
        const found = window.CivicationSpatialDayBridge?.showLeisureDiscovery?.();
        if (!found) document.getElementById("civiDayHeading")?.focus();
      });
      panels.prepend(card);
    }
    if (!card) return;
    card.hidden = !show;
    if (!show || card.dataset.civiLifeCategory === selectedCategory) return;
    card.dataset.civiLifeCategory = selectedCategory;
    card.querySelector("h2").textContent = isCulture ? "Kultur i byen" : "Steder og aktiviteter";
    card.querySelector("p").textContent = isCulture
      ? "Se programmet for spilldatoen og steder du kan besøke."
      : "Se hva du rekker fra stedet du er, og hva som skjer i byen.";
  }

  function refreshTopActionCard() {
    const card = /** @type {HTMLElement} */ (ensureHomeControls()?.querySelector("#civiTopActionCard"));
    if (!card) return;

    const next = getTopAction();
    card.classList.toggle("is-urgent", next.mode === "urgent");
    card.classList.toggle("is-calm", next.mode !== "urgent");
    card.classList.toggle("is-milestone", next.tone === "milestone");

    card.querySelector(".civi-top-action-title").textContent = next.title;
    card.querySelector(".civi-top-action-summary").textContent = next.summary;
    card.querySelector(".civi-top-action-chip").textContent = next.chip
      || (next.tone === "milestone" ? "Milepæl" : (next.mode === "urgent" ? "Krever svar" : "Stabilt"));

    const actionBtn = /** @type {HTMLElement} */ (card.querySelector("[data-civi-top-action]"));
    actionBtn.textContent = next.action;
    // Never render an enabled button with no destination.
    actionBtn.disabled = !next.sectionKey;

    const openFromTopCard = function () {
      if (!next.sectionKey) return;
      const section = resolveSection(next.sectionKey, SECTION_CONFIG[next.sectionKey]);
      if (section) openPopup(section, SECTION_CONFIG[next.sectionKey]);
    };

    actionBtn.onclick = openFromTopCard;
    card.onclick = function (event) {
      const target = /** @type {Element} */ (event.target);
      if (target && target.closest("button")) return;
      openFromTopCard();
    };
  }


  function ensurePsychologyRoomCss() {
    if (document.getElementById("psychology-room-css")) return;
    const link = document.createElement("link");
    link.id = "psychology-room-css";
    link.rel = "stylesheet";
    link.href = "css/psychologyRoom.css?v=20261204-day-return";
    document.head.appendChild(link);
  }

  function loadPsychologyRoomScript() {
    return new Promise(function (resolve, reject) {
      if (window.PsychologyRoom?.open) {
        resolve();
        return;
      }
      const existing = document.getElementById("psychology-room-script");
      if (existing) {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", function (error) {
          existing.remove();
          reject(error);
        }, { once: true });
        return;
      }
      const script = document.createElement("script");
      script.id = "psychology-room-script";
      script.src = "js/psychologyRoom.js?v=20261204-day-return";
      script.onload = resolve;
      script.onerror = function (error) {
        script.remove();
        reject(error);
      };
      document.body.appendChild(script);
    });
  }

  async function openPsychologyRoom(fromDay = null) {
    ensurePsychologyRoomCss();
    if (!fromDay) closePopup();
    try {
      await loadPsychologyRoomScript();
      const room = /** @type {any} */ (window.PsychologyRoom);
      if (!room?.open) throw new Error("Psykologrommet mangler");
      return fromDay ? await room.open({ dayReturnTarget: fromDay }) : await room.open();
    } catch (error) {
      console.warn("[CivicationMiniSectionsUI.openPsychologyRoom]", error);
      if (!fromDay) window.showToast?.("Psykologrommet kunne ikke lastes");
      return false;
    }
  }

  function bindDayPsychology() {
    const opener = document.getElementById("btnCiviDayPsychology");
    const status = document.getElementById("civiDayPsychologyStatus");
    if (!opener || !status || opener.dataset.roomBound === "1") return;
    opener.dataset.roomBound = "1";
    opener.addEventListener("click", async function () {
      if (opener.getAttribute("aria-busy") === "true") return;
      opener.setAttribute("aria-busy", "true");
      status.textContent = "";
      try {
        if (!await openPsychologyRoom(opener)) {
          status.textContent = "Psykologrommet kunne ikke åpnes. Prøv igjen.";
        }
      } finally {
        opener.removeAttribute("aria-busy");
      }
    });
  }

  function ensureModal() {
    let modal = document.getElementById("civiSectionPopup");
    if (modal) return modal;

    modal = document.createElement("div");
    modal.id = "civiSectionPopup";
    modal.className = "civi-section-popup";
    modal.setAttribute("aria-hidden", "true");
    modal.innerHTML = `
      <div class="civi-section-popup-backdrop" data-civi-popup-close></div>
      <div class="civi-section-popup-panel" role="dialog" aria-modal="true" aria-labelledby="civiSectionPopupTitle">
        <div class="civi-section-popup-head">
          <div>
            <div class="civi-section-popup-kicker">Civication</div>
            <h2 id="civiSectionPopupTitle" tabindex="-1">Seksjon</h2>
          </div>
          <button type="button" class="civi-popup-close" data-civi-popup-close aria-label="Lukk">×</button>
        </div>
        <div id="civiSectionPopupBody" class="civi-section-popup-body"></div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelectorAll("[data-civi-popup-close]").forEach(function (el) {
      el.addEventListener("click", closePopup);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && modal.classList.contains("is-open")) {
        event.preventDefault();
        closePopup();
      } else if (event.key === "Tab" && modal.classList.contains("is-open")) {
        const controls = popupFocusables(modal);
        const first = controls[0];
        const last = controls[controls.length - 1];
        const active = document.activeElement;
        if (!first || !active || !controls.includes(/** @type {HTMLElement} */ (active)) || (event.shiftKey ? active === first : active === last)) {
          event.preventDefault();
          const target = (event.shiftKey ? last : first) || modal.querySelector("#civiSectionPopupTitle");
          /** @type {HTMLElement|null} */ (target)?.focus({ preventScroll: true });
        }
      }
    });

    return modal;
  }

  /** @param {HTMLElement} modal */
  function popupFocusables(modal) {
    return /** @type {HTMLElement[]} */ (Array.from(modal.querySelectorAll(
      '.civi-section-popup-panel button:not(:disabled), .civi-section-popup-panel a[href], '
      + '.civi-section-popup-panel input:not(:disabled), .civi-section-popup-panel select:not(:disabled), '
      + '.civi-section-popup-panel textarea:not(:disabled), .civi-section-popup-panel summary, '
      + '.civi-section-popup-panel [tabindex]'
    ))).filter((element) => element.tabIndex >= 0 && !element.matches(":disabled") && element.getClientRects().length > 0
      && !element.closest('[inert], [aria-hidden="true"]'));
  }

  function openPopup(section, config) {
    if (!section || !config) return;
    if (config.openMode === "psychologyRoom") {
      openPsychologyRoom();
      return;
    }

    const body = getDirectBody(section);
    if (!body) return;

    const currentModal = document.getElementById("civiSectionPopup");
    const replacingPopup = currentModal?.classList.contains("is-open") && currentModal.contains(document.activeElement);
    const trigger = replacingPopup ? activeModalTrigger : /** @type {HTMLElement|null} */ (document.activeElement);
    const returnSectionId = replacingPopup ? activeModalReturnSectionId : trigger?.closest("section[id]")?.id || "";
    closePopup();
    activeModalTrigger = trigger;
    activeModalReturnSectionId = returnSectionId;

    const modal = ensureModal();
    const title = modal.querySelector("#civiSectionPopupTitle");
    const host = modal.querySelector("#civiSectionPopupBody");

    // Popupen ligger utenfor seksjonen i DOM-en; kopier seksjonens
    // aksentfarge slik at fargemargen og kickeren matcher boksen som ble åpnet.
    const panel = /** @type {HTMLElement|null} */ (modal.querySelector(".civi-section-popup-panel"));
    if (panel) {
      const accent = getComputedStyle(section).getPropertyValue("--sec-accent").trim();
      if (accent) panel.style.setProperty("--sec-accent", accent);
      else panel.style.removeProperty("--sec-accent");
    }

    activeModalSection = section;
    activeModalBody = body;

    if (title) title.textContent = `${config.accent || ""} ${config.label || "Seksjon"}`.trim();

    // Kickeren viser livsområdet (Personlig, Karriere, …) i stedet for
    // statisk «Civication» — fargen på popupen matcher allerede området.
    const kicker = modal.querySelector(".civi-section-popup-kicker");
    if (kicker) {
      const categories = /** @type {Record<string, { label?: string }>} */ (CATEGORY_CONFIG);
      const categoryLabel = config.category && config.category !== "system"
        ? categories[config.category]?.label || ""
        : (config.category === "system" ? "System" : "");
      kicker.textContent = categoryLabel || "Civication";
    }

    if (host) host.appendChild(body);

    body.classList.add("is-in-popup");
    modal.classList.add("is-open");
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("civi-popup-open");
    /** @type {HTMLElement|null} */ (title)?.focus({ preventScroll: true });
  }

  function closePopup() {
    const modal = document.getElementById("civiSectionPopup");
    const active = document.activeElement;
    const restoreFocus = modal?.classList.contains("is-open") && (modal.contains(active) || active === document.body);
    const trigger = activeModalTrigger;
    const returnSectionId = activeModalReturnSectionId;
    activeModalTrigger = null;
    activeModalReturnSectionId = "";

    // Hvis nabolagsvelgeren var innebygd i popupen, lukk og flytt den tilbake
    // til verdenslaget slik at den ikke blir liggende igjen som skjult innhold.
    if (modal && modal.querySelector("#districtModal")) {
      window.closeDistrictSelector?.();
    }

    if (activeModalSection && activeModalBody) {
      activeModalBody.classList.remove("is-in-popup");
      activeModalSection.appendChild(activeModalBody);
    }

    activeModalSection = null;
    activeModalBody = null;

    if (modal) {
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
    }

    document.body.classList.remove("civi-popup-open");
    window.CivicationMiniSectionsUI?.refresh?.();
    if (restoreFocus) {
      // Live inbox updates can replace the original Min dag shortcut while
      // this dialog is open. Return to its section heading in that case.
      const target = trigger?.isConnected && !trigger.matches(":disabled")
        && !trigger.closest('[inert], [aria-hidden="true"]') && trigger.getClientRects().length > 0
        ? trigger : document.getElementById(returnSectionId)?.querySelector("h2, h3");
      if (target && target.getClientRects().length > 0) {
        if (target !== trigger) target.setAttribute("tabindex", "-1");
        /** @type {HTMLElement} */ (target).focus({ preventScroll: true });
      }
    }
  }

  function ensureMiniStructure(section, key, config) {
    if (!section || section.dataset.civiMiniReady === "1") return;
    if (section.id === "civiDashboardSection") return;
    if (config.noMiniCard || section.id === "civiLifestorySection") return;

    const existingChildren = Array.from(section.childNodes);
    const body = document.createElement("div");
    body.className = "civi-section-body";
    existingChildren.forEach(function (node) {
      body.appendChild(node);
    });

    const card = document.createElement("div");
    card.className = "civi-mini-card";
    card.setAttribute("role", config.openMode === "psychologyRoom" ? "button" : "group");
    if (config.openMode === "psychologyRoom") {
      card.tabIndex = 0;
      card.setAttribute("aria-label", `${config.label || "Seksjon"}: ${config.action || "Åpne"}`);
    }

    card.innerHTML = `
      <div class="civi-mini-title-row">
        <span class="civi-mini-accent" aria-hidden="true">${config.accent || "•"}</span>
        <h2>${config.label || "Seksjon"}</h2>
      </div>
      <div class="civi-mini-summary" data-civi-mini-summary>—</div>
      <div class="civi-mini-details" data-civi-mini-details></div>
      <div class="civi-mini-status" data-civi-mini-status>Ingen valg</div>
      <button type="button" class="civi-mini-action" data-civi-mini-open>Åpne</button>
    `;

    section.appendChild(card);
    section.appendChild(body);
    section.dataset.civiMiniReady = "1";
    section.dataset.civiMiniKey = key;
    section.dataset.civiLifeCategory = config.category || "system";

    card.addEventListener("click", function (event) {
      const target = /** @type {Element} */ (event.target);
      if (target && target.closest("button")) return;
      openPopup(section, config);
    });

    card.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      openPopup(section, config);
    });

    card.querySelector("[data-civi-mini-open]")?.addEventListener("click", function () {
      openPopup(section, config);
    });
  }

  function refreshSummaries() {
    Object.entries(SECTION_CONFIG).forEach(function ([key, config]) {
      const section = resolveSection(key, config);
      if (!section || section.dataset.civiMiniReady !== "1") return;

      const miniCard = getDirectMiniCard(section);
      const summaryEl = miniCard?.querySelector("[data-civi-mini-summary]");
      const detailsEl = miniCard?.querySelector("[data-civi-mini-details]");
      const statusEl = miniCard?.querySelector("[data-civi-mini-status]");
      const actionEl = miniCard?.querySelector("[data-civi-mini-open]");
      const source = getSectionSource(section, config);

      let summary = "—";
      try {
        summary = config.summary?.() || config.empty || "—";
      } catch {
        summary = config.empty || "—";
      }

      const childCount = source ? source.children.length : 0;
      const hasText = source ? String(source.textContent || "").trim().length > 0 : false;
      const urgent = hasActionRequired(section, config);

      section.classList.toggle("needs-feedback", urgent);
      section.classList.toggle("is-info", !urgent && hasText);
      section.classList.toggle("is-empty", !urgent && !hasText);
      // Hviletilstand: kortet viser bare plassholdertekst («Ingen aktiv
      // rolle ennå.») og skal ikke se like «aktivt» ut som ekte innhold.
      section.classList.toggle("is-idle", !urgent && summary === (config.empty || "—"));

      if (summaryEl) summaryEl.textContent = summary;

      const detailLines = (() => {
        try {
          const lines = typeof config.details === "function" ? config.details() : [];
          return uniqueDetailLines(lines, summary);
        } catch {
          return [];
        }
      })();

      if (detailsEl) {
        detailsEl.innerHTML = "";
        detailLines.forEach(function (line) {
          const row = document.createElement("div");
          row.className = "civi-mini-detail-line";
          row.textContent = line;
          detailsEl.appendChild(row);
        });
      }

      if (statusEl) {
        if (urgent) statusEl.textContent = "Krever tilbakemelding";
        else if (childCount > 0) statusEl.textContent = `${childCount} element${childCount === 1 ? "" : "er"}`;
        else if (hasText) statusEl.textContent = "Har innhold";
        else statusEl.textContent = "Ingen handling nå";
      }

      if (actionEl) {
        actionEl.textContent = urgent
          ? (config.urgentAction || "Svar nå")
          : (config.action || "Åpne");
      }
    });

    refreshTopActionCard();
    applyCategoryFilter();
  }

  let footerNavBound = false;

  /* Footeren er primærnavigasjonen: kartknappen beholder eksisterende
     kart-handlerne, mens kategoriknappene bruker samme state/filter som de
     tidligere topp-tabsene. */
  function bindFooterNav() {
    if (footerNavBound) return;
    const footer = document.querySelector(".civi-footer");
    if (!footer) return;
    footerNavBound = true;

    footer.addEventListener("click", function (event) {
      const target = /** @type {Element} */ (event.target);
      const btn = target?.closest?.("button[data-category]");
      if (!btn || !footer.contains(btn)) return;

      const category = btn.getAttribute("data-category") || "";
      if (!CATEGORY_CONFIG[category]) return;

      showLifeCategory(category);
    });
  }

  function showLifeCategory(category, scroll = true) {
    // Kartet, kategoriene og lenken til fritid bruker samme navigasjon.
    document.body.classList.remove("civi-mapmode");
    setSelectedCategory(category);
    refreshCategoryNav();
    refreshSummaries();
    if (!scroll) return;
    const firstVisible = document.querySelector(`.civi-panels > [data-civi-life-category="${category}"]:not(.civi-hidden-by-category):not([hidden])`);
    firstVisible?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }

  function bootMiniSections() {
    document.body.classList.add("civi-mini-mode");
    ensureModal();
    ensureHomeControls();
    bindFooterNav();
    bindDayPsychology();
    const dayMap = document.getElementById("btnCiviDayMap");
    if (dayMap && dayMap.dataset.mapBound !== "1") {
      dayMap.dataset.mapBound = "1";
      dayMap.addEventListener("click", () => {
        const map = document.getElementById("btnCiviMap");
        map?.click();
        map?.focus({ preventScroll: true });
      });
    }

    if (!selectedCategory) setSelectedCategory(getSelectedCategory());

    Object.entries(SECTION_CONFIG).forEach(function ([key, config]) {
      const section = resolveSection(key, config);
      ensureMiniStructure(section, key, config);
    });

    refreshTopActionCard();
    refreshCategoryNav();
    refreshSummaries();
    applyCategoryFilter();
  }

  function scheduleRefresh() {
    window.setTimeout(function () {
      bootMiniSections();
      refreshSummaries();
    }, 0);
    window.setTimeout(refreshSummaries, 140);
    window.setTimeout(refreshSummaries, 520);
  }

  window.CivicationMiniSectionsUI = {
    boot: bootMiniSections,
    refresh: refreshSummaries,
    openPopup,
    closePopup,
    ownsTopAction: true
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scheduleRefresh);
  } else {
    scheduleRefresh();
  }

  [
    "civi:dataReady",
    "civi:booted",
    "updateProfile",
    "civi:homeChanged",
    "civiPublicUpdated",
    "civi:psychologyCompetence"
  ].forEach(function (eventName) {
    window.addEventListener(eventName, scheduleRefresh);
  });

  // This module owns the top card. Mail and phase changes also need to
  // refresh it; the inbox renderer intentionally no longer writes that card.
  ["civi:inboxChanged", "civi:dayPhaseChanged"].forEach(function (eventName) {
    window.addEventListener(eventName, refreshTopActionCard);
  });
})();

