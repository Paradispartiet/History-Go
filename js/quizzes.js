// js/quizzes.js — QuizEngine (manifest + ID-basert + STRICT kontrakt)
// - Leser: data/quiz/manifest.json (m.files[] = paths til quiz_*.json)
// - KUN riktige svar trigger: knowledge + trivia + concepts/meta
// - Perfekt quiz (correct===total) gir progresjon (hg_learning_log_v1, quiz_progress, merits, unlocks)
// - INGEN normalisering. Kun trim + strict schema.
// - Debug styres av window.DEBUG

(function () {
  "use strict";

  // ============================================================
  // CONFIG
  // ============================================================
  const QUIZ_MANIFEST_PATH = "data/quiz/manifest.json";

  const QUIZ_PROGRESS_KEY = "quiz_progress";        // progresjon per kategori
  const HG_LEARNING_LOG_KEY = "hg_learning_log_v1"; // eneste sannhet: quiz + observasjoner

  const HG_LEARNING_SCHEMA = 1;

  let QUIZ_FEEDBACK_MS = 700;

  function dlog(...args) { if (window.DEBUG) console.log("[QuizEngine]", ...args); }
  function dwarn(...args) { if (window.DEBUG) console.warn("[QuizEngine]", ...args); }
  function tt(key, fallback) {
    try {
      return window.HG_I18N?.t?.(key, fallback) || fallback;
    } catch {
      return fallback;
    }
  }

  function tfUI(key, fallback = "", vars = {}) {
    const template = tt(key, fallback);
    return String(template).replace(/\{(\w+)\}/g, (_, name) =>
      Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : `{${name}}`
    );
  }

  // Learning logs and unlock events have captionless image consumers.
  // Keep actual quiz progress and person identity, never the restricted URL.
  function quizPortraitRequiresContext(person) {
    return person?.imageMeta?.adjacentCredit === true || person?.imageMeta?.preserveFullImage === true;
  }

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // ============================================================
  // URL / FETCH
  // ============================================================
  function absUrl(path) {
    return new URL(String(path || ""), document.baseURI).toString();
  }

  async function fetchJson(path) {
    const url = absUrl(path);
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return await r.json();
  }

  async function loadSetFile(path) {

  const url = absUrl(path);
  if (_setFileCache.has(url)) {
    return _setFileCache.get(url);
  }

  if (_setFilePending.has(url)) return _setFilePending.get(url);
  const pending = fetchJson(path).then(data => {
    _setFileCache.set(url, data);
    return data;
  }).finally(() => _setFilePending.delete(url));
  _setFilePending.set(url, pending);
  return pending;
}

  
async function loadSetQuestions(setMeta) {

  const data = await loadSetFile(setMeta.file);
  if (!data || !Array.isArray(data.sets)) {
    return null;
  }

  const block = data.sets.find(s => s?.set_id === setMeta.set_id);
  if (!block || !Array.isArray(block.questions)) {
    return null;
  }

  return block.questions;
}

function findNextSet(setList, currentSetId) {

  const idx = setList.findIndex(s => s.set_id === currentSetId);

  if (idx === -1) return null;

  return setList[idx + 1] || null;
}

  
  let manifestDataPromise = null;
  function loadManifestData() {
    if (!manifestDataPromise) {
      manifestDataPromise = fetchJson(QUIZ_MANIFEST_PATH).then(m => {
        if (!m) throw new Error("manifest mangler");
        return {
          files: Array.isArray(m.files) ? m.files : [],
          sets: Array.isArray(m.sets) ? m.sets : []
        };
      }).catch(error => {
        manifestDataPromise = null;
        throw error;
      });
    }
    return manifestDataPromise;
  }


  function getQuizCount(targetId) {

  const sets = (_byTargetSets && _byTargetSets.get(targetId)) || [];

  if (sets.length) {
    return sets.length;
  }

  const legacy = (_byTarget && _byTarget.get(targetId)) || [];

  return legacy.length;
}

  
  // ============================================================
  // STORAGE HELPERS (STRICT, NO NORMALIZATION)
  // ============================================================
  function safeParse(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key) || "null");
      return v == null ? fallback : v;
    } catch (e) {
      dwarn("bad json in", key, e);
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      dwarn("write failed", key, e);
      return false;
    }
  }

  function s(x) { return String(x ?? "").trim(); }
  function arr(x) { return Array.isArray(x) ? x : []; }

  function runtimeCategoryId(value) {
    const raw = s(value);
    if (!raw) return "";
    const bridge = window.DomainRegistry?.toRuntimeCategoryId;
    if (typeof bridge === "function") {
      try { return s(bridge(raw)); }
      catch (err) { if (window.DEBUG) console.warn("[quiz] invalid runtime category", raw, err); }
    }
    if (raw === "popkultur") return "populaerkultur";
    return raw;
  }

  function appendToArrayKey(key, item) {
    const cur = safeParse(key, []);
    const list = Array.isArray(cur) ? cur : [];
    list.push(item);
    safeWrite(key, list);
  }

  // Append-only læringslogg — eneste sannhet for quiz + observasjoner.
  // Leses via window.HGLearningLog (getQuizHistory + getEvents).
  function appendLearningEvent(evt) {
    try {
      if (!evt || typeof evt !== "object") throw new Error("evt missing");
      const categoryId = runtimeCategoryId(evt.categoryId);
      if (!categoryId) throw new Error("categoryId missing");
      if (!s(evt.targetId)) throw new Error("targetId missing");
      appendToArrayKey(HG_LEARNING_LOG_KEY, { ...evt, categoryId });
      return true;
    } catch (e) {
      dwarn("appendLearningEvent rejected:", e, evt);
      return false;
    }
  }

  function markQuizProgress(categoryId, targetId) {
    try {
      const prog = safeParse(QUIZ_PROGRESS_KEY, {});
      const cat = runtimeCategoryId(categoryId) || "ukjent";
      const tid = s(targetId) || "";

      prog[cat] = prog[cat] || { completed: [] };
      prog[cat].completed = Array.isArray(prog[cat].completed) ? prog[cat].completed : [];

      if (tid && !prog[cat].completed.includes(tid)) prog[cat].completed.push(tid);

      safeWrite(QUIZ_PROGRESS_KEY, prog);
    } catch (e) {
      dwarn("could not save quiz_progress", e);
    }
  }

  function saveSetProgress(setId, score, total) {
  try {
    const key = "hg_quiz_sets_v1";
    const data = safeParse(key, {});
    const alreadyCompleted = !!data?.[setId]?.completed;

    data[setId] = {
      completed: true,
      score,
      total,
      timestamp: Date.now()
    };

    safeWrite(key, data);
    return { alreadyCompleted, data };
  } catch (e) {
    dwarn("could not save set progress", e);
    return { alreadyCompleted: false, data: {} };
  }
}

  function incrementMeritPoints(categoryId, amount = 1) {
    try {
      const key = runtimeCategoryId(categoryId);
      if (!key) return false;

      const merits = safeParse("merits_by_category", {});
      merits[key] = merits[key] || { points: 0 };
      merits[key].points = Number(merits[key].points || 0) + Number(amount || 0);
      safeWrite("merits_by_category", merits);
      return true;
    } catch (e) {
      dwarn("could not save merits_by_category", e);
      return false;
    }
  }

  function countCompletedSets(setList, progressMap) {
    const list = Array.isArray(setList) ? setList : [];
    const prog = progressMap && typeof progressMap === "object" ? progressMap : {};
    return list.filter((item) => !!prog[item?.set_id]?.completed).length;
  }

  function getQuizCategoryId(questions) {
    return runtimeCategoryId(
      questions?.[0]?.categoryId ||
      questions?.[0]?.category_id ||
      questions?.[0]?.category ||
      ""
    );
  }

  // ============================================================
  // ENGINE STATE
  // ============================================================
  const QuizEngine = {};

  // API injiseres fra app.js
  let API = {
    getPersonById: (id) => null,
    getPlaceById: (id) => null,

    getVisited: () => ({}),
    isTestMode: () => false,

    showToast: (msg) => console.log(msg),

    addCompletedQuizAndMaybePoint: (categoryId, targetId) => {},
    markQuizAsDoneExternal: null,

    showRewardPerson: (person) => {},
    showRewardPlace: (place) => {},
    showPersonPopup: (person) => {},
    showPlacePopup: (place) => {},
    pulseMarker: (lat, lon) => {},
    savePeopleCollected: (personId) => {},
    dispatchProfileUpdate: () => window.dispatchEvent(new Event("updateProfile")),

    saveKnowledgeFromQuiz: null,
    saveTriviaPoint: null,

    // optional (HGInsights)
    logCorrectQuizAnswer: null
  };

  let _loaded = false;
  let _loading = null;
  let _legacyLoading = null;

  const _byTarget = new Map();     // targetId -> questions[]
  const _byTargetSets = new Map(); // targetId -> setMeta[]
  const _setFileCache = new Map();
  const _setFilePending = new Map();
  const _all = [];

  function targetKey(q) {
    return s(q?.targetId || q?.personId || q?.placeId || "");
}

  function indexQuestion(q) {
    const key = targetKey(q);
    if (!key) return;
    if (!_byTarget.has(key)) _byTarget.set(key, []);
    _byTarget.get(key).push(q);
  }

  // Reuse the canonical expansion rules for global and target-scoped loading.
  async function expandSetMetadata(sets) {
const expandedSets = [];
const seenSetKeys = new Set();

for (const entry of sets) {

  if (!entry || !entry.targetId || !entry.file) continue;

  const tid = s(entry.targetId);

  // FORMAT A: allerede ekspandert
  if (entry.set_id) {

    const key = `${tid}::${entry.set_id}`;
    if (seenSetKeys.has(key)) continue;

    seenSetKeys.add(key);

    expandedSets.push({
      targetId: tid,
      file: entry.file,
      set_id: entry.set_id,
      order: Number.isFinite(entry.order) ? entry.order : 0
    });

    continue;
  }

  // FORMAT B: kompakt -> les set-filen og ekspander
  try {

    const data = await loadSetFile(entry.file);

    if (!data || !Array.isArray(data.sets)) {
      dwarn("set file mangler sets[]:", entry.file);
      continue;
    }

    data.sets.forEach((block, idx) => {

      if (!block?.set_id) return;

      const key = `${tid}::${block.set_id}`;
      if (seenSetKeys.has(key)) return;

      seenSetKeys.add(key);

      expandedSets.push({
        targetId: tid,
        file: entry.file,
        set_id: block.set_id,
        order: Number.isFinite(block.order) ? block.order : (idx + 1)
      });

    });

  } catch (e) {
    dwarn("could not expand set file", entry.file, e);
  }
}
    return expandedSets;
  }

  QuizEngine.hasManifestTarget = async function(targetId) {
    const tid = s(targetId);
    if (!tid) return false;
    const { sets } = await loadManifestData();
    return sets.some(entry => entry?.file && s(entry.targetId) === tid);
  };

  async function getTargetSetMetadata(tid, { summaryOnly = false } = {}) {
    if (!_loaded) {
      const { sets } = await loadManifestData();
      const scoped = await expandSetMetadata(sets.filter(entry => entry?.file && s(entry.targetId) === tid));
      if (scoped.length) return scoped.sort((a,b) => (a.order||0)-(b.order||0));
      // Passive summaries (NextUp, popup previews) need legacy question metadata,
      // not the contents of every unrelated canonical set. Explicit quiz starts
      // retain the existing full fallback and share the same legacy index.
      if (summaryOnly) {
        await ensureLegacyQuestionsLoaded();
        return [];
      }
      await ensureLoaded();
    }
    return _byTargetSets.get(tid) || [];
  }

  function ensureLegacyQuestionsLoaded() {
    if (_legacyLoading) return _legacyLoading;
    _legacyLoading = (async () => {
      const { files } = await loadManifestData();
      const lists = await Promise.all(
        files.map(async (f) => {
          try {
            const data = await fetchJson(f);
            return Array.isArray(data) ? data : [];
          } catch (e) {
            dwarn("could not load", f, e);
            return [];
          }
        })
      );
      lists.flat().forEach((q) => {
        _all.push(q);
        indexQuestion(q);
      });
    })().catch(error => {
      _legacyLoading = null;
      throw error;
    });
    return _legacyLoading;
  }

  async function ensureLoaded() {
    if (_loaded) return;
    if (_loading) return _loading;

    _loading = (async () => {
      const { sets } = await loadManifestData();
      await ensureLegacyQuestionsLoaded();

// ---- INDEX SET METADATA ----
// Støtter både:
// A) ferdig ekspandert manifest: { targetId, file, set_id, order }
// B) kompakt manifest:          { targetId, file }  -> ekspanderes fra file.sets[]

const expandedSets = await expandSetMetadata(sets);

expandedSets.forEach((setMeta) => {

  const tid = setMeta.targetId;

  if (!_byTargetSets.has(tid)) {
    _byTargetSets.set(tid, []);
  }

  _byTargetSets.get(tid).push(setMeta);

});

// sorter etter order
for (const list of _byTargetSets.values()) {
  list.sort((a, b) => (a.order || 0) - (b.order || 0));
}

      
_loaded = true;
dlog("loaded questions:", _all.length, "targets:", _byTarget.size);
dlog("loaded sets:", _byTargetSets.size);

    })();
    return _loading;
  }

  // ============================================================
  // UI
  // ============================================================
  let _escWired = false;
  let _quizCloseTimer = null;
  let _quizSummaryCloseTimer = null;

  function ensureQuizUI() {
    if (document.getElementById("quizModal")) return;

    const m = document.createElement("div");
    m.id = "quizModal";
    m.className = "modal";
    m.innerHTML = `
      <div class="modal-body">
        <div class="modal-head">
          <strong id="quizTitle">${esc(tt("ui.quiz.title", "Quiz"))}</strong>
          <button class="ghost" id="quizClose">${esc(tt("ui.attr.close", "Lukk"))}</button>
        </div>
        <div class="quiz-progress"><div class="bar"></div></div>
        <div class="quiz-test-bar"><button type="button" id="quizTestComplete">${esc(tt("ui.quiz.testComplete", "Test: fullfør riktig"))}</button></div>
        <div class="sheet-body">
          <div id="quizQuestion" style="margin:6px 0 10px;font-weight:600"></div>
          <div id="quizChoices" class="quiz-choices"></div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;">
            <span id="quizFeedback" class="quiz-feedback"></span>
            <small id="quizProgress" class="muted"></small>
          </div>
        </div>
      </div>`;
    document.body.appendChild(m);

    const modal = document.getElementById("quizModal");
    /** @type {HTMLElement} */ (modal.querySelector("#quizClose")).onclick = closeQuiz;
    modal.addEventListener("click", (e) => {
      if (e.target && /** @type {Element} */ (e.target).id === "quizModal") closeQuiz();
    });

    if (!_escWired) {
      _escWired = true;
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          closeQuizSummary();
          closeQuiz();
        }
      });
    }
  }

  function ensureQuizSummaryUI() {
    if (document.getElementById("quizSummaryModal")) return;

    const m = document.createElement("div");
    m.id = "quizSummaryModal";
    m.className = "modal";
    m.innerHTML = `
      <div class="modal-body">
        <div class="modal-head">
          <strong id="quizSummaryTitle">${esc(tt("ui.quiz.title", "Quiz"))}</strong>
          <button class="ghost" id="quizSummaryClose">${esc(tt("ui.attr.close", "Lukk"))}</button>
        </div>
        <div class="sheet-body">
          <div id="quizSummaryLead" style="margin:0 0 10px;font-weight:600"></div>
          <div id="quizSummaryMeta" class="muted" style="margin:0 0 14px"></div>
          <div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;">
            <button class="ghost" id="quizSummarySecondary" style="display:none"></button>
            <button id="quizSummaryPrimary">${esc(tt("ui.quiz.next", "Neste"))}</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(m);

    const modal = document.getElementById("quizSummaryModal");
    /** @type {HTMLElement} */ (modal.querySelector("#quizSummaryClose")).onclick = closeQuizSummary;
    modal.addEventListener("click", (e) => {
      if (e.target && /** @type {Element} */ (e.target).id === "quizSummaryModal") closeQuizSummary();
    });
  }

  function openQuizSummary({ title = tt("ui.quiz.title", "Quiz"), lead = "", meta = "", primaryText = tt("ui.quiz.next", "Neste"), onPrimary = null, secondaryText = "", onSecondary = null }) {
    if (_quizSummaryCloseTimer !== null) {
      clearTimeout(_quizSummaryCloseTimer);
      _quizSummaryCloseTimer = null;
    }
    ensureQuizSummaryUI();

    const modal = document.getElementById("quizSummaryModal");
    const titleEl = modal.querySelector("#quizSummaryTitle");
    const leadEl = modal.querySelector("#quizSummaryLead");
    const metaEl = modal.querySelector("#quizSummaryMeta");
    const primaryBtn = /** @type {HTMLElement} */ (modal.querySelector("#quizSummaryPrimary"));
    const secondaryBtn = /** @type {HTMLElement} */ (modal.querySelector("#quizSummarySecondary"));

    titleEl.textContent = title;
    leadEl.textContent = lead;
    metaEl.textContent = meta;
    primaryBtn.textContent = primaryText || tt("ui.quiz.next", "Neste");
    primaryBtn.onclick = () => {
      closeQuizSummary();
      if (typeof onPrimary === "function") onPrimary();
    };

    if (secondaryText) {
      secondaryBtn.style.display = "inline-flex";
      secondaryBtn.textContent = secondaryText;
      secondaryBtn.onclick = () => {
        closeQuizSummary();
        if (typeof onSecondary === "function") onSecondary();
      };
    } else {
      secondaryBtn.style.display = "none";
      secondaryBtn.onclick = null;
    }

    modal.style.display = "flex";
    modal.classList.remove("fade-out");
  }

  function closeQuizSummary() {
    const modal = document.getElementById("quizSummaryModal");
    if (!modal) return;
    if (_quizSummaryCloseTimer !== null) clearTimeout(_quizSummaryCloseTimer);
    modal.classList.add("fade-out");
    _quizSummaryCloseTimer = setTimeout(() => {
      if (modal.classList.contains("fade-out")) modal.remove();
      _quizSummaryCloseTimer = null;
    }, 450);
  }

  function openQuiz() {
    if (_quizCloseTimer !== null) {
      clearTimeout(_quizCloseTimer);
      _quizCloseTimer = null;
    }
    ensureQuizUI();
    const modal = document.getElementById("quizModal");
    modal.style.display = "flex";
    modal.classList.remove("fade-out");
  }

  function closeQuiz() {
    const modal = document.getElementById("quizModal");
    if (!modal) return;
    if (_quizCloseTimer !== null) clearTimeout(_quizCloseTimer);
    modal.classList.add("fade-out");
    _quizCloseTimer = setTimeout(() => {
      if (modal.classList.contains("fade-out")) modal.remove();
      _quizCloseTimer = null;
    }, 450);
  }

  function markQuizAsDone(targetId) {
    const quizBtns = document.querySelectorAll(`[data-quiz="${targetId}"]`);
    quizBtns.forEach((btn) => {
      const firstTime = !btn.classList.contains("quiz-done");
      btn.classList.add("quiz-done");
      btn.textContent = tt("ui.quiz.takenRepeatable", "✔️ Tatt (kan gjentas)");
      if (firstTime) {
        btn.classList.add("blink");
        setTimeout(() => btn.classList.remove("blink"), 1200);
      }
    });
  }

// ============================================================
// RUN FLOW (LOCKED CONTRACT)
// onEnd(correct, total, meta)
// meta = { correctAnswers, conceptsCorrect, emnerTouched }
// ============================================================

function runQuizFlow({ title, targetId, questions, onEnd, titleSuffix = "", progressPrefix = "", autoClose = true, captureCanonicalOnly = false }) {
  ensureQuizUI();

  const qs = {
    title: document.getElementById("quizTitle"),
    q: document.getElementById("quizQuestion"),
    choices: document.getElementById("quizChoices"),
    progress: document.getElementById("quizProgress"),
    feedback: document.getElementById("quizFeedback"),
    testComplete: document.getElementById("quizTestComplete")
  };
  qs.title.textContent = [title || tt("ui.quiz.title", "Quiz"), titleSuffix].filter(Boolean).join(" — ");

  let i = 0;
  let correct = 0;
  let finished = false;
  let advanceTimer = null;
  const correctAnswers = [];
  const conceptsCorrect = [];
  const emnerTouched = [];
  const answers = [];
  const categoryId = getQuizCategoryId(questions);

  if (!categoryId && window.DEBUG) {
    console.warn("[quiz] missing categoryId on quiz questions", { title, targetId: s(targetId), q0: questions?.[0] });
  }

  // Shared answer path: test completion records the same hooks and progress as an ordinary correct click.
  function recordAnswer(q, options, answerIndex, chosenIdx, answerPosition) {
    const ok = chosenIdx === answerIndex;
    const tid = s(targetId);
    const qText = q.question || q.text || "";
    const chosenAnswer = options[chosenIdx] ?? "";
    const correctAnswer = options[answerIndex] ?? (q.answer ?? "");
    answers[answerPosition] = {
      question_id: s(q.quiz_id || q.quizId || q.id || tid),
      question: qText,
      answer: correctAnswer,
      chosenAnswer,
      correct: ok
    };

        // --- KUN ved RIKTIG: registrer alt (meta + hooks) ---
        if (ok) {
          correct++;

          correctAnswers.push({ question: qText, answer: correctAnswer, chosenAnswer });

          // meta: concepts
          if (Array.isArray(q.core_concepts)) {
            q.core_concepts.forEach((c) => {
              const cc = s(c);
              if (cc) conceptsCorrect.push(cc);
            });
          }

          // meta: emner
          if (q.emne_id) {
            const eid = s(q.emne_id);
            if (eid) emnerTouched.push(eid);
          }
          if (Array.isArray(q.related_emner)) {
            q.related_emner.forEach((x) => {
              const eid = s(x);
              if (eid) emnerTouched.push(eid);
            });
          }

          // quizId (bruk quiz_id hvis finnes, ellers targetId)
          const quizId = s(q.quiz_id || q.quizId || tid);

          // ✅ HGUnlocks (kun ved riktig)
          if (!captureCanonicalOnly && window.HGUnlocks && typeof window.HGUnlocks.recordFromQuiz === "function") {
            try {
              window.HGUnlocks.recordFromQuiz({
                quizId,
                categoryId, // strict: kan være "" hvis data mangler
                item: q,
                targetId: tid
              });
            } catch (e) {
              dwarn("HGUnlocks.recordFromQuiz failed", e);
            }
          }

          // 🌿 Nature unlocks (kun ved riktig)
          if (!captureCanonicalOnly && window.HGNatureUnlocks && typeof window.HGNatureUnlocks.recordFromQuiz === "function") {
            try {
              window.HGNatureUnlocks.recordFromQuiz({ quizId, placeId: tid });
            } catch (e) {
              console.error("[HGNatureUnlocks] recordFromQuiz failed", e);
            }
          }

         const canTag = !!categoryId;

if (!canTag && window.DEBUG) {
  console.warn("[quiz] ok answer but missing categoryId; skipping knowledge/trivia hooks", q);
}

if (canTag) {
  // ------------------------------------------------------------
  // HOOKS (kun ved riktig): insights + knowledge + trivia
  // ------------------------------------------------------------

  // HGInsights hook (valgfritt) — API-override har prioritet, ellers
  // fall tilbake til global HGInsights hvis scriptet er lastet.
  const logInsight =
    (typeof API?.logCorrectQuizAnswer === "function")
      ? API.logCorrectQuizAnswer
      : (typeof window.HGInsights?.logCorrectQuizAnswer === "function")
        ? window.HGInsights.logCorrectQuizAnswer.bind(window.HGInsights)
        : null;

  if (logInsight && !captureCanonicalOnly) {
    try {
      logInsight(null, {
        id: quizId,
        categoryId,
        personId: q.personId || null,
        placeId: q.placeId || tid,
        topic: q.topic || null,
        core_concepts: Array.isArray(q.core_concepts) ? q.core_concepts : []
      });
    } catch (e) { dwarn("logCorrectQuizAnswer failed", e); }
  }

  const saveKnowledge =
    (typeof API?.saveKnowledgeFromQuiz === "function")
      ? API.saveKnowledgeFromQuiz
      : (typeof window.saveKnowledgeFromQuiz === "function")
        ? window.saveKnowledgeFromQuiz
        : null;

  if (saveKnowledge && (q.explanation || q.knowledge) && !captureCanonicalOnly) {
    try {
      saveKnowledge(
        {
          id: `${tid}_${(q.topic || q.question || "").replace(/\s+/g, "_")}`.toLowerCase(),
          categoryId,
          dimension: q.dimension,
          topic: q.topic,
          question: q.question,
          knowledge: q.explanation || q.knowledge,
          answer: q.answer,
          chosenAnswer: chosenAnswer,
          core_concepts: Array.isArray(q.core_concepts) ? q.core_concepts : []
        },
        { categoryId, targetId: tid }
      );
    } catch (e) {
      dwarn("saveKnowledgeFromQuiz failed", e);
    }
  }

  const saveTrivia =
    (typeof API?.saveTriviaPoint === "function")
      ? API.saveTriviaPoint
      : (typeof window.saveTriviaPoint === "function")
        ? window.saveTriviaPoint
        : null;

  if (saveTrivia && q.trivia && !captureCanonicalOnly) {
    try {
      saveTrivia({
        id: tid,
        category: categoryId,
        trivia: q.trivia,
        question: q.question
      });
    } catch (e) {
      dwarn("saveTriviaPoint failed", e);
    }
  }
}
          
}
          

    return ok;
  }

  function finishQuiz() {
    if (finished) return;
    finished = true;
    if (advanceTimer !== null) clearTimeout(advanceTimer);
    advanceTimer = null;
    if (qs.testComplete) {
      qs.testComplete.disabled = true;
      qs.testComplete.onclick = null;
    }
    if (autoClose) closeQuiz();
    const meta = { correctAnswers, conceptsCorrect, emnerTouched, answers };
    try { onEnd(correct, questions.length, meta); }
    catch (error) { dwarn("onEnd crashed", error); }
  }

  function step() {
    if (finished) return;
    const q = questions[i];
    const presentation = window.HGQuizAnswerShuffle?.shuffleQuestion?.(q);
    if (!presentation) throw new Error("HGQuizAnswerShuffle mangler");
    const options = presentation.options;
    const answerIndex = presentation.answerIndex;

    // Display translated text only. recordAnswer below still receives canonical q/options.
    const view = window.HG_I18N?.localizeQuizQuestion?.(q, presentation, targetId);
    qs.q.textContent = view?.question ?? (q.question || q.text || "");
    qs.choices.innerHTML = (view?.options ?? options).map((opt, idx) =>
      '<button data-idx="' + idx + '">' + esc(opt) + '</button>'
    ).join("");
    qs.progress.textContent = progressPrefix
      ? progressPrefix + " • " + (i + 1) + "/" + questions.length
      : (i + 1) + "/" + questions.length;
    qs.feedback.textContent = "";

    const bar = document.querySelector(".quiz-progress .bar");
    if (bar) bar.style.width = ((i + 1) / questions.length) * 100 + "%";

    let answeredCurrent = false;
    qs.choices.querySelectorAll("button").forEach((btn) => {
      btn.onclick = () => {
        if (finished || answeredCurrent) return;
        answeredCurrent = true;
        const chosenIdx = Number(btn.dataset.idx);
        const ok = recordAnswer(q, options, answerIndex, chosenIdx, i);
        btn.classList.add(ok ? "correct" : "wrong");
        qs.feedback.textContent = ok ? tt("ui.quiz.correct", "Riktig ✅") : tt("ui.quiz.wrong", "Feil ❌");
        qs.choices.querySelectorAll("button").forEach((b) => (b.disabled = true));
        advanceTimer = setTimeout(() => {
          advanceTimer = null;
          if (finished) return;
          i++;
          if (i < questions.length) step();
          else finishQuiz();
        }, QUIZ_FEEDBACK_MS);
      };
    });
  }

  // The user-requested testing shortcut is available in normal play as well.
  qs.testComplete.hidden = captureCanonicalOnly;
  qs.testComplete.disabled = captureCanonicalOnly;
  qs.testComplete.onclick = () => {
    if (finished || captureCanonicalOnly) return;

    // Preflight all answers before applying any reward or completion.
    const presentations = questions.map((q) =>
      window.HGQuizAnswerShuffle?.shuffleQuestion?.(q)
    );
    if (presentations.some((item) =>
      !item || !Array.isArray(item.options) ||
      !Number.isInteger(item.answerIndex) ||
      item.answerIndex < 0 || item.answerIndex >= item.options.length
    )) {
      API.showToast(tt("ui.quiz.testMissingAnswer", "Kan ikke testfullføre: et spørsmål mangler gyldig fasit."));
      return;
    }

    qs.testComplete.disabled = true;
    if (advanceTimer !== null) clearTimeout(advanceTimer);
    advanceTimer = null;

    // Correct earlier misses, answer remaining questions and avoid duplicate correct hooks.
    questions.forEach((q, index) => {
      if (answers[index]?.correct) return;
      const presentation = presentations[index];
      recordAnswer(q, presentation.options, presentation.answerIndex, presentation.answerIndex, index);
    });
    i = questions.length;
    qs.feedback.textContent = tt("ui.quiz.testCompleted", "Testfullført: alle svar riktige.");
    finishQuiz();
  };

  if (!questions.length) {
    qs.testComplete.hidden = true;
    finishQuiz();
    return;
  }
  step();
}

  // ============================================================
  // PUBLIC: start(targetId)
  // ============================================================
  // A fagområdeforløp is a subject exercise, not a Place/Person target.
  // Keep its existing five questions, scoring and Knowledge capture in the
  // shared quiz flow; do not grant geographic achievements or mastery here.
  QuizEngine.startSubjectPathway = async function (requestedSubject, requestedSetId, requestedReviewId, practiceAttempt) {
    const subject = s(requestedSubject);
    try {
      const manifest = await fetchJson(QUIZ_MANIFEST_PATH);
      const entry = (Array.isArray(manifest.subjectPackages) ? manifest.subjectPackages : [])
        .find((item) => item?.subjectId === subject && item?.packageKind === "subject_pathway" && item?.status === "active");
      if (!entry || !entry.file) throw new Error("Fagområdeforløpet er ikke registrert som aktivt.");
      const packageData = await fetchJson(entry.file);
      if (packageData?.subject_id !== subject || packageData?.package_kind !== "subject_pathway" ||
          !["pilot_active", "canonical"].includes(packageData?.status)) throw new Error("Fagområdeforløpet er ikke aktivert i fagpakken.");
      const set = requestedSetId
        ? packageData?.sets?.find((item) => item?.set_id === s(requestedSetId))
        : packageData?.sets?.[0];
      const stages = ["observe", "explain", "evaluate_evidence", "diagnose_failure", "decide_and_justify"];
      if (!set || set.phase !== "subject_pathway" || set.target_kind !== "subject_area" ||
          !Array.isArray(set.questions) || set.questions.length !== 5 ||
          !stages.every((stage, index) => set.questions[index]?.pathway_stage === stage) ||
          !set.questions.every((question) => question.categoryId === subject &&
            question.targetId === set.targetId && question.knowledge_link_status === "linked")) {
        throw new Error("Fagområdeforløpet oppfyller ikke femtrinnskontrakten.");
      }
      let review = document.getElementById(requestedReviewId || set.review_element_id || (subject === "politikk" ? "politikkPolandPathwayReview" : "hgSubjectPathwayReview"));
      if (!review) {
        review = document.createElement("section");
        review.id = "hgSubjectPathwayReview";
        review.className = "fagverk-application";
        review.setAttribute("aria-live", "polite");
        (document.getElementById("fagverkMain") || document.body).appendChild(review);
      }
      if (review) { review.hidden = true; review.replaceChildren(); }
      openQuiz();
      runQuizFlow({
        title: set.title || packageData.title,
        targetId: set.targetId,
        questions: set.questions,
        progressPrefix: "Fagområdeforløp",
        autoClose: false,
        captureCanonicalOnly: true,
        onEnd: (correct, total, result) => {
          // Capture *full* source-bound question records, retaining their
          // canonical ku_*, co_*, term_* and emne IDs for Knowledge V2.
          const answers = Array.isArray(result?.answers) ? result.answers : [];
          set.questions.forEach((question, index) => {
            if (!answers[index]?.correct) return;
            try {
              window.HGKnowledgeV2?.captureQuizKnowledgeClaims?.(question, {
                categoryId: subject, targetId: set.targetId, sourceFile: entry.file
              });
            } catch (error) { dwarn("subject pathway Knowledge capture failed", error); }
          });
          if (review) {
            const heading = document.createElement("h4");
            heading.textContent = `Kildebelegg og begrunnelser – ${set.title || packageData.title}`;
            review.appendChild(heading);
            set.questions.forEach((question, index) => {
              const article = document.createElement("article");
              const title = document.createElement("h5");
              title.textContent = `${index + 1}. ${question.question}`;
              const explanation = document.createElement("p");
              explanation.textContent = question.explanation || question.knowledge_payload?.explanation || question.knowledge;
              const sources = document.createElement("p");
              sources.textContent = "Kilder: ";
              (Array.isArray(question.source) ? question.source : []).forEach((source, sourceIndex) => {
                if (sourceIndex) sources.append(" · ");
                const registered = (Array.isArray(packageData.sources) ? packageData.sources : [])
                  .find(item => (item.source_id || item.id) === source.source_id);
                const url = source.url || registered?.url || "";
                const label = source.title || registered?.title || source.source_id || source.publisher_or_author || "Kilde";
                const locator = source.locator || registered?.locator || "";
                if (/^https?:\/\//i.test(url)) {
                  const link = document.createElement("a");
                  link.href = url;
                  link.target = "_blank";
                  link.rel = "noopener noreferrer";
                  link.textContent = label;
                  sources.appendChild(link);
                  if (locator) sources.append(" (" + locator + ")");
                } else {
                  sources.append(label + (locator ? " (" + locator + ")" : ""));
                }
              });
              article.append(title, explanation, sources);
              review.appendChild(article);
            });
            const limitation = document.createElement("p");
            limitation.textContent = "Resultatet viser svar på fem spørsmål. Faglig mestring krever også egen begrunnelse og etterprøvbar kildevurdering.";
            review.appendChild(limitation);
            review.hidden = false;
          }
          const passedQuestions = correct >= Number(set.completion_rule?.minimum_correct || 5);
          closeQuiz();
          setTimeout(() => openQuizSummary({
            title: set.title || packageData.title,
            lead: `${correct} av ${total} riktige svar`,
            meta: passedQuestions
              ? "Faktadelen er bestått. Undersøk nå kildene og begrunn vurderingene; full mestring er ikke registrert."
              : "Gjennomgå kildene og forsøk oppgavene på nytt.",
            primaryText: "Se kildebelegg",
            onPrimary: () => review?.scrollIntoView?.({ behavior: "auto", block: "start" })
          }), 180);
          window.dispatchEvent(new CustomEvent("hg:subjectPathwayPracticed", {
            detail: { subjectId: subject, setId: set.set_id, correct, total, masteryRecorded: false, ...(Number.isSafeInteger(practiceAttempt) ? { practiceAttempt } : {}) }
          }));
        }
      });
      return true;
    } catch (error) {
      dwarn("subject pathway unavailable", error);
      API.showToast(error?.message || "Kunne ikke starte fagområdeforløpet.");
      return false;
    }
  };

  // Chapter assessments are factual practice only, not geographic or credential evidence.
  QuizEngine.startChapterPractice = function (title, chapterId, questions, onResult) {
    if (!Array.isArray(questions) || questions.length !== 8 ||
        !questions.every(q => Array.isArray(q.options) && q.options.length === 4 &&
          new Set(q.options).size === 4 && q.answer === q.options[q.answerIndex]) ||
        typeof onResult !== "function" || typeof window.HGQuizAnswerShuffle?.shuffleQuestion !== "function") return false;
    openQuiz();
    runQuizFlow({
      title, targetId: chapterId, questions, progressPrefix: "Kapitteløving",
      autoClose: true, captureCanonicalOnly: true,
      onEnd: (correct, total) => onResult(correct, total)
    });
    return true;
  };

  QuizEngine.start = async function (targetId) {
    try {
      const tid = s(targetId);
      const person =
        API.getPersonById(tid) ||
        (Array.isArray(window.PEOPLE)
          ? window.PEOPLE.find((p) => s(p?.id) === tid)
          : null);

      const place =
        API.getPlaceById(tid) ||
        (Array.isArray(window.PLACES)
          ? window.PLACES.find((p) => s(p?.id) === tid)
          : null);

      if (!person && !place) {
        API.showToast(tt("ui.quiz.targetMissing", "Fant verken person eller sted"));
        return;
      }

      // Gate: krever besøkt (med din visited-kontrakt)
      if (!API.isTestMode()) {
        const visited = API.getVisited() || {};

        if (place && !visited[s(place.id)]) {
          API.showToast(`📍 ${tt("ui.quiz.unlockFirstPlace", "Du må trykke Lås opp før du kan ta denne quizen.")}`);
          return;
        }

        if (person) {
          const candidates = [];
          if (person.placeId) candidates.push(s(person.placeId));
          if (Array.isArray(person.places)) person.places.forEach((x) => { const id = s(x); if (id) candidates.push(id); });

          if (candidates.length) {
            const ok = candidates.some((id) => !!visited[id]);
            if (!ok) {
              API.showToast(`📍 ${tt("ui.quiz.unlockFirstPersonPlace", "Du må trykke Lås opp på et av personens steder før du kan ta denne quizen.")}`);
              return;
            }
          }
        }
      }

// ---- CHECK FOR SET FIRST ----

const setList = await getTargetSetMetadata(tid);

if (setList.length) {

  setList.sort((a,b)=>(a.order||0)-(b.order||0));

  let progress = {};
  try {
    progress = safeParse("hg_quiz_sets_v1", {});
  } catch(e) {}

  const setMeta =
  setList.find(s => !progress[s.set_id]?.completed) || setList[0];

  const setData = await loadSetFile(setMeta.file);

  if (!setData) {
    API.showToast(tt("ui.quiz.setLoadFailed", "Kunne ikke laste quiz-set"));
    return;
  }

  const block = setData?.sets?.find(
    s => s?.set_id === setMeta.set_id
  ) || null;

  const setQuestions = Array.isArray(block?.questions)
    ? block.questions
    : null;

  if (!setQuestions) {
    API.showToast(tt("ui.quiz.setMalformed", "Set-data feilformatert"));
    return;
  }

  const setIndex = setList.findIndex((s) => s.set_id === setMeta.set_id);
  const totalSets = setList.length;
  const completedBefore = countCompletedSets(setList, progress);
  const alreadyCompleted = !!progress?.[setMeta.set_id]?.completed;
  const remainingBefore = Math.max(totalSets - completedBefore, 0);
  const remainingAfterThis = alreadyCompleted
    ? remainingBefore
    : Math.max(totalSets - (completedBefore + 1), 0);
  const originalSetName = s(block?.title || block?.name || block?.label || "");
  const setName = window.HG_I18N?.localizeQuizSetTitle?.(tid, block, originalSetName) ?? originalSetName;
  const setIndexLabel = tfUI("ui.quiz.setIndexOfTotal", "Sett {current}/{total}", { current: setIndex + 1, total: totalSets });
  const titleSuffix = setName
    ? `${setName} · ${setIndexLabel}`
    : setIndexLabel;
  const progressPrefix = alreadyCompleted
    ? (remainingBefore > 0
        ? tfUI("ui.quiz.setAlreadyTakenRemaining", "Dette settet er allerede tatt • {remaining} sett mangler fortsatt", { remaining: remainingBefore })
        : tt("ui.quiz.allSetsAlreadyCompleted", "Alle sett er allerede fullført"))
    : (remainingAfterThis > 0
        ? tfUI("ui.quiz.remainingAfterThisPlusPoint", "{remaining} sett igjen etter dette • +1 poeng", { remaining: remainingAfterThis })
        : tt("ui.quiz.lastSetPlusPoint", "Siste sett • +1 poeng"));

  localStorage.setItem("hg_active_set", setMeta.set_id);

  openQuiz();

  runQuizFlow({
    title: person ? person.name : (place ? place.name : tt("ui.quiz.title", "Quiz")),
    titleSuffix,
    progressPrefix,
    targetId: tid,
    questions: setQuestions,

    autoClose: false,
    onEnd: (correct, total, meta) => {


      localStorage.removeItem("hg_active_set");

      const saveResult = saveSetProgress(setMeta.set_id, correct, total);
      const firstCompletion = !saveResult.alreadyCompleted;
      const completedAfter = countCompletedSets(setList, saveResult.data);
      const remainingSets = Math.max(totalSets - completedAfter, 0);
      const categoryId = getQuizCategoryId(setQuestions);
      let awardedPoint = false;

      const compositeSetId = `${tid}::${setMeta.set_id}`;
      const displayName = [person ? person.name : (place ? place.name : tt("ui.quiz.title", "Quiz")), setName || setIndexLabel]
        .filter(Boolean)
        .join(" — ");
      const image = s(place?.image || (quizPortraitRequiresContext(person) ? "" : person?.image) || "");

      if (firstCompletion && categoryId) {
       incrementMeritPoints(categoryId, 1);
       markQuizProgress(categoryId, compositeSetId);

       window.HG_CapitalMaintenance?.maintainFromQuiz?.(categoryId, 1, {
       source: "quiz_set_complete"
      });

        appendLearningEvent({
          schema: HG_LEARNING_SCHEMA,
          type: "quiz_set_complete",
          ts: Date.now(),
          date: new Date().toISOString(),
          id: compositeSetId,
          targetId: compositeSetId,
          parentTargetId: tid,
          setId: s(setMeta.set_id),
          categoryId,
          name: displayName,
          image,
          correctCount: correct,
          total,
          correctAnswers: Array.isArray(meta?.correctAnswers) ? meta.correctAnswers : [],
          concepts: Array.isArray(meta?.conceptsCorrect) ? meta.conceptsCorrect : [],
          related_emner: Array.isArray(meta?.emnerTouched) ? meta.emnerTouched : []
        });

        awardedPoint = true;
      }

      if (window.KnowledgeLearning && Array.isArray(meta?.emnerTouched)) {
        const unique = [...new Set(meta.emnerTouched)];
        unique.forEach(emneId => {
          window.KnowledgeLearning.setUnderstood(emneId);
        });
      }

      if (remainingSets === 0) {
        if (typeof API.markQuizAsDoneExternal === "function") API.markQuizAsDoneExternal(tid);
        else markQuizAsDone(tid);

        if (firstCompletion) {
          if (person) {
            API.savePeopleCollected(tid);
            API.showRewardPerson(person);
            try {
              window.dispatchEvent(new CustomEvent("hg:target-unlock", { detail: {
                kind: "person", id: person.id,
                name: person.name,
                image: quizPortraitRequiresContext(person) ? "" : person.cardImage || person.image || "",
                quizId: tid,
                categoryId
              }}));
            } catch {}
          } else if (place) {
            if (typeof API.saveVisitedFromQuiz === "function") API.saveVisitedFromQuiz(tid);
            API.showRewardPlace(place);
            try {
              window.dispatchEvent(new CustomEvent("hg:target-unlock", { detail: {
                kind: "place", id: place.id,
                name: place.name,
                image: place.cardImage || place.image || "",
                quizId: tid,
                categoryId
              }}));
            } catch {}
          }
        }
      }

      const toastParts = [tfUI("ui.quiz.setCompletedScore", "Sett {current}/{totalSets} fullført: {correct}/{total}", { current: setIndex + 1, totalSets, correct, total })];
      if (awardedPoint) toastParts.push(tfUI("ui.quiz.plusPoints", "+{points} poeng", { points: 1 }));
      else if (!firstCompletion) toastParts.push(tt("ui.quiz.alreadyCompletedEarlier", "allerede fullført tidligere"));
      else if (firstCompletion && !categoryId) toastParts.push(tt("ui.quiz.missingCategoryNoPoints", "mangler kategori – ingen poeng"));
      if (remainingSets > 0) toastParts.push(tfUI("ui.quiz.remainingSets", "{count} sett gjenstår", { count: remainingSets }));
      else toastParts.push(tt("ui.quiz.allSetsCompleted", "alle sett fullført"));

      try {
        const percent = total > 0 ? Math.round((correct / total) * 100) : null;
        window.dispatchEvent(new CustomEvent("hg:quizCompleted", { detail: {
          quizId: compositeSetId,
          targetId: tid,
          placeId: place ? tid : null,
          domain: categoryId,
          categoryId,
          conceptIds: Array.isArray(meta?.conceptsCorrect) ? meta.conceptsCorrect : [],
          tags: [setMeta.set_id, originalSetName].filter(Boolean),
          correct,
          total,
          percent
        }}));
      } catch {}

      API.showToast(toastParts.join(" • "));
      API.dispatchProfileUpdate();

      const nextSet = findNextSet(setList, setMeta.set_id);
      const scoreLine = tfUI("ui.quiz.score", "Score: {correct}/{total}", { correct, total });
      const rewardLine = awardedPoint
        ? tfUI("ui.quiz.plusPoints", "+{points} poeng", { points: 1 })
        : (!firstCompletion
            ? tt("ui.quiz.noNewPointsAlreadyCompleted", "Ingen nye poeng – dette settet var allerede fullført.")
            : (categoryId ? tt("ui.quiz.noNewPoints", "Ingen nye poeng.") : tt("ui.quiz.noPointsMissingCategory", "Ingen poeng – mangler kategori på settet.")));
      const remainingLine = remainingSets > 0
        ? `${tfUI("ui.quiz.remainingSets", "{count} sett gjenstår", { count: remainingSets })}.`
        : tt("ui.quiz.allSetsCompletedForPlace", "Alle sett for dette stedet er fullført.");

      closeQuiz();
      setTimeout(() => {
        openQuizSummary({
          title: person ? person.name : (place ? place.name : tt("ui.quiz.title", "Quiz")),
          lead: tfUI("ui.quiz.setCompletedOfTotal", "Sett {current} av {total} fullført", { current: setIndex + 1, total: totalSets }),
          meta: [scoreLine, rewardLine, remainingLine].filter(Boolean).join(" • "),
          primaryText: remainingSets > 0 ? tt("ui.quiz.nextSet", "Neste sett") : tt("ui.quiz.done", "Ferdig"),
          onPrimary: () => {
            if (remainingSets > 0) {
              QuizEngine.start(tid);
            }
          },
          secondaryText: remainingSets > 0 ? tt("ui.attr.close", "Lukk") : "",
          onSecondary: () => {}
        });
      }, 180);
    }
  });

  return;
}

// ---- FALLBACK TO LEGACY ----
const questions = (_byTarget && _byTarget.get(tid)) || [];
if (!questions.length) {
  API.showToast(tt("ui.quiz.noneHereYet", "Ingen quiz tilgjengelig her ennå"));
  return;
}

      openQuiz();

      runQuizFlow({
        title: person ? person.name : (place ? place.name : tt("ui.quiz.title", "Quiz")),
        targetId: tid,
        questions,
        onEnd: (correct, total, meta) => {
          const perfect = correct === total;

if (perfect) {
  const categoryId = getQuizCategoryId(questions);

  if (!categoryId) {
    if (window.DEBUG) console.warn("[quiz] perfect but missing categoryId; not awarding points", questions[0]);
    API.showToast(tt("ui.quiz.perfectMissingCategory", "Perfekt, men mangler kategori på quiz-data (ingen poeng gitt)."));
    API.dispatchProfileUpdate();
    return;
  }

  const ca = Array.isArray(meta?.correctAnswers) ? meta.correctAnswers : [];
  const displayName = person ? person.name : (place ? place.name : tt("ui.quiz.title", "Quiz"));
  const image = s(place?.image || (quizPortraitRequiresContext(person) ? "" : person?.image) || "");

            appendLearningEvent({
              schema: HG_LEARNING_SCHEMA,
              type: "quiz_perfect",
              ts: Date.now(),
              date: new Date().toISOString(),
              id: tid,
              targetId: tid,
              categoryId,
              name: displayName,
              image,
              correctCount: correct,
              total,
              correctAnswers: ca,
              concepts: Array.isArray(meta?.conceptsCorrect) ? meta.conceptsCorrect : [],
              related_emner: Array.isArray(meta?.emnerTouched) ? meta.emnerTouched : []
            });

           // ------------------------------------------------------------
          // KnowledgeLearningState → understood
          // ------------------------------------------------------------
            if (window.KnowledgeLearning && Array.isArray(meta?.emnerTouched)) {
              const unique = [...new Set(meta.emnerTouched)];
              unique.forEach(emneId => {
               window.KnowledgeLearning.setUnderstood(emneId);
              });
            }

            // 3) progresjon
          markQuizProgress(categoryId, tid);
          API.addCompletedQuizAndMaybePoint(categoryId, tid);

          window.HG_CapitalMaintenance?.maintainFromQuiz?.(categoryId, 1, {
            source: "quiz_perfect"
          });
  
            // 3.5) merits_by_category (profile.html bruker denne til badge-grid)
            incrementMeritPoints(categoryId, 1);
  
            // 4) UI “done”
            if (typeof API.markQuizAsDoneExternal === "function") API.markQuizAsDoneExternal(tid);
            else markQuizAsDone(tid);

            // 5) unlocks + reward
            if (person) {
            API.savePeopleCollected(tid);
             API.showRewardPerson(person);
             try {
               window.dispatchEvent(new CustomEvent("hg:target-unlock", { detail: {
                 kind: "person", id: person.id,
                 name: person.name,
                 image: quizPortraitRequiresContext(person) ? "" : person.cardImage || person.image || "",
                 quizId: tid,
                 categoryId
               }}));
             } catch {}
            } else if (place) {
                // ✅ dette var manglende linje
            if (typeof API.saveVisitedFromQuiz === "function") API.saveVisitedFromQuiz(tid);
            API.showRewardPlace(place);
            try {
              window.dispatchEvent(new CustomEvent("hg:target-unlock", { detail: {
                kind: "place", id: place.id,
                name: place.name,
                image: place.cardImage || place.image || "",
                quizId: tid,
                categoryId
              }}));
            } catch {}
            }

            API.showToast(tfUI("ui.quiz.perfectScore", "Perfekt! {correct}/{total} 🎯", { correct: total, total }));
            API.dispatchProfileUpdate();
          } else {
            API.showToast(tfUI("ui.quiz.completedTryAgain", "Fullført: {correct}/{total} – prøv igjen for full score.", { correct, total }));
          }

          if (person && person.placeId) {
            const plc = API.getPlaceById(person.placeId);
            if (plc) API.pulseMarker(plc.lat, plc.lon);
          }
        }
      });

    } catch (e) {
      dwarn("start crashed:", e);
      API.showToast(tt("ui.quiz.runtimeError", "Quiz-feil: noe krasjet."));
    }
  };



  // ============================================================
  // PUBLIC: startReview({ targetId, setId, questionIds })
  // Målrettet repetisjon uten poeng eller progresjonsmutasjon.
  // ============================================================
  QuizEngine.startReview = async function (request = {}) {
    try {
      const tid = s(request.targetId || request.target_id);
      const requestedSetId = s(request.setId || request.set_id);
      const wantedIds = new Set(arr(request.questionIds || request.question_ids).map(s).filter(Boolean));
      if (!tid || !requestedSetId || !wantedIds.size) {
        API.showToast("Fant ingen spørsmål som trenger repetisjon");
        return false;
      }

      const person =
        API.getPersonById(tid) ||
        (Array.isArray(window.PEOPLE) ? window.PEOPLE.find((p) => s(p?.id) === tid) : null);
      const place =
        API.getPlaceById(tid) ||
        (Array.isArray(window.PLACES) ? window.PLACES.find((p) => s(p?.id) === tid) : null);
      if (!person && !place) {
        API.showToast(tt("ui.quiz.targetMissing", "Fant verken person eller sted"));
        return false;
      }

      const setList = await getTargetSetMetadata(tid);
      const setMeta = setList.find((item) => s(item?.set_id) === requestedSetId);
      if (!setMeta) {
        API.showToast("Fant ikke quizsettet som skal repeteres");
        return false;
      }

      const setData = await loadSetFile(setMeta.file);
      const block = arr(setData?.sets).find((item) => s(item?.set_id) === requestedSetId);
      const allQuestions = arr(block?.questions);
      const questions = allQuestions.filter((question) => wantedIds.has(s(question?.quiz_id || question?.quizId || question?.id)));
      if (!questions.length) {
        API.showToast("Fant ikke spørsmålene som skal repeteres");
        return false;
      }

      const canonicalSetName = s(block?.title || block?.name || block?.label || requestedSetId);
      const setName = window.HG_I18N?.localizeQuizSetTitle?.(tid, block, canonicalSetName) ?? canonicalSetName;
      localStorage.setItem("hg_active_set", requestedSetId);
      openQuiz();
      runQuizFlow({
        title: person ? person.name : (place ? place.name : tt("ui.quiz.title", "Quiz")),
        titleSuffix: `${setName} · ${tt("ui.quiz.review", "Repetisjon")}`,
        progressPrefix: tt("ui.quiz.review", "Repetisjon"),
        targetId: tid,
        questions,
        autoClose: false,
        onEnd: (correct, total, meta) => {
          localStorage.removeItem("hg_active_set");
          const categoryId = getQuizCategoryId(questions);
          const compositeSetId = `${tid}::${requestedSetId}`;
          try {
            window.dispatchEvent(new CustomEvent("hg:quizReviewCompleted", { detail: {
              quizId: compositeSetId,
              targetId: tid,
              placeId: place ? tid : null,
              setId: requestedSetId,
              domain: categoryId,
              categoryId,
              questionIds: Array.from(wantedIds),
              correct,
              total,
              correctAnswers: Array.isArray(meta?.correctAnswers) ? meta.correctAnswers : [],
              answers: Array.isArray(meta?.answers) ? meta.answers : []
            }}));
          } catch {}

          closeQuiz();
          setTimeout(() => {
            openQuizSummary({
              title: person ? person.name : (place ? place.name : tt("ui.quiz.title", "Quiz")),
              lead: tt("ui.quiz.reviewCompleted", "Repetisjon fullført"),
              meta: `${tfUI("ui.quiz.score", "Score: {correct}/{total}", { correct, total })} · ${tt("ui.quiz.noNewPoints", "Ingen nye poeng")}`,
              primaryText: tt("ui.quiz.done", "Ferdig"),
              onPrimary: () => {},
              secondaryText: "",
              onSecondary: null
            });
          }, 180);
        }
      });
      return true;
    } catch (error) {
      dwarn("startReview crashed:", error);
      API.showToast("Kunne ikke starte repetisjonen");
      return false;
    }
  };

  QuizEngine.getTargetSummary = async function (targetId) {
    const tid = s(targetId);
    if (!tid) {
      return { targetId: tid, mode: "none", hasAny: false, totalSets: 0, completedSets: 0, remainingSets: 0, isComplete: false };
    }

    const setList = await getTargetSetMetadata(tid, { summaryOnly: true });
    if (setList.length) {
      const progress = safeParse("hg_quiz_sets_v1", {});
      const completedSets = countCompletedSets(setList, progress);
      const totalSets = setList.length;
      return {
        targetId: tid,
        mode: "sets",
        hasAny: true,
        totalSets,
        completedSets,
        remainingSets: Math.max(totalSets - completedSets, 0),
        isComplete: completedSets >= totalSets && totalSets > 0
      };
    }

    const legacy = (_byTarget && _byTarget.get(tid)) || [];
    if (legacy.length) {
      const history = (window.HGLearningLog?.getQuizHistory?.() ?? []);
      const isComplete = history.some(h => s(h?.id || h?.targetId) === tid);
      return {
        targetId: tid,
        mode: "legacy",
        hasAny: true,
        totalSets: 1,
        completedSets: isComplete ? 1 : 0,
        remainingSets: isComplete ? 0 : 1,
        isComplete
      };
    }

    return {
      targetId: tid,
      mode: "none",
      hasAny: false,
      totalSets: 0,
      completedSets: 0,
      remainingSets: 0,
      isComplete: false
    };
  };

  // ============================================================
  // PUBLIC: init(opts)
  // ============================================================
  QuizEngine.init = function (opts = {}) {
    API = { ...API, ...(opts || {}) };
    if (typeof opts.quizFeedbackMs === "number") QUIZ_FEEDBACK_MS = opts.quizFeedbackMs;
  };

  window.QuizEngine = QuizEngine;
})();
