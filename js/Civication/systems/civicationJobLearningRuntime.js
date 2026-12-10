// js/Civication/systems/civicationJobLearningRuntime.js
// CivicationJobLearningRuntime — job learning view model for the active role.
//
// Prinsipp:
// - Dette er IKKE career outcome. Career outcome (PROMOTED/STAGNATED/FIRED) handler
//   om hva som skjer med ARBEIDSFORHOLDET, og eies fortsatt av
//   CivicationCareerOutcomeRuntime.
// - Denne filen handler om JOB LEARNING: hva spilleren faktisk har lært av jobben.
//   De to begrepene er bevisst teknisk adskilt i hver sin fil.
// - Et selvstendig mål i jobbspillet er å bli i en jobb lenge nok til å lære det
//   jobben kan lære deg. Forfremmelse er derfor ikke det samme som å være utlært,
//   og det å bli værende er ikke automatisk stagnasjon.
// - Dette er foreløpig en ren view model/status som leser eksisterende state. Det er
//   IKKE en full progresjonsmotor. Faktisk læringsprogresjon per rolle, mastery
//   thresholds og nyttig/ikke-nyttig jobbdata er bevisst utsatt til senere.

(function () {
  "use strict";

  // Antall planlagte læringssteg en typisk rolle gir før den regnes som utlært.
  // Bevisst frikoblet fra career outcome sin plan-fullføring: en kort plan kan
  // fullføres (og gi forfremmelse) før spilleren faktisk er utlært.
  const DEFAULT_MASTERY_THRESHOLD = 6;

  // Andel av mastery_threshold som markerer at spilleren begynner å bli utlært.
  const NEARING_RATIO = 0.6;
  const ANSWER_MIDDLEWARE_NAME = "job_learning_runtime";
  const ANSWER_MIDDLEWARE_PRIORITY = 60;
  const ANSWER_MIDDLEWARE_QUEUE_KEY = "__civicationChoiceAnswerMiddlewareQueue";

  // Et tydelig sted å forberede jobb-metadata. Reelle per-rolle-profiler kan legges i
  // data/Civication/jobLearningProfiles.json og registreres via registerProfiles().
  // Standardprofilen brukes når en rolle ikke har egne læringsdata ennå.
  const DEFAULT_PROFILE = {
    learning_value: "standard", // "high" | "standard" | "low"
    teaches: [],
    mastery_threshold: DEFAULT_MASTERY_THRESHOLD,
    usefulness: "standard", // "high" | "standard" | "low"
    transferable_skills: [],
    dead_end_risk: "low" // "low" | "medium" | "high" eller 0..1
  };

  const LEARNING_LABELS = {
    still_learning: "Jobben lærer deg fortsatt noe",
    nearing_mastery: "Du begynner å bli utlært",
    mastered: "Utlært i rollen",
    low_value: "Lite nyttig læring igjen",
    routine: "Rutine uten utvikling"
  };

  const CAREER_READINESS_LABELS = {
    none: "Ingen karrieregrunnlag fra jobblæring ennå",
    building: "Du bygger ferdigheter som kan brukes videre",
    ready_for_next_step: "Du har ferdigheter som kan brukes videre",
    strong: "Sterk læring fra tidligere roller"
  };

  const CAREER_READINESS_DETAILS = {
    none: "Mestre en rolle eller lås opp ferdigheter før jobblæringen gir et tydelig karrieregrunnlag.",
    building: "Du har begynt å bygge erfaring i rollen, men har ikke mestret en rolle ennå.",
    ready_for_next_step: "Du har mestret rollen og tatt med deg ferdigheter som kan kvalifisere for mer ansvar.",
    strong: "Du har flere mestrede roller eller mange overførbare ferdigheter som kan støtte videre karrierevalg."
  };

  const LEARNING_DETAILS = {
    still_learning: "Rollen har fortsatt noe å lære deg. Å bli værende kan være verdt det en stund til.",
    nearing_mastery: "Du har lært det meste rollen kan lære deg. Snart er det lite nytt igjen.",
    mastered: "Du har lært det denne rollen kan lære deg. Videre læring må komme fra en ny rolle eller mer ansvar.",
    low_value: "Denne rollen lærer deg lite nyttig. Tiden gir lønn, men lite ny, overførbar kompetanse.",
    routine: "Rollen gjentar seg uten utvikling. Dette er rutine, ikke ny læring."
  };

  // In-memory registry of per-role learning profiles. Populated best-effort from
  // data/Civication/jobLearningProfiles.json and/or registerProfiles(). The view
  // model never blocks on this — it just reads whatever is registered, or defaults.
  /** @type {Record<string, any>} */
  let PROFILE_REGISTRY = {};

  function norm(value) {
    return String(value || "").trim();
  }

  function slugify(value) {
    return norm(value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 80);
  }

  function getState() {
    return window.CivicationState?.getState?.() || {};
  }

  function setState(patch) {
    return window.CivicationState?.setState?.(patch || {}) || null;
  }

  function getActive() {
    return window.CivicationState?.getActivePosition?.() || null;
  }

  function resolveRoleScope(active) {
    const resolver = window.CivicationCareerRoleResolver?.resolveCareerRoleScope;
    if (typeof resolver === "function") {
      const resolved = norm(resolver(active));
      if (resolved && resolved !== "unknown") return resolved;
    }
    return slugify(active?.role_key || active?.title || active?.role_id || active?.career_id || "");
  }

  // Normalize dead_end_risk into a 0..1 number regardless of input shape.
  function deadEndRiskLevel(value) {
    const raw = norm(value).toLowerCase();
    if (raw === "high") return 1;
    if (raw === "medium" || raw === "mid") return 0.5;
    if (raw === "low") return 0;
    const n = Number(value);
    if (Number.isFinite(n)) return Math.max(0, Math.min(1, n));
    return 0;
  }

  // Normalize a profile into the "high" | "standard" | "low" learning value bucket.
  function normalizeLearningValue(profile) {
    const explicit = norm(profile?.learning_value).toLowerCase();
    if (["high", "standard", "low"].includes(explicit)) return explicit;

    const usefulness = norm(profile?.usefulness).toLowerCase();
    if (deadEndRiskLevel(profile?.dead_end_risk) >= 0.66) return "low";
    if (usefulness === "low") return "low";
    if (usefulness === "high") return "high";
    return "standard";
  }

  function mergeObject(base, override) {
    return {
      ...(base && typeof base === "object" ? base : {}),
      ...(override && typeof override === "object" ? override : {})
    };
  }

  // Resolve the learning profile for the active role. Sources, in priority order:
  // 1. metadata embedded on the active position (active.job_learning / learning_meta)
  // 2. a registry entry keyed by role scope / role_id / career_id
  // 3. the registry "default" entry (if any)
  // 4. the built-in DEFAULT_PROFILE
  function getLearningProfile(active) {
    const scope = resolveRoleScope(active);
    const registry = PROFILE_REGISTRY && typeof PROFILE_REGISTRY === "object" ? PROFILE_REGISTRY : {};
    const fromRegistry =
      registry[scope] ||
      registry[norm(active?.role_id)] ||
      registry[slugify(active?.role_id)] ||
      registry[norm(active?.career_id)] ||
      null;
    const embedded = active?.job_learning || active?.learning_meta || null;

    let profile = mergeObject(DEFAULT_PROFILE, registry.default);
    profile = mergeObject(profile, fromRegistry);
    profile = mergeObject(profile, embedded);
    return profile;
  }

  // How many learning-bearing steps the player has taken in the current role.
  // Read from existing mail progression state; tolerant of partial/legacy shapes.
  function getStepsTaken(state) {
    const candidates = [
      state?.mail_plan_progress,
      state?.mail_system,
      state?.mail_runtime_v1
    ];
    for (const source of candidates) {
      if (source && typeof source === "object" && Number.isFinite(Number(source.step_index))) {
        return Math.max(0, Number(source.step_index));
      }
    }
    return 0;
  }

  // ---------------------------------------------------------------------------
  // Persisted per-role job learning progress (PR 980).
  //
  // job_learning_progress is a separate, role-keyed state slice that answers one
  // question: how far has the player come in LEARNING this role? It is keyed by the
  // same canonical key as jobLearningProfiles / the audit (role_id, e.g.
  // "naer_arbeider"). It deliberately does NOT live inside career_outcome_state and
  // never uses career outcome status as a source of mastery.
  //
  // Shape per role:
  //   { steps, mastered, learned_at, last_updated_day, unlocked_teaches, unlocked_skills }
  // ---------------------------------------------------------------------------

  const PROGRESS_KEY = "job_learning_progress";

  // Canonical learning role key. role_id first — that is how jobLearningProfiles and
  // auditJobLearningProfiles key roles — then fall back to the same scope/slug the
  // profile lookup uses, so progress and profile always agree in production.
  function resolveLearningRoleKey(active) {
    const roleId = norm(active?.role_id);
    if (roleId) return roleId;
    return resolveRoleScope(active);
  }

  // Coerce any stored/legacy entry into a safe, fully-formed entry (also produces the
  // default entry from {} / missing input). Never throws.
  function validLearningAnchor(value) {
    if (!Number.isSafeInteger(value?.dayIndex) || value.dayIndex < 1
        || typeof value.dateISO !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.dateISO)) return false;
    const date = new Date(value.dateISO + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value.dateISO;
  }

  // Dated evidence is a bounded subset of existing counted mail IDs.
  function normalizeDatedMailReceipts(raw, countedIds) {
    if (!Array.isArray(raw)) return [];
    const ids = new Set(countedIds), unique = new Map(), conflicts = new Set();
    for (const row of raw) {
      if (!row || typeof row.mailId !== "string" || !row.mailId.trim()
          || !ids.has(row.mailId) || !validLearningAnchor(row)) continue;
      const old = unique.get(row.mailId);
      if (old && (old.dayIndex !== row.dayIndex || old.dateISO !== row.dateISO)) conflicts.add(row.mailId);
      else if (!old) unique.set(row.mailId, { mailId: row.mailId, dayIndex: row.dayIndex, dateISO: row.dateISO });
    }
    return [...unique.values()].filter(row => !conflicts.has(row.mailId)).slice(-200);
  }

  function normalizeProgressEntry(raw) {
    const e = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    const steps = Math.max(0, Math.floor(Number(e.steps) || 0));
    const countedIds = Array.isArray(e.counted_mail_ids) ? e.counted_mail_ids.filter(x => typeof x === "string") : [];
    return {
      steps,
      mastered: e.mastered === true,
      learned_at: e.learned_at || null,
      last_updated_day: (e.last_updated_day === 0 || e.last_updated_day) ? e.last_updated_day : null,
      unlocked_teaches: Array.isArray(e.unlocked_teaches) ? e.unlocked_teaches.filter((x) => typeof x === "string") : [],
      unlocked_skills: Array.isArray(e.unlocked_skills) ? e.unlocked_skills.filter((x) => typeof x === "string") : [],
      // Mail ids already counted toward learning, so re-answers/replays never double count.
      counted_mail_ids: countedIds,
      ...(Array.isArray(e.dated_mail_receipts_v1) ? {
        dated_mail_receipts_v1: normalizeDatedMailReceipts(e.dated_mail_receipts_v1, countedIds)
      } : {})
    };
  }

  function getProgressMap(state) {
    const map = state && typeof state === "object" ? state[PROGRESS_KEY] : null;
    return map && typeof map === "object" && !Array.isArray(map) ? map : {};
  }

  function masteryThresholdFor(active) {
    const profile = getLearningProfile(active);
    return Math.max(1, Number(profile?.mastery_threshold) || DEFAULT_MASTERY_THRESHOLD);
  }

  function uniqueStrings(items) {
    const seen = new Set();
    const out = [];
    for (const item of Array.isArray(items) ? items : []) {
      const value = norm(item);
      if (!value) continue;
      const key = value.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(value);
    }
    return out;
  }

  function getUnlockedJobSkills(state) {
    const map = getProgressMap(state);
    const skills = [];
    for (const rawEntry of Object.values(map)) {
      const entry = normalizeProgressEntry(rawEntry);
      skills.push(...entry.unlocked_skills);
    }
    return uniqueStrings(skills);
  }

  function getMasteredJobRoles(state, active) {
    const map = getProgressMap(state);
    const mastered = [];

    for (const [key, rawEntry] of Object.entries(map)) {
      const entry = normalizeProgressEntry(rawEntry);
      if (entry.mastered === true) mastered.push(key);
    }

    // Legacy/in-flight state may have enough active-role steps for mastery before a
    // stored `mastered` flag exists. Surface that as a learning signal for the active
    // role only; never infer mastery from career_outcome_state.
    const activeKey = resolveLearningRoleKey(active);
    if (activeKey && isJobMastered(state, active)) mastered.push(activeKey);

    return uniqueStrings(mastered);
  }

  function getCurrentRoleUnlockedSkills(state, active) {
    const entry = getJobLearningProgress(state, active);
    return entry ? uniqueStrings(entry.unlocked_skills) : [];
  }

  function hasAnyJobLearningProgress(state) {
    const map = getProgressMap(state);
    return Object.values(map).some(function (rawEntry) {
      const entry = normalizeProgressEntry(rawEntry);
      return entry.steps > 0 || entry.mastered === true || entry.unlocked_skills.length > 0 || entry.unlocked_teaches.length > 0;
    });
  }

  function deriveCareerReadinessLevel(state, masteredRoles, unlockedSkills) {
    const masteredCount = masteredRoles.length;
    const skillCount = unlockedSkills.length;
    if (masteredCount > 1 || skillCount >= 6) return "strong";
    if (masteredCount >= 1 || skillCount >= 3) return "ready_for_next_step";
    if (hasAnyJobLearningProgress(state)) return "building";
    return "none";
  }

  // A narrow, pure career-readiness signal built only from job_learning_progress.
  // This is not a career outcome and never reads/writes career_outcome_state:
  // PROMOTED/STAGNATED/FIRED remain owned by CivicationCareerOutcomeRuntime.
  function getCareerLearningSignals(state, active) {
    const s = state && typeof state === "object" ? state : {};
    const activePosition = active !== undefined ? active : getActive();
    const masteredRoles = getMasteredJobRoles(s, activePosition);
    const unlockedSkills = getUnlockedJobSkills(s);
    const currentRoleKey = resolveLearningRoleKey(activePosition);
    const currentRoleUnlockedSkills = getCurrentRoleUnlockedSkills(s, activePosition);
    const profile = getLearningProfile(activePosition);
    const profileSkills = Array.isArray(profile?.transferable_skills) ? profile.transferable_skills : [];
    const currentRoleMastered = !!currentRoleKey && masteredRoles.includes(currentRoleKey);
    const currentRoleHasTransferableSkills = currentRoleUnlockedSkills.length > 0 || uniqueStrings(profileSkills).length > 0;
    const readinessLevel = deriveCareerReadinessLevel(s, masteredRoles, unlockedSkills);

    return {
      hasCareerLearningSignals: readinessLevel !== "none",
      masteredRoles,
      unlockedSkills,
      currentRoleMastered,
      currentRoleHasTransferableSkills,
      readinessLevel,
      readinessLabel: CAREER_READINESS_LABELS[readinessLevel] || "",
      readinessDetail: CAREER_READINESS_DETAILS[readinessLevel] || ""
    };
  }

  function getJobLearningCareerReadiness(state, active) {
    return getCareerLearningSignals(state, active);
  }

  // Stored progress entry for the active role, normalized — or null when there is no
  // role key or no stored entry yet (so callers can fall back to mail progress).
  function getJobLearningProgress(state, active) {
    const key = resolveLearningRoleKey(active);
    if (!key) return null;
    const map = getProgressMap(state);
    if (!Object.prototype.hasOwnProperty.call(map, key)) return null;
    return normalizeProgressEntry(map[key]);
  }

  // Stored steps for the active role, or null when no stored progress exists.
  function getJobLearningSteps(state, active) {
    const entry = getJobLearningProgress(state, active);
    return entry ? entry.steps : null;
  }

  // Effective learning steps: stored progress wins, else tolerant mail-progress
  // fallback, else 0. This is the single source the view model and isJobMastered use.
  function resolveEffectiveSteps(state, active) {
    const stored = getJobLearningSteps(state, active);
    return stored != null ? stored : getStepsTaken(state);
  }

  // Mastery is purely steps >= mastery_threshold. Never derived from career outcome.
  function isJobMastered(state, active) {
    return resolveEffectiveSteps(state, active) >= masteryThresholdFor(active);
  }

  // Ensure a progress entry exists for the active role. Pure: returns a patch with a
  // freshly-copied map plus the resolved key/entry; does not mutate the input state.
  function ensureJobLearningProgressEntry(state, active) {
    const key = resolveLearningRoleKey(active);
    const map = { ...getProgressMap(state) };
    if (!key) return { key: "", entry: null, [PROGRESS_KEY]: map };
    const entry = normalizeProgressEntry(map[key]);
    map[key] = entry;
    return { key, entry, [PROGRESS_KEY]: map };
  }

  // Merge previously-unlocked strings with a profile-sourced list, deduped and capped.
  // Used to populate "what the player took with them" once a role is mastered. Sticky
  // and idempotent: re-running never duplicates or drops already-unlocked entries.
  function unlockList(prev, source, cap) {
    const base = Array.isArray(prev) ? prev.filter((s) => typeof s === "string" && s.trim()) : [];
    const add = Array.isArray(source) ? source.filter((s) => typeof s === "string" && s.trim()) : [];
    return [...new Set([...base, ...add])].slice(0, cap);
  }

  // Deterministically advance learning progress for the active role. Pure: returns a
  // state patch ({ job_learning_progress }) the caller applies via CivicationState
  // .setState. Creates the entry if missing, clamps steps at >= 0, sets mastered when
  // the threshold is reached, and never touches career_outcome_state. When (and only
  // when) the role is mastered, it unlocks the profile's teaches / transferable_skills
  // into the entry — idempotently, so further steps never duplicate them.
  //
  // options: { delta = 1, day = <unchanged>, now = <ISO> }
  function markJobLearningStep(state, active, options) {
    const opts = options && typeof options === "object" ? options : {};
    const key = resolveLearningRoleKey(active);
    const map = { ...getProgressMap(state) };
    if (!key) return { [PROGRESS_KEY]: map };

    const prev = normalizeProgressEntry(map[key]);
    const delta = Number.isFinite(Number(opts.delta)) ? Math.floor(Number(opts.delta)) : 1;
    const steps = Math.max(0, prev.steps + delta);
    const profile = getLearningProfile(active);
    const threshold = Math.max(1, Number(profile?.mastery_threshold) || DEFAULT_MASTERY_THRESHOLD);
    const mastered = steps >= threshold;
    const day = (opts.day === 0 || opts.day) ? opts.day : prev.last_updated_day;

    map[key] = {
      ...prev,
      steps,
      mastered,
      learned_at: mastered ? (prev.learned_at || opts.now || new Date().toISOString()) : null,
      last_updated_day: day,
      // Unlock at mastery only; never revoke what was already unlocked.
      unlocked_teaches: mastered ? unlockList(prev.unlocked_teaches, profile?.teaches, 6) : prev.unlocked_teaches,
      unlocked_skills: mastered ? unlockList(prev.unlocked_skills, profile?.transferable_skills, 12) : prev.unlocked_skills
    };

    return { [PROGRESS_KEY]: map };
  }

  // ---------------------------------------------------------------------------
  // Wiring: grant +1 learning step when a job mail that advances the role plan is
  // answered. Deliberately narrow (PR scope): only mails that ALREADY count as role
  // plan progression, idempotent per mail id, and never the terminal outcome mail.
  // ---------------------------------------------------------------------------

  // Does answering this mail represent real learning in the active role? We reuse the
  // exact same signal the role plan uses to advance ("planned" source, or a daily mail
  // flagged to advance the plan), and explicitly exclude the terminal outcome mail.
  function shouldMailGrantLearning(eventObj) {
    const sourceType = norm(eventObj?.source_type || eventObj?.role_content_meta?.source_type);
    if (sourceType === "role_outcome") return false;
    if (norm(eventObj?.mail_class) === "career_outcome") return false;
    if (sourceType === "planned") return true;
    return eventObj?.daily_mail_meta?.advances_role_plan === true;
  }

  function currentLearningDay() {
    try {
      const clock = window.CivicationCalendar?.getClock?.();
      const day = clock?.dayIndex;
      return Number.isSafeInteger(day) && day > 0 ? day : null;
    } catch (_err) {
      return null;
    }
  }

  // Build a state patch granting one learning step for an answered mail, or null when
  // the mail does not qualify, there is no role, or the mail was already counted.
  function recordJobLearningForAnsweredMail(state, active, eventObj, options) {
    if (!shouldMailGrantLearning(eventObj)) return null;

    const key = resolveLearningRoleKey(active);
    if (!key) return null;

    const mailId = norm(eventObj?.id);
    const prev = normalizeProgressEntry(getProgressMap(state)[key]);
    if (mailId && prev.counted_mail_ids.includes(mailId)) return null; // idempotent

    const opts = options && typeof options === "object" ? options : {};
    const patch = markJobLearningStep(state, active, { delta: 1, day: opts.day, now: opts.now });

    if (mailId) {
      const entry = patch[PROGRESS_KEY][key];
      entry.counted_mail_ids = [...new Set([...prev.counted_mail_ids, mailId])].slice(-200);
      const gameDay = opts.gameDay;
      if (Array.isArray(prev.dated_mail_receipts_v1) || (validLearningAnchor(gameDay) && gameDay.dayIndex === opts.day)) {
        const dated = [...(prev.dated_mail_receipts_v1 || [])];
        if (validLearningAnchor(gameDay) && gameDay.dayIndex === opts.day) {
          dated.push({ mailId, dayIndex: gameDay.dayIndex, dateISO: gameDay.dateISO });
        }
        entry.dated_mail_receipts_v1 = normalizeDatedMailReceipts(dated, entry.counted_mail_ids);
      }
    }
    return patch;
  }

  function getDocumentedLearningHistory(state, roleKey) {
    const entry = normalizeProgressEntry(getProgressMap(state)[roleKey]);
    const ids = [...new Set(entry.counted_mail_ids.filter(id => id.trim()))];
    const receipts = (entry.dated_mail_receipts_v1 || []).slice().sort((a,b) => a.dayIndex-b.dayIndex || a.mailId.localeCompare(b.mailId));
    const dayDates = new Map(), dateDays = new Map(), badDays = new Set(), badDates = new Set();
    for (const row of receipts) {
      if (dayDates.has(row.dayIndex) && dayDates.get(row.dayIndex) !== row.dateISO) badDays.add(row.dayIndex);
      if (dateDays.has(row.dateISO) && dateDays.get(row.dateISO) !== row.dayIndex) badDates.add(row.dateISO);
      dayDates.set(row.dayIndex, row.dateISO); dateDays.set(row.dateISO, row.dayIndex);
    }
    const confirmed = receipts.filter(r => !badDays.has(r.dayIndex) && !badDates.has(r.dateISO));
    const days = [...new Set(confirmed.map(r => r.dayIndex))];
    const threshold = masteryThresholdFor({role_id:roleKey});
    const mastery = entry.mastered === true && entry.steps >= threshold && ids.length >= threshold;
    // Local learning milestones, not credentials, attendance hours or job eligibility.
    const level = mastery && days.length >= 3 ? "documented_mastery" : days.length >= 3 ? "multi_day_practice"
      : ids.length ? "documented_learning" : "not_documented";
    return { roleKey, documentedCount:ids.length, datedCount:confirmed.length,
      undatedCount:ids.length-confirmed.length, practiceDays:days.length,
      firstDate:confirmed[0]?.dateISO || null, lastDate:confirmed[confirmed.length-1]?.dateISO || null,
      masteryThreshold:threshold, level, receipts:confirmed };
  }

  function stagnationFlagSet(state) {
    const flags = Array.isArray(state?.mail_branch_state?.flags)
      ? state.mail_branch_state.flags.map(norm)
      : [];
    return new Set(flags).has("career_stagnated");
  }

  // Pure decision: given the learning signals, what is the learning status?
  // Deliberately independent of career_outcome_state.status. "utlært" (mastered)
  // can be reported even when there is no career outcome at all.
  function deriveLearningStatus({ progress, jobMastered, lowValue, stagnated }) {
    if (jobMastered) {
      // Utlært + stagnasjon = rutine uten utvikling. Uten stagnasjon er det bare
      // å være utlært, som ikke i seg selv er negativt.
      return stagnated ? "routine" : "mastered";
    }
    if (lowValue) return "low_value";
    if (progress >= NEARING_RATIO) return "nearing_mastery";
    return "still_learning";
  }

  /**
   * Pure, DOM-free job learning view model for the active role.
   *
   * Reads existing mail-progression state and an optional per-role learning
   * profile, and returns a small status object the UI can render directly.
   * Tolerates empty / partial / malformed state without throwing. Never reads
   * career_outcome_state to decide whether the job is mastered — career outcome
   * and job learning are kept separate on purpose.
   *
   * @param {any} [state] Civication state object.
   * @param {any} [active] Active position; falls back to CivicationState when omitted.
   */
  function getJobLearningViewModel(state, active) {
    const s = state && typeof state === "object" ? state : {};
    const activePosition = active !== undefined ? active : getActive();

    const profile = getLearningProfile(activePosition);
    const learningValue = normalizeLearningValue(profile);
    const lowValue = learningValue === "low";

    const masteryThreshold = Math.max(1, Number(profile?.mastery_threshold) || DEFAULT_MASTERY_THRESHOLD);
    // Persisted job_learning_progress wins; otherwise tolerant mail-progress fallback.
    const stepsTaken = resolveEffectiveSteps(s, activePosition);
    const progress = Math.max(0, Math.min(1, stepsTaken / masteryThreshold));

    // Skills/lessons the player has already taken with them, unlocked at mastery.
    const storedEntry = getJobLearningProgress(s, activePosition);
    const unlockedTeaches = storedEntry ? storedEntry.unlocked_teaches : [];
    const unlockedSkills = storedEntry ? storedEntry.unlocked_skills : [];

    // jobMastered is a LEARNING signal (steps vs threshold), never a career outcome
    // signal. A PROMOTED player is not automatically "utlært".
    const jobMastered = stepsTaken >= masteryThreshold;
    const stagnated = stagnationFlagSet(s);

    // There is a learning picture to show whenever there is an active role context
    // or any recorded progression. Otherwise there is nothing meaningful to surface.
    const hasLearningState = !!activePosition || stepsTaken > 0;

    if (!hasLearningState) {
      return {
        hasLearningState: false,
        learningStatus: "",
        learningLabel: "",
        learningDetail: "",
        jobMastered: false,
        jobHasMoreToTeach: false,
        jobLearningValue: learningValue,
        masteryThreshold,
        stepsTaken,
        progress,
        teaches: Array.isArray(profile?.teaches) ? profile.teaches.slice(0, 6) : [],
        unlockedTeaches,
        unlockedSkills,
        careerReadiness: {
          level: "none",
          label: CAREER_READINESS_LABELS.none,
          detail: CAREER_READINESS_DETAILS.none
        },
        careerLearningSignals: getCareerLearningSignals(s, activePosition),
        indicators: []
      };
    }

    const learningStatus = deriveLearningStatus({ progress, jobMastered, lowValue, stagnated });
    // "Still has something useful to teach" is false once mastered or when the role
    // is a low-value dead end — that is exactly when staying stops paying off.
    const jobHasMoreToTeach = !jobMastered && !lowValue;

    const learningLabel = LEARNING_LABELS[learningStatus] || "";
    const learningDetail = LEARNING_DETAILS[learningStatus] || "";

    const indicators = [
      {
        id: "job_learning",
        kind: learningStatus,
        label: "Læring: " + learningLabel,
        text: learningDetail
      }
    ];

    const careerLearningSignals = getCareerLearningSignals(s, activePosition);

    return {
      hasLearningState: true,
      learningStatus,
      learningLabel,
      learningDetail,
      jobMastered,
      jobHasMoreToTeach,
      jobLearningValue: learningValue,
      masteryThreshold,
      stepsTaken,
      progress,
      teaches: Array.isArray(profile?.teaches) ? profile.teaches.slice(0, 6) : [],
      unlockedTeaches,
      unlockedSkills,
      careerReadiness: {
        level: careerLearningSignals.readinessLevel,
        label: careerLearningSignals.readinessLabel,
        detail: careerLearningSignals.readinessDetail
      },
      careerLearningSignals,
      indicators
    };
  }

  // Register or merge per-role learning profiles. Keyed by role scope / role_id /
  // career_id, plus an optional "default" entry applied to every role.
  function registerProfiles(map) {
    if (!map || typeof map !== "object") return PROFILE_REGISTRY;
    const next = { ...PROFILE_REGISTRY };
    for (const [key, value] of Object.entries(map)) {
      const k = norm(key);
      if (!k || !value || typeof value !== "object") continue;
      next[k] = mergeObject(next[k], value);
    }
    PROFILE_REGISTRY = next;
    return PROFILE_REGISTRY;
  }

  // Best-effort load of the prepared (currently mostly empty) profiles data file.
  // Never blocks the view model: failures are swallowed and defaults are used.
  function loadProfilesData() {
    try {
      if (typeof fetch !== "function") return;
      fetch("data/Civication/jobLearningProfiles.json")
        .then((res) => (res && res.ok ? res.json() : null))
        .then((json) => {
          if (json && typeof json === "object" && json.profiles && typeof json.profiles === "object") {
            registerProfiles(json.profiles);
          }
        })
        .catch(() => {});
    } catch (_err) {
      // Ignore: the view model works without any external data.
    }
  }

  // ChoiceDirector around-answer middleware: capture the active role before the inner
  // chain because an outcome may clear it, then record learning only after a
  // successful qualifying job-mail answer. Never touches career_outcome_state.
  async function jobLearningAnswerMiddleware(ctx, next) {
    const eventObj = ctx?.eventObj || null;
    const active = getActive();
    let before = null;
    try { before = window.CivicationCalendar?.getCurrentGameDayAnchor?.() || null; } catch {}
    const result = await next();

    if (result?.ok !== false && eventObj && active) {
      try {
        const day = currentLearningDay();
        let after = null;
        try { after = window.CivicationCalendar?.getCurrentGameDayAnchor?.() || null; } catch {}
        // Only explicitly confirmed answers with an unambiguous played day get a date.
        const gameDay = result?.ok === true && validLearningAnchor(before) && validLearningAnchor(after)
          && before.dayIndex === after.dayIndex && before.dateISO === after.dateISO ? after : null;
        const patch = recordJobLearningForAnsweredMail(getState(), active, eventObj, { day, gameDay });
        if (patch) {
          setState(patch);
          try { window.dispatchEvent(new Event("updateProfile")); } catch (_e) {}
        }
      } catch (_err) {
        // Learning progress is best-effort: never break the answer flow.
      }
    }

    return result;
  }

  function registerAnswerMiddleware() {
    const director = window.CivicationChoiceDirector;
    if (director?.registerAnswerMiddleware) {
      return director.registerAnswerMiddleware(
        ANSWER_MIDDLEWARE_NAME,
        jobLearningAnswerMiddleware,
        ANSWER_MIDDLEWARE_PRIORITY
      );
    }

    const runtimeWindow = /** @type {Window & typeof globalThis & { __civicationChoiceAnswerMiddlewareQueue?: Array<{ name: string, fn: Function, priority: number }> }} */ (window);
    const queue = Array.isArray(runtimeWindow[ANSWER_MIDDLEWARE_QUEUE_KEY])
      ? runtimeWindow[ANSWER_MIDDLEWARE_QUEUE_KEY]
      : (runtimeWindow[ANSWER_MIDDLEWARE_QUEUE_KEY] = []);
    if (!queue.some(entry => entry?.name === ANSWER_MIDDLEWARE_NAME)) {
      queue.push({
        name: ANSWER_MIDDLEWARE_NAME,
        fn: jobLearningAnswerMiddleware,
        priority: ANSWER_MIDDLEWARE_PRIORITY
      });
    }
    return true;
  }

  // Compatibility API for existing callers/tests. The name remains during migration,
  // but it now registers middleware and never patches EventEngine.answer directly.
  function patchEventEngineAnswer() {
    return registerAnswerMiddleware();
  }

  function boot() {
    loadProfilesData();
    registerAnswerMiddleware();
  }

  window.CivicationJobLearningRuntime = {
    getJobLearningViewModel,
    getLearningProfile,
    registerProfiles,
    normalizeLearningValue,
    getUnlockedJobSkills,
    getMasteredJobRoles,
    getCareerLearningSignals,
    getJobLearningCareerReadiness,
    // Persisted per-role learning progress (PR 980).
    resolveLearningRoleKey,
    getJobLearningProgress,
    getJobLearningSteps,
    isJobMastered,
    ensureJobLearningProgressEntry,
    markJobLearningStep,
    // Wiring from answered job mails to learning steps (PR: step from job mails).
    shouldMailGrantLearning,
    recordJobLearningForAnsweredMail,
    getDocumentedLearningHistory,
    patchEventEngineAnswer,
    registerAnswerMiddleware,
    PROGRESS_KEY,
    DEFAULT_PROFILE,
    DEFAULT_MASTERY_THRESHOLD,
    inspect() {
      return {
        profiles: Object.keys(PROFILE_REGISTRY),
        default_mastery_threshold: DEFAULT_MASTERY_THRESHOLD,
        answer_middleware_registered: window.CivicationChoiceDirector?.listAnswerMiddlewares?.().some?.(entry => entry?.name === ANSWER_MIDDLEWARE_NAME) === true,
        sample: getJobLearningViewModel(getState(), getActive())
      };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }

  window.addEventListener("civi:dataReady", boot);
  window.addEventListener("civi:booted", boot);
})();
