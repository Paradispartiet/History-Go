// js/learningLog.js
// HGLearningLog — én sannhet for quiz-historikk og observasjoner.
// All data ligger i hg_learning_log_v1 (append-only event-logg).
// Denne modulen eksponerer et lesegrensesnitt som gir tilbake
// entries i samme form som gamle quiz_history, slik at eksisterende
// lesere (badge-modal, mini-profile, Civication m.fl.) ikke trenger
// å kjenne til event-formatet direkte.
//
// Kontrakt:
// - getQuizHistory() → array av { id, targetId, categoryId, name,
//   image, date, correctCount, total, correctAnswers } sortert
//   stigende på date.
// - migrateLegacy() → flytter evt. gammel quiz_history inn som
//   events (én gang) og fjerner den gamle nøkkelen.
//
// Viktig arkitektur:
// - Denne filen eier kun læringslogg.
// - NextUp eies av js/hgNavigator.js + js/nextUpRuntime.js.

(function (global) {
  "use strict";

  const LEARNING_KEY = "hg_learning_log_v1";
  const LEGACY_KEY = "quiz_history";
  const MIGRATED_FLAG = "hg_learning_log_migrated_v1";

  function dispatchProfileUpdate() {
    try { window.dispatchEvent(new Event("updateProfile")); } catch {}
  }

  function safeParse(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      const v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function isQuizEvent(evt) {
    const t = evt && evt.type;
    return t === "quiz_perfect" || t === "quiz_set_complete" || t === "quiz_legacy";
  }

  function toHistoryEntry(evt) {
    const ts = Number.isFinite(evt.ts) ? evt.ts : null;
    const date = evt.date || (ts ? new Date(ts).toISOString() : "");

    return {
      id: evt.id || evt.targetId || "",
      targetId: evt.targetId || evt.id || "",
      categoryId: evt.categoryId || "",
      name: evt.name || "",
      image: evt.image || "",
      date,
      correctCount: Number.isFinite(evt.correctCount) ? evt.correctCount : 0,
      total: Number.isFinite(evt.total) ? evt.total : 0,
      correctAnswers: Array.isArray(evt.correctAnswers) ? evt.correctAnswers : []
    };
  }

  function getEvents() {
    const v = safeParse(LEARNING_KEY, []);
    return Array.isArray(v) ? v : [];
  }

  function getQuizHistory() {
    return getEvents()
      .filter(isQuizEvent)
      .map(toHistoryEntry)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }

  function migrateLegacy() {
    if (localStorage.getItem(MIGRATED_FLAG) === "1") {
      return { migrated: 0, skipped: true };
    }

    const legacy = safeParse(LEGACY_KEY, null);
    if (!Array.isArray(legacy) || !legacy.length) {
      localStorage.setItem(MIGRATED_FLAG, "1");
      try { localStorage.removeItem(LEGACY_KEY); } catch {}
      return { migrated: 0, skipped: false };
    }

    const existing = getEvents();
    const extras = legacy.map((entry) => ({
      schema: 1,
      type: "quiz_legacy",
      ts: Date.parse(entry?.date || "") || Date.now(),
      id: entry?.id || entry?.targetId || "",
      targetId: entry?.targetId || entry?.id || "",
      categoryId: entry?.categoryId || "",
      name: entry?.name || "",
      image: entry?.image || "",
      date: entry?.date || new Date().toISOString(),
      correctCount: Number.isFinite(entry?.correctCount) ? entry.correctCount : 0,
      total: Number.isFinite(entry?.total) ? entry.total : 0,
      correctAnswers: Array.isArray(entry?.correctAnswers) ? entry.correctAnswers : []
    }));

    safeWrite(LEARNING_KEY, existing.concat(extras));
    localStorage.setItem(MIGRATED_FLAG, "1");
    try { localStorage.removeItem(LEGACY_KEY); } catch {}
    dispatchProfileUpdate();

    if (window.DEBUG) {
      console.log(`[HGLearningLog] migrerte ${extras.length} quiz_history-oppføringer`);
    }

    return { migrated: extras.length, skipped: false };
  }

  // Study practice is a separate event type in the existing learning log.
  // Cached profile IDs alone do not authorize reading or writing.
  const STUDY_TYPE = "subject_pathway_practice";
  const OWNER_KEY = "historygo_cloud_owner_v1";
  const PROFILE_KEY = "aha_profile_id";
  const validId = value => typeof value === "string" && /^[a-z0-9_:-]{1,200}$/i.test(value);
  const validAttempt = value => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  function localStudyOwnerMatches(owner) {
    try { return Boolean(owner && localStorage.getItem(OWNER_KEY) === owner && localStorage.getItem(PROFILE_KEY) === owner); }
    catch { return false; }
  }

  async function verifyStudyOwner() {
    try {
      const auth = global.HistoryGoAHAAuth;
      if (!auth?.ready || !(await global.HGLoginGate?.ready)) return null;
      const state = await auth.ready;
      if (!state?.signed_in || !(state.readback?.ok || state.readback?.reason === "no_remote_historygo_payload")) return null;
      const client = await auth.getClient();
      const { data, error } = await client.auth.getUser();
      const owner = data?.user?.id;
      return !error && !data?.user?.is_anonymous && owner === state.profile_id && localStudyOwnerMatches(owner) ? owner : null;
    } catch { return null; }
  }

  function validStudyEvent(event, owner) {
    return event?.schema === 1 && event.type === STUDY_TYPE && event.ownerId === owner &&
      validAttempt(event.id) && validId(event.subjectId) && validId(event.setId) &&
      validId(event.categoryId) && event.targetId === event.setId &&
      Array.isArray(event.questionIds) && event.questionIds.length === 5 &&
      new Set(event.questionIds).size === 5 && event.questionIds.every(validId) &&
      event.total === 5 && Number.isInteger(event.correctCount) && event.correctCount >= 0 &&
      event.correctCount <= 5 && event.masteryRecorded === false &&
      Number.isSafeInteger(event.ts) && event.ts > 0;
  }

  function readStudyLog() {
    const raw = localStorage.getItem(LEARNING_KEY);
    const events = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(events)) throw Error("Invalid learning log");
    return events;
  }

  async function getStudyPracticeHistory(expectedOwner) {
    if (!expectedOwner || await verifyStudyOwner() !== expectedOwner || !localStudyOwnerMatches(expectedOwner)) return null;
    try {
      const unique = new Map();
      const conflicts = new Set();
      for (const event of readStudyLog()) {
        if (!validStudyEvent(event, expectedOwner)) continue;
        if (unique.has(event.id) && JSON.stringify(unique.get(event.id)) !== JSON.stringify(event)) conflicts.add(event.id);
        else unique.set(event.id, event);
      }
      return [...unique.values()].filter(event => !conflicts.has(event.id))
        .sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));
    } catch { return null; }
  }

  async function recordStudyPractice(expectedOwner, input) {
    if (!expectedOwner || await verifyStudyOwner() !== expectedOwner || !localStudyOwnerMatches(expectedOwner)) return { ok: false, reason: "owner_not_verified" };
    try {
      const event = {
        schema: 1, type: STUDY_TYPE, ownerId: expectedOwner, id: input.id,
        categoryId: input.categoryId, subjectId: input.subjectId, setId: input.setId,
        targetId: input.setId, questionIds: input.questionIds,
        correctCount: input.correctCount, total: 5, masteryRecorded: false, ts: input.ts
      };
      if (!validStudyEvent(event, expectedOwner)) return { ok: false, reason: "invalid_attempt" };
      const events = readStudyLog();
      const matches = events.filter(item => item?.type === STUDY_TYPE && item.id === event.id);
      if (matches.length) return matches.every(item => JSON.stringify(item) === JSON.stringify(event))
        ? { ok: true, duplicate: true } : { ok: false, reason: "attempt_conflict" };
      if (!localStudyOwnerMatches(expectedOwner) || !safeWrite(LEARNING_KEY, events.concat(event))) return { ok: false, reason: "write_failed" };
      dispatchProfileUpdate();
      // Reuse the existing AHA backup scheduler, never a new database/key.
      try { global.HistoryGoAHAAuth?.startAutosave?.(); global.HistoryGoAHAAuth?.scheduleAutosave?.(); } catch {}
      return { ok: true, duplicate: false };
    } catch { return { ok: false, reason: "invalid_learning_log" }; }
  }

  const api = {
    verifyStudyOwner,
    getStudyPracticeHistory,
    recordStudyPractice,
    getEvents,
    getQuizHistory,
    migrateLegacy,
    KEYS: {
      LEARNING: LEARNING_KEY,
      LEGACY: LEGACY_KEY,
      MIGRATED_FLAG
    }
  };

  global.HGLearningLog = /** @type {any} */ (api);
})(window);
