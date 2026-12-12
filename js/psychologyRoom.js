// js/psychologyRoom.js
// ------------------------------------------------------
// PSYKOLOGROMMET V2
// Spillifisert selvrefleksjon, screening og selvhjelp.
// Ikke helsehjelp, diagnose eller behandling.
// ------------------------------------------------------

(function () {
  const STORAGE_KEYS = {
    profile: "hg_psychology_profile_v1",
    sessions: "hg_psychology_sessions_v1",
    insights: "hg_psychology_insights_v1",
    pathProgress: "hg_psychology_path_progress_v1",
    pathReflections: "hg_psychology_path_reflections_v1",
    workbench: "hg_psychology_workbench_v1",
    innerMap: "hg_psychology_inner_map_v1"
  };

  const DATA_URLS = {
    tests: "data/psychology/psychology_tests.json",
    exercises: "data/psychology/psychology_exercises.json",
    textConfig: "data/psychology/module_text_config.json",
    phenomena: "data/psychology/psychology_phenomena.json",
    tools: "data/psychology/cbt_tools.json",
    paths: "data/psychology/psychology_paths.json",
    theories: "data/psychology/psychology_theories.json"
  };

  let dataCache = null;
  let activeSection = "home";
  let dayReturnTarget = null;

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn("[PsychologyRoom.readJson]", key, err);
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn("[PsychologyRoom.writeJson]", key, err);
    }
  }

  async function fetchJsonSoft(url, fallback) {
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn("[PsychologyRoom.fetchJsonSoft]", url, err);
      return fallback;
    }
  }

  async function loadData() {
    if (dataCache) return dataCache;

    const [tests, exercises, textConfig, phenomena, tools, paths, theoryCatalog] = await Promise.all([
      fetchJsonSoft(DATA_URLS.tests, { tests: [] }),
      fetchJsonSoft(DATA_URLS.exercises, { exercises: [] }),
      fetchJsonSoft(DATA_URLS.textConfig, {}),
      fetchJsonSoft(DATA_URLS.phenomena, { phenomena: [], safety_note: "" }),
      fetchJsonSoft(DATA_URLS.tools, { tools: [], safety_note: "" }),
      fetchJsonSoft(DATA_URLS.paths, { paths: [], safety_note: "" }),
      fetchJsonSoft(DATA_URLS.theories, { chapters: [], theories: [], introduction: "", safety_note: "" })
    ]);

    dataCache = {
      tests: Array.isArray(tests.tests) ? tests.tests : [],
      exercises: Array.isArray(exercises.exercises) ? exercises.exercises : [],
      textConfig: textConfig && typeof textConfig === "object" ? textConfig : {},
      phenomena: Array.isArray(phenomena.phenomena) ? phenomena.phenomena : [],
      phenomenaSafetyNote: String(phenomena.safety_note || "").trim(),
      tools: Array.isArray(tools.tools) ? tools.tools : [],
      toolsSafetyNote: String(tools.safety_note || "").trim(),
      paths: Array.isArray(paths.paths) ? paths.paths : [],
      pathsSafetyNote: String(paths.safety_note || "").trim(),
      theoryChapters: Array.isArray(theoryCatalog.chapters) ? theoryCatalog.chapters : [],
      theories: Array.isArray(theoryCatalog.theories) ? theoryCatalog.theories : [],
      theoryIntroduction: String(theoryCatalog.introduction || "").trim(),
      theorySafetyNote: String(theoryCatalog.safety_note || "").trim()
    };

    return dataCache;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function label(value) {
    return String(value || "")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());
  }

  function navigationIcon(kind) {
    const paths = {
      home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
      phenomena: '<circle cx="12" cy="12" r="8"/><path d="M12 7v10M7 12h10M9 9l6 6M15 9l-6 6"/>',
      practice: '<path d="M7 3h10v4H7zM5 7h14v14H5z"/><path d="m9 14 2 2 4-5"/>',
      theories: '<path d="M12 6C9.3 4.3 6.4 4 3 5v14c3.4-1 6.3-.7 9 1 2.7-1.7 5.6-2 9-1V5c-3.4-1-6.3-.7-9 1zM12 6v14"/>',
      profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>'
    };
    return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' +
      (paths[kind] || paths.home) + '</svg>';
  }

  function makeOverlay() {
    let overlay = document.getElementById("psychologyRoomOverlay");
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.id = "psychologyRoomOverlay";
    overlay.className = "psychology-room-overlay";
    overlay.setAttribute("aria-hidden", "true");
    overlay.innerHTML = `
      <div class="psychology-room-panel" role="dialog" aria-modal="true" aria-labelledby="psychologyRoomTitle">
        <button class="psychology-room-close" type="button" aria-label="Lukk Psykologrommet">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
        </button>
        <div class="psychology-room-content"></div>
        <button class="psychology-room-day-return" type="button" hidden>Til Min dag</button>
        <nav class="psychology-room-footer" aria-label="Navigasjon i Psykologrommet">
          <button type="button" data-psych-nav="home" aria-label="Hjem">${navigationIcon("home")}<span>Hjem</span></button>
          <button type="button" data-psych-nav="phenomena" aria-label="Fenomener">${navigationIcon("phenomena")}<span>Fenomener</span></button>
          <button type="button" data-psych-nav="practice" aria-label="Øvelser og verktøy">${navigationIcon("practice")}<span>Øvelser</span></button>
          <button type="button" data-psych-nav="theories" aria-label="Psykoteori">${navigationIcon("theories")}<span>Teori</span></button>
          <button type="button" data-psych-nav="profile" aria-label="Min oversikt">${navigationIcon("profile")}<span>Oversikt</span></button>
        </nav>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector(".psychology-room-close")?.addEventListener("click", close);
    overlay.querySelector(".psychology-room-day-return")?.addEventListener("click", close);
    const navigation = {
      home: renderHome,
      phenomena: renderPhenomenaList,
      practice: renderToolsList,
      theories: renderTheoryList,
      profile: renderProfile
    };
    Object.entries(navigation).forEach(([section, action]) => {
      overlay.querySelector('[data-psych-nav="' + section + '"]')?.addEventListener("click", () => action());
    });
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    document.addEventListener?.("keydown", (event) => {
      if (!overlay.classList.contains("is-open")) return;
      if (event.key === "Escape") {
        close();
      } else if (event.key === "Tab" && dayReturnTarget) {
        const ordered = /** @type {HTMLElement[]} */ (Array.from(overlay.querySelectorAll(
          'button, a[href], input, select, textarea, summary, [tabindex]'
        ))).filter((node) => node.tabIndex >= 0 && !node.matches(":disabled") &&
          !node.closest("[hidden], [inert]") && node.getClientRects().length);
        const first = ordered[0];
        const last = ordered[ordered.length - 1];
        if (!first) return;
        const current = document.activeElement;
        if (!ordered.some((node) => node === current) || (!event.shiftKey && current === last) ||
            (event.shiftKey && current === first)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }
    });
    return overlay;
  }

  function setActiveSection(section) {
    activeSection = section;
  }

  function setContent(html) {
    const overlay = makeOverlay();
    const content = overlay.querySelector(".psychology-room-content");
    if (content) {
      content.innerHTML = html;
      content.scrollTop = 0;
    }
    overlay.dataset.activeSection = activeSection;
    for (const section of ["home", "phenomena", "practice", "theories", "profile"]) {
      const button = overlay.querySelector('[data-psych-nav="' + section + '"]');
      if (activeSection === section) button?.setAttribute("aria-current", "page");
      else button?.removeAttribute?.("aria-current");
    }
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");
  }

  function close() {
    const overlay = document.getElementById("psychologyRoomOverlay");
    if (!overlay) return;
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    const target = dayReturnTarget;
    dayReturnTarget = null;
    const dayReturn = /** @type {HTMLButtonElement|null} */ (overlay.querySelector(".psychology-room-day-return"));
    if (dayReturn) dayReturn.hidden = true;
    if (target?.isConnected) target.focus({ preventScroll: true });
  }

  function shell(body) {
    return `
      <header class="psychology-room-header">
        <div class="psychology-room-header-logo" aria-hidden="true">Ψ</div>
        <div class="psychology-room-header-copy">
          <div class="psychology-room-kicker">History Go <span aria-hidden="true">/</span> Fagrom</div>
          <h2 id="psychologyRoomTitle">Psykologrommet</h2>
          <p>Forstå · Utforsk · Prøv · Lær</p>
        </div>
      </header>
      ${body}
    `;
  }

  function backButton(target = "home") {
    const label = target === "home" ? "Tilbake til Psykologirommet" : "Tilbake i Psykologirommet";
    return `<button class="psychology-room-back psychology-room-back-nav" type="button" data-psych-back="${escapeHtml(target)}" aria-label="${label}" title="${label}">←</button>`;
  }

  function pathBackButton(pathId) {
    return `<button class="psychology-room-back psychology-room-back-nav" type="button" data-psych-back-path="${escapeHtml(pathId)}" aria-label="Tilbake til 7-dagersløpet" title="Tilbake til 7-dagersløpet">←</button>`;
  }

  function bindBack() {
    document.querySelectorAll("[data-psych-back]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const target = button.dataset.psychBack || "home";
        if (target.startsWith("theory:")) {
          const theory = findById(dataCache?.theories || [], target.slice(7));
          if (theory) renderTheoryDetail(theory);
          else renderTheoryList();
        }
        else if (target === "theories") renderTheoryList();
        else if (target === "phenomena") renderPhenomenaList();
        else if (target === "workbench") renderWorkbench();
        else if (target === "profile") renderProfile();
        else if (target.startsWith("phenomenon:")) {
          const phenomenon = findById(dataCache?.phenomena || [], target.slice(11));
          if (phenomenon) renderPhenomenonDetail(phenomenon);
          else renderPhenomenaList();
        }
        else if (target === "tools") renderToolsList();
        else if (target === "paths") renderPathsList();
        else renderHome();
      });
    });

    document.querySelectorAll("[data-psych-back-path]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const path = findById(dataCache?.paths || [], button.dataset.psychBackPath);
        if (path) renderPathDetail(path);
        else renderPathsList();
      });
    });
  }

  function getTextConfig() {
    return dataCache?.textConfig || {};
  }

  function getScreeningTerms() {
    const config = getTextConfig();
    return Array.isArray(config.terms) ? config.terms : [];
  }

  function getFollowUpText() {
    const config = getTextConfig();
    return String(config.follow_up || "").trim();
  }

  function getProfile() {
    const profile = readJson(STORAGE_KEYS.profile, {});
    return {
      insight_points: Number(profile.insight_points || 0),
      completed_sessions: Number(profile.completed_sessions || 0),
      last_session_at: profile.last_session_at || null,
      screening: profile.screening && typeof profile.screening === "object" ? profile.screening : {},
      psychology_competence: Number(profile.psychology_competence || 0)
    };
  }

  function saveProfile(profile) {
    writeJson(STORAGE_KEYS.profile, profile);
    window.dispatchEvent(new Event("updateProfile"));
    window.dispatchEvent(new CustomEvent("hg:psychology:profile", { detail: { profile } }));
  }

  function appendList(key, entry) {
    const list = readJson(key, []);
    const safeList = Array.isArray(list) ? list : [];
    safeList.push(entry);
    writeJson(key, safeList);
    return safeList;
  }

  // Reflections remain in local browser storage; they are not personality,
  // diagnosis, or gameplay measurements and are never forwarded to Civication.
  function getWorkbenchEntries() {
    const saved = readJson(STORAGE_KEYS.workbench, []);
    return Array.isArray(saved) ? saved.filter((entry) =>
      entry && typeof entry === "object" && typeof entry.situation === "string") : [];
  }

  // Fail closed on unreadable/corrupt local data. Never replace an existing
  // archive with an empty array when the browser cannot read it safely.
  function readWorkbenchForWrite() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.workbench);
      if (raw === null) return { ok: true, entries: [] };
      const entries = JSON.parse(raw);
      if (!Array.isArray(entries) || entries.some((entry) =>
          !entry || typeof entry !== "object" ||
          typeof entry.id !== "string" || typeof entry.situation !== "string")) {
        return { ok: false, reason: "invalid_stored_data" };
      }
      return { ok: true, entries };
    } catch (error) {
      console.warn("[PsychologyRoom.readWorkbenchForWrite]", error);
      return { ok: false, reason: "storage_failed" };
    }
  }

  function saveWorkbench(values = {}) {
    const fields = ["situation", "thoughts", "feelings", "body", "actions", "next_step"];
    const clean = Object.fromEntries(fields.map((field) =>
      [field, String(values[field] || "").trim().slice(0, 2400)]));
    if (!clean.situation) return { saved: false, reason: "situation_required" };
    const current = readWorkbenchForWrite();
    if (!current.ok) return { saved: false, reason: current.reason };
    // The generated ID must not reuse one when two notes are saved quickly.
    const idBase = "psych_workbench_" + Date.now();
    let id = idBase, serial = 1;
    const used = new Set(current.entries.map((item) => item.id));
    while (used.has(id)) id = idBase + "_" + serial++;
    const entry = { id, created_at: new Date().toISOString(), ...clean };
    try {
      // Do not silently drop the oldest entry after the 30th note.
      localStorage.setItem(STORAGE_KEYS.workbench,
        JSON.stringify([...current.entries, entry]));
      return { saved: true, entry };
    } catch (error) {
      console.warn("[PsychologyRoom.saveWorkbench]", error);
      return { saved: false, reason: "storage_failed" };
    }
  }

  function saveWorkbenchFollowUp(entryId, values = {}) {
    const fields = ["tried", "outcome", "new_view", "next_step"];
    const clean = Object.fromEntries(fields.map((field) =>
      [field, String(values[field] || "").trim().slice(0, 2400)]));
    if (!clean.tried || !clean.outcome) return { saved: false, reason: "required_fields" };
  
    const current = readWorkbenchForWrite();
    if (!current.ok) return { saved: false, reason: current.reason };
    const entries = current.entries;
    const index = entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) return { saved: false, reason: "not_found" };
    const previous = entries[index];
    const existing = Array.isArray(previous.follow_ups) ? previous.follow_ups : [];
    const followUp = {
      id: "psych_followup_" + Date.now() + "_" + (existing.length + 1),
      created_at: new Date().toISOString(),
      ...clean
    };
    const entry = { ...previous, follow_ups: [...existing, followUp] };
    entries[index] = entry;
    try {
      localStorage.setItem(STORAGE_KEYS.workbench, JSON.stringify(entries));
    } catch (err) {
      console.warn("[PsychologyRoom.saveWorkbenchFollowUp]", err);
      return { saved: false, reason: "storage_failed" };
    }
    return { saved: true, entry, followUp };
  }


  // Explicit map selection. Store IDs only; never duplicate private note text.
  function getInnerMapIds() {
    const state = readJson(STORAGE_KEYS.innerMap, { selected_ids: [] });
    const ids = Array.isArray(state?.selected_ids) ? state.selected_ids : [];
    const available = new Set(getWorkbenchEntries().map((entry) => entry.id));
    return [...new Set(ids.filter((id) =>
      typeof id === "string" && id.length < 130 && available.has(id)))].slice(0, 16);
  }


  // Connection labels are user-chosen, fixed categories—not inferred
  // emotional patterns or AI-generated descriptions.
  const INNER_MAP_RELATIONS = Object.freeze({
    connected: "Henger sammen med",
    similar: "Ligner på",
    contrast: "Skiller seg fra",
    changed: "Utviklet seg til",
    explore: "Jeg vil undersøke"
  });

  function innerMapPairKey(from, to) {
    return [from, to].sort().join("\u0000");
  }

  function getInnerMapLinks() {
    const state = readJson(STORAGE_KEYS.innerMap, { selected_ids: [], links: [] });
    const stored = Array.isArray(state?.links) ? state.links : [];
    const selected = new Set(getInnerMapIds());
    const seen = new Set();
    const valid = [];
    for (const item of stored) {
      if (!item || typeof item !== "object" ||
          typeof item.from !== "string" || typeof item.to !== "string" ||
          item.from === item.to || item.from.length > 129 || item.to.length > 129 ||
          !selected.has(item.from) || !selected.has(item.to) ||
          typeof item.kind !== "string" ||
          !Object.prototype.hasOwnProperty.call(INNER_MAP_RELATIONS, item.kind)) continue;
      const key = innerMapPairKey(item.from, item.to);
      if (seen.has(key)) continue;
      seen.add(key);
      valid.push({ from: item.from, to: item.to, kind: item.kind });
      if (valid.length === 32) break;
    }
    return valid;
  }


  // Positions are optional, local-only metadata. Maps from v1/v2 remain readable.
  function getInnerMapLayout() {
    const state = readJson(STORAGE_KEYS.innerMap, {});
    const saved = state?.layout && typeof state.layout === "object" &&
      !Array.isArray(state.layout) ? state.layout : {};
    const valid = Object.create(null);
    for (const id of getInnerMapIds()) {
      if (!Object.prototype.hasOwnProperty.call(saved, id)) continue;
      const point = saved[id];
      if (point && typeof point.x === "number" && Number.isFinite(point.x) &&
          typeof point.y === "number" && Number.isFinite(point.y) &&
          point.x >= 0.11 && point.x <= 0.89 && point.y >= 0.1 && point.y <= 0.9) {
        valid[id] = { x: point.x, y: point.y };
      }
    }
    return valid;
  }

  function getInnerMapPositions() {
    const layout = getInnerMapLayout();
    return getInnerMapIds().map((id, index) => ({
      id,
      x: layout[id]?.x ?? (0.15 + (index % 4) * 0.23),
      y: layout[id]?.y ?? (0.14 + Math.floor(index / 4) * 0.22)
    }));
  }


  // A maximum of six user-named groups; only group labels and note-ID references
  // are stored, never copied workbench text or screening values.
  function getInnerMapGroups() {
    const state = readJson(STORAGE_KEYS.innerMap, {});
    const raw = Array.isArray(state?.groups) ? state.groups : [];
    const seen = new Set(), groups = [];
    for (const group of raw) {
      if (!group || typeof group.id !== "string" ||
          !/^group-[1-6]$/.test(group.id) || seen.has(group.id) ||
          typeof group.label !== "string") continue;
      const label = group.label.trim();
      if (!label || label.length > 40) continue;
      seen.add(group.id);
      groups.push({ id: group.id, label });
      if (groups.length === 6) break;
    }
    return groups;
  }

  function getInnerMapAssignments() {
    const state = readJson(STORAGE_KEYS.innerMap, {});
    const raw = state?.assignments && typeof state.assignments === "object" &&
      !Array.isArray(state.assignments) ? state.assignments : {};
    const selected = getInnerMapIds();
    const allowed = new Set(getInnerMapGroups().map((item) => item.id));
    const assignments = Object.create(null);
    for (const id of selected) {
      if (!Object.prototype.hasOwnProperty.call(raw, id)) continue;
      const groupId = raw[id];
      if (typeof groupId === "string" && allowed.has(groupId)) assignments[id] = groupId;
    }
    return assignments;
  }

  function createInnerMapGroup(name) {
    if (typeof name !== "string" || !name.trim() || name.trim().length > 40) {
      return { ok: false, reason: "invalid_label" };
    }
    const label = name.trim();
    const groups = getInnerMapGroups();
    if (groups.length >= 6) return { ok: false, reason: "group_limit" };
    if (groups.some((item) => item.label.toLocaleLowerCase() === label.toLocaleLowerCase())) {
      return { ok: false, reason: "duplicate_group" };
    }
    const id = Array.from({ length: 6 }, (_, index) => "group-" + (index + 1))
      .find((item) => !groups.some((group) => group.id === item));
    return saveInnerMapState(getInnerMapIds(), getInnerMapLinks(), getInnerMapLayout(),
      [...groups, { id, label }], getInnerMapAssignments());
  }

  function setInnerMapGroup(entryId, groupId) {
    const selected = getInnerMapIds();
    if (typeof entryId !== "string" || !selected.includes(entryId) ||
        typeof groupId !== "string" ||
        (groupId !== "" && !getInnerMapGroups().some((group) => group.id === groupId))) {
      return { ok: false, reason: "invalid_group" };
    }
    const assignments = getInnerMapAssignments();
    if (groupId) assignments[entryId] = groupId;
    else delete assignments[entryId];
    return saveInnerMapState(selected, getInnerMapLinks(), getInnerMapLayout(),
      getInnerMapGroups(), assignments);
  }

  function deleteInnerMapGroup(groupId) {
    const groups = getInnerMapGroups();
    if (typeof groupId !== "string" || !groups.some((group) => group.id === groupId)) {
      return { ok: false, reason: "unknown_group" };
    }
    const assignments = getInnerMapAssignments();
    for (const id of Object.keys(assignments)) {
      if (assignments[id] === groupId) delete assignments[id];
    }
    return saveInnerMapState(getInnerMapIds(), getInnerMapLinks(), getInnerMapLayout(),
      groups.filter((group) => group.id !== groupId), assignments);
  }

  function getInnerMapTimeline() {
    return getInnerMapModel().map((entry, index) => ({
      id: entry.id, created_at: entry.created_at,
      follow_up_count: entry.follow_up_count,
      title: (entry.fields.find((field) => field.key === "situation")?.text ||
        "Min refleksjon").slice(0, 100),
      order: index
    })).sort((a, b) => {
      // ISO timestamps from existing records only. Invalid dates go last.
      const aTime = Date.parse(a.created_at), bTime = Date.parse(b.created_at);
      const x = Number.isFinite(aTime) ? aTime : Number.POSITIVE_INFINITY;
      const y = Number.isFinite(bTime) ? bTime : Number.POSITIVE_INFINITY;
      return x - y || a.order - b.order;
    });
  }

  function saveInnerMapState(selectedIds, links, layout = getInnerMapLayout(),
    groups = getInnerMapGroups(), assignments = getInnerMapAssignments()) {
    try {
      // One atomic localStorage key keeps selection and manual connections
      // consistent when one note is removed from the map.
      localStorage.setItem(STORAGE_KEYS.innerMap, JSON.stringify({
        version: 4, selected_ids: selectedIds, links,
        layout: Object.fromEntries(Object.entries(layout).filter(([id]) => selectedIds.includes(id))),
        groups,
        assignments: Object.fromEntries(Object.entries(assignments).filter(([id, groupId]) =>
          selectedIds.includes(id) && groups.some((group) => group.id === groupId)))
      }));
      return { ok: true };
    } catch (error) {
      console.warn("[PsychologyRoom.saveInnerMapState]", error);
      return { ok: false, reason: "storage_failed" };
    }
  }


  function setInnerMapPosition(id, x, y) {
    if (typeof id !== "string" || !getInnerMapIds().includes(id) ||
        typeof x !== "number" || !Number.isFinite(x) ||
        typeof y !== "number" || !Number.isFinite(y)) {
      return { ok: false, reason: "invalid_position" };
    }
    const layout = getInnerMapLayout();
    layout[id] = { x: Math.min(0.89, Math.max(0.11, x)),
      y: Math.min(0.9, Math.max(0.1, y)) };
    return saveInnerMapState(getInnerMapIds(), getInnerMapLinks(), layout);
  }

  function connectInnerMapEntries(from, to, kind) {
    const ids = getInnerMapIds();
    if (typeof from !== "string" || typeof to !== "string" ||
        !ids.includes(from) || !ids.includes(to) || from === to) {
      return { ok: false, reason: "invalid_selection" };
    }
    if (typeof kind !== "string" ||
        !Object.prototype.hasOwnProperty.call(INNER_MAP_RELATIONS, kind)) {
      return { ok: false, reason: "invalid_relation" };
    }
    const links = getInnerMapLinks();
    if (links.some((link) => innerMapPairKey(link.from, link.to) === innerMapPairKey(from, to))) {
      return { ok: false, reason: "already_connected" };
    }
    if (links.length >= 32) return { ok: false, reason: "link_limit" };
    const result = saveInnerMapState(ids, [...links, { from, to, kind }]);
    return result.ok ? { ok: true, count: links.length + 1 } : result;
  }

  function disconnectInnerMapEntries(from, to) {
    const ids = getInnerMapIds();
    const links = getInnerMapLinks();
    const next = links.filter((link) =>
      innerMapPairKey(link.from, link.to) !== innerMapPairKey(from, to));
    if (next.length === links.length) return { ok: false, reason: "not_found" };
    const result = saveInnerMapState(ids, next);
    return result.ok ? { ok: true, count: next.length } : result;
  }

  function toggleInnerMap(entryId) {
    if (!getWorkbenchEntries().some((entry) => entry.id === entryId)) {
      return { ok: false, reason: "unknown_entry" };
    }
    const selected = getInnerMapIds();
    const exists = selected.includes(entryId);
    if (!exists && selected.length >= 16) return { ok: false, reason: "map_limit" };
    const next = exists ? selected.filter((id) => id !== entryId) : [...selected, entryId];
    try {
      const links = getInnerMapLinks().filter((link) =>
        next.includes(link.from) && next.includes(link.to));
      const layout = getInnerMapLayout();
      for (const id of Object.keys(layout)) if (!next.includes(id)) delete layout[id];
      const result = saveInnerMapState(next, links, layout);
      return result.ok ? { ok: true, selected: !exists, count: next.length } : result;
    } catch (error) {
      console.warn("[PsychologyRoom.toggleInnerMap]", error);
      return { ok: false, reason: "storage_failed" };
    }
  }

  function getInnerMapModel() {
    const byId = new Map(getWorkbenchEntries().map((entry) => [entry.id, entry]));
    return getInnerMapIds().map((id) => {
      const entry = byId.get(id);
      return {
        id,
        created_at: entry.created_at || "",
        follow_up_count: Array.isArray(entry.follow_ups) ? entry.follow_ups.length : 0,
        fields: [
          ["situation", "Hendelse"], ["thoughts", "Tanke / tolkning"],
          ["feelings", "Følelse"], ["body", "Kroppens reaksjon"],
          ["actions", "Handling"], ["next_step", "Mulig neste steg"]
        ].map(([key, label]) => ({ key, label, text: String(entry[key] || "").trim() }))
          .filter((field) => field.text)
      };
    });
  }


  function renderInnerMapCanvas(selected, links, caseTitle) {
    if (!selected.length) return "";
    const positions = getInnerMapPositions();
    const groups = new Map(getInnerMapGroups().map((group) => [group.id, group.label]));
    const assignments = getInnerMapAssignments();
    const byId = new Map(positions.map((point) => [point.id, point]));
    const lines = links.map((link) => {
      const a = byId.get(link.from), b = byId.get(link.to);
      if (!a || !b) return "";
      return '<line class="psychology-room-map-edge" data-from="' + escapeHtml(link.from) +
        '" data-to="' + escapeHtml(link.to) + '" x1="' + a.x * 1000 + '" y1="' + a.y * 1000 +
        '" x2="' + b.x * 1000 + '" y2="' + b.y * 1000 + '"/>';
    }).join("");
    const nodes = positions.map((point) => {
      const title = caseTitle.get(point.id) || "Min refleksjon";
      const groupId = assignments[point.id] || "";
      const groupLabel = groups.get(groupId) || "";
      return '<button type="button" class="psychology-room-map-node" data-psych-map-drag="' +
        escapeHtml(point.id) + '" data-psych-group="' + escapeHtml(groupId) +
        '" aria-label="Flytt refleksjon: ' + escapeHtml(title) +
        (groupLabel ? ', gruppe ' + escapeHtml(groupLabel) : "") +
        '" aria-describedby="psychologyMapCanvasHelp" style="left:' + point.x * 100 +
        '%;top:' + point.y * 100 + '%"><span class="psychology-room-map-node-grip" aria-hidden="true">⠿</span>' +
        '<span class="psychology-room-map-node-title">' + escapeHtml(title) +
        (groupLabel ? '<small class="psychology-room-map-group-label">' +
          escapeHtml(groupLabel) + '</small>' : '') + '</span></button>';
    }).join("");
    return '<section class="psychology-room-map-section" aria-label="Visuelt indre kart">' +
      '<h4>Mitt kart – flytt refleksjonene</h4>' +
      '<p class="psychology-room-muted" id="psychologyMapCanvasHelp">Dra med finger eller mus. ' +
      'Bruk piltastene på en valgt refleksjon, og Shift for større steg. ' +
      'På smale skjermer kan kartet rulles sidelengs.</p>' +
      '<div class="psychology-room-map-viewport" tabindex="0" aria-label="Rullbar kartflate">' +
      '<div class="psychology-room-map-stage">' +
      '<svg class="psychology-room-map-edges" viewBox="0 0 1000 1000" ' +
      'preserveAspectRatio="none" aria-hidden="true" focusable="false">' + lines + '</svg>' +
      nodes + '</div></div></section>';
  }


  function bindInnerMapCanvas() {
    /** @type {NodeListOf<HTMLButtonElement>} */ (document.querySelectorAll("[data-psych-map-drag]")).forEach((button) => {
      const id = button.dataset.psychMapDrag;
      const stage = button.closest(".psychology-room-map-stage");
      if (!stage) return;
      /** @type {{pointerId: number, x: number, y: number, moved: boolean, ox: number, oy: number} | null} */
      let drag = null;
      const paint = (x, y) => {
        button.style.left = x * 100 + "%";
        button.style.top = y * 100 + "%";
        stage.querySelectorAll(".psychology-room-map-edge").forEach((line) => {
          if (line.getAttribute("data-from") === id) {
            line.setAttribute("x1", String(x * 1000));
            line.setAttribute("y1", String(y * 1000));
          }
          if (line.getAttribute("data-to") === id) {
            line.setAttribute("x2", String(x * 1000));
            line.setAttribute("y2", String(y * 1000));
          }
        });
      };
      button.addEventListener("pointerdown", (event) => {
        if (!event.isPrimary || event.button !== 0) return;
        const rect = stage.getBoundingClientRect();
        const current = getInnerMapPositions().find((p) => p.id === id);
        if (!current) return;
        event.preventDefault();
        drag = { pointerId: event.pointerId, x: current.x, y: current.y, moved: false,
          ox: event.clientX - rect.left - current.x * rect.width,
          oy: event.clientY - rect.top - current.y * rect.height };
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener("pointermove", (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        const rect = stage.getBoundingClientRect();
        drag.x = Math.min(0.89, Math.max(0.11, (event.clientX - rect.left - drag.ox) / rect.width));
        drag.y = Math.min(0.9, Math.max(0.1, (event.clientY - rect.top - drag.oy) / rect.height));
        drag.moved = true;
        paint(drag.x, drag.y);
      });
      button.addEventListener("pointerup", (event) => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        const current = drag;
        drag = null;
        if (current.moved && !setInnerMapPosition(id, current.x, current.y).ok) {
          window.showToast?.("Kunne ikke lagre plasseringen.");
          renderInnerMap();
        }
      });
      button.addEventListener("pointercancel", () => {
        if (!drag) return;
        drag = null;
        const saved = getInnerMapPositions().find((p) => p.id === id);
        if (saved) paint(saved.x, saved.y);
      });
      button.addEventListener("keydown", (event) => {
        let dx = 0, dy = 0;
        if (event.key === "ArrowLeft") dx = -1;
        else if (event.key === "ArrowRight") dx = 1;
        else if (event.key === "ArrowUp") dy = -1;
        else if (event.key === "ArrowDown") dy = 1;
        else return;
        event.preventDefault();
        const point = getInnerMapPositions().find((p) => p.id === id);
        if (!point) return;
        const step = event.shiftKey ? 0.05 : 0.02;
        const x = Math.min(0.89, Math.max(0.11, point.x + step * dx));
        const y = Math.min(0.9, Math.max(0.1, point.y + step * dy));
        if (setInnerMapPosition(id, x, y).ok) paint(x, y);
        else window.showToast?.("Kunne ikke lagre plasseringen.");
      });
    });
  }


  function renderInnerMapGroups(selected, caseTitle) {
    const groups = getInnerMapGroups();
    const assignments = getInnerMapAssignments();
    const groupRows = groups.map((item) => {
      const count = Object.values(assignments).filter((id) => id === item.id).length;
      return '<li class="psychology-room-map-group-item" data-psych-map-group-row="' +
        escapeHtml(item.id) + '"><span class="psychology-room-map-group-dot ' +
        escapeHtml(item.id) + '" aria-hidden="true"></span><strong>' +
        escapeHtml(item.label) + '</strong><span>' + count + ' refleksjoner</span>' +
        '<button type="button" class="psychology-room-back" data-psych-map-group-delete="' +
        escapeHtml(item.id) + '">Fjern gruppe</button></li>';
    }).join("");
    const noteOptions = selected.map((entry) =>
      '<option value="' + escapeHtml(entry.id) + '">' +
      escapeHtml(caseTitle.get(entry.id) || "Min refleksjon") + '</option>').join("");
    const groupOptions = groups.map((item) =>
      '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.label) +
      '</option>').join("");
    return '<section class="psychology-room-note-section psychology-room-map-groups" ' +
      'aria-labelledby="psychologyMapGroupsHeading"><h4 id="psychologyMapGroupsHeading">Mine temagrupper</h4>' +
      '<p class="psychology-room-muted">Du bestemmer selv navn og tilhørighet. Ingen temaer utledes automatisk.</p>' +
      (groupRows ? '<ul class="psychology-room-map-group-list">' + groupRows + '</ul>' :
        '<p class="psychology-room-muted">Ingen grupper opprettet.</p>') +
      '<form id="psychologyMapGroupCreate" class="psychology-room-form">' +
      '<label>Navn på ny gruppe<input type="text" name="name" maxlength="40" required ' +
      'autocomplete="off" placeholder="For eksempel: Arbeid"></label>' +
      '<button type="submit" class="psychology-room-primary"' +
      (groups.length >= 6 ? ' disabled' : '') + '>Opprett gruppe</button></form>' +
      (selected.length && groups.length ?
        '<form id="psychologyMapGroupAssign" class="psychology-room-form">' +
        '<label>Refleksjon<select name="entry" required>' + noteOptions + '</select></label>' +
        '<label>Gruppe<select name="group"><option value="">Uten gruppe</option>' +
        groupOptions + '</select></label>' +
        '<button type="submit" class="psychology-room-primary">Lagre gruppetilhørighet</button></form>' : '') +
      '<p class="psychology-room-privacy">Gruppenavn lagres lokalt på enheten, uten kryptering. ' +
      'Unngå sensitive opplysninger i navnene.</p></section>';
  }

  function renderInnerMapTimeline() {
    const entries = getInnerMapTimeline();
    const items = entries.map((entry) =>
      '<li class="psychology-room-map-timeline-item"><span class="psychology-room-map-timeline-date">' +
      escapeHtml(/^\d{4}-\d{2}-\d{2}/.test(entry.created_at) ?
        entry.created_at.slice(0, 10) : "Uten dato") + '</span>' +
      '<button type="button" class="psychology-room-inner-open" data-psych-map-timeline-open="' +
      escapeHtml(entry.id) + '"><strong>' + escapeHtml(entry.title) + '</strong><span>' +
      entry.follow_up_count + ' oppfølginger</span></button></li>').join("");
    return '<section class="psychology-room-note-section psychology-room-map-timeline" ' +
      'aria-labelledby="psychologyMapTimelineHeading"><h4 id="psychologyMapTimelineHeading">Min tidslinje</h4>' +
      '<p class="psychology-room-muted">Valgte refleksjoner i datoorden. ' +
      'Tidslinjen viser datoene fra notatene, uten tolkning av utviklingen.</p>' +
      (items ? '<ol class="psychology-room-map-timeline-list">' + items + '</ol>' :
        '<p class="psychology-room-muted">Legg til refleksjoner i kartet for å se dem på tidslinjen.</p>') +
      '</section>';
  }

  function bindInnerMapGroups() {
    document.getElementById("psychologyMapGroupCreate")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const name = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="name"]'))?.value;
      const result = createInnerMapGroup(name);
      if (result.ok) renderInnerMap();
      else window.showToast?.(result.reason === "group_limit" ? "Maksimalt seks grupper." :
        result.reason === "duplicate_group" ? "Gruppen finnes allerede." :
        result.reason === "storage_failed" ? "Kunne ikke lagre gruppen." : "Oppgi et gruppenavn på maks 40 tegn.");
    });
    document.getElementById("psychologyMapGroupAssign")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const entry = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="entry"]'))?.value;
      const group = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="group"]'))?.value;
      const result = setInnerMapGroup(entry, group);
      if (result.ok) renderInnerMap();
      else window.showToast?.("Kunne ikke lagre gruppetilhørigheten.");
    });
    document.querySelectorAll("[data-psych-map-group-delete]").forEach((button) => {
      button.addEventListener("click", () => {
        const result = deleteInnerMapGroup(button.getAttribute("data-psych-map-group-delete"));
        if (result.ok) renderInnerMap();
        else window.showToast?.("Kunne ikke fjerne gruppen.");
      });
    });
    document.querySelectorAll("[data-psych-map-timeline-open]").forEach((button) => {
      button.addEventListener("click", () =>
        renderWorkbenchEntry(button.getAttribute("data-psych-map-timeline-open")));
    });
  }

  function renderInnerMap() {
    setActiveSection("profile");
    const selected = getInnerMapModel();
    const selectedIds = new Set(selected.map((entry) => entry.id));
    const available = getWorkbenchEntries().filter((entry) => !selectedIds.has(entry.id));
    const links = getInnerMapLinks();
    const caseTitle = new Map(selected.map((entry) => [
      entry.id, (entry.fields.find((field) => field.key === "situation")?.text || "Min refleksjon").slice(0, 80)
    ]));
    const linkCards = links.map((link) =>
      '<li class="psychology-room-inner-link"><div class="psychology-room-inner-link-path">' +
      '<span class="psychology-room-inner-link-node">' + escapeHtml(caseTitle.get(link.from) || "") + '</span>' +
      '<span class="psychology-room-inner-link-relation"><span aria-hidden="true">→</span> ' +
      escapeHtml(INNER_MAP_RELATIONS[link.kind]) + '</span>' +
      '<span class="psychology-room-inner-link-node">' + escapeHtml(caseTitle.get(link.to) || "") + '</span>' +
      '</div><button type="button" class="psychology-room-back" data-psych-map-unlink="' +
      escapeHtml(link.from) + '" data-psych-map-unlink-to="' + escapeHtml(link.to) +
      '">Fjern forbindelse</button></li>').join("");
    const options = selected.map((entry) => '<option value="' + escapeHtml(entry.id) + '">' +
      escapeHtml((entry.fields.find((field) => field.key === "situation")?.text || "Min refleksjon").slice(0, 90)) +
      '</option>').join("");
    const kinds = Object.entries(INNER_MAP_RELATIONS).map(([code, label]) =>
      '<option value="' + escapeHtml(code) + '">' + escapeHtml(label) + '</option>').join("");
    const cards = selected.map((entry) => {
      const nodes = entry.fields.map((field, index) =>
        '<li class="psychology-room-inner-node"><span class="psychology-room-inner-node-number" aria-hidden="true">' +
        (index + 1) + '</span><div><strong>' + escapeHtml(field.label) +
        '</strong><p>' + escapeHtml(field.text) + '</p></div></li>').join("");
      return '<article class="psychology-room-inner-case">' +
        '<div class="psychology-room-inner-case-head"><div>' +
        '<span class="psychology-room-note-meta">' +
        escapeHtml(String(entry.created_at).slice(0, 10)) + ' · ' +
        entry.follow_up_count + ' oppfølginger</span><h4>' +
        escapeHtml(entry.fields[0]?.text.slice(0, 140) || "Min refleksjon") +
        '</h4></div><button type="button" class="psychology-room-back" data-psych-map-remove="' +
        escapeHtml(entry.id) + '">Ta ut av kartet</button></div>' +
        '<ol class="psychology-room-inner-chain" aria-label="Feltene du selv har fylt ut">' +
        nodes + '</ol><button type="button" class="psychology-room-inner-open" data-psych-map-open="' +
        escapeHtml(entry.id) + '">Åpne original og oppfølginger →</button></article>';
    }).join("");
    const picker = available.map((entry) =>
      '<button type="button" class="psychology-room-inner-picker" data-psych-map-add="' +
      escapeHtml(entry.id) + '"><span>' +
      escapeHtml(String(entry.created_at || "").slice(0, 10)) + '</span><strong>' +
      escapeHtml(entry.situation.slice(0, 110)) +
      '</strong><span>Legg i kartet +</span></button>').join("");
    setContent(shell(backButton("profile") +
      '<section class="psychology-room-section psychology-room-inner-map">' +
      '<div class="psychology-room-eyebrow">MITT PERSONLIGE KART</div>' +
      '<h3>Mitt indre kart</h3>' +
      '<p class="psychology-room-muted">Du velger hvilke refleksjoner som skal vises. Kartet følger bare det du selv skrev: hendelse, tanke, følelse, kropp, handling og neste steg. Det tolker deg ikke.</p>' +
      '<div class="psychology-room-inner-overview"><strong>' + selected.length +
      '</strong><span>av 16 mulige refleksjoner i kartet</span></div>' +
      renderInnerMapCanvas(selected, links, caseTitle) +
      renderInnerMapGroups(selected, caseTitle) +
      renderInnerMapTimeline() +
      (cards || '<div class="psychology-room-inner-empty"><strong>Et tomt kart er også et godt utgangspunkt.</strong><p>Ingen refleksjoner legges inn automatisk. Velg en lagret situasjon eller opprett en ny.</p></div>') +
      '<section class="psychology-room-note-section psychology-room-inner-links" aria-labelledby="psychologyMapLinksHeading">' +
      '<h4 id="psychologyMapLinksHeading">Mine forbindelser (' + links.length + ')</h4>' +
      '<p class="psychology-room-muted">Du lager forbindelser selv. Ingen sammenhenger foreslås eller analyseres automatisk.</p>' +
      (links.length ? '<ul class="psychology-room-inner-link-list">' + linkCards + '</ul>' :
        '<p class="psychology-room-muted">Du har ikke koblet sammen noen refleksjoner ennå.</p>') +
      (selected.length >= 2 ?
        '<form id="psychologyRoomLinkForm" class="psychology-room-form">' +
        '<label>Fra refleksjon<select name="from" required>' + options + '</select></label>' +
        '<label>Til refleksjon<select name="to" required><option value="">Velg en annen refleksjon</option>' + options + '</select></label>' +
        '<label>Hvordan vil du beskrive forbindelsen?<select name="kind" required>' + kinds + '</select></label>' +
        '<button type="submit" class="psychology-room-primary">Koble sammen</button></form>' :
        '<p class="psychology-room-muted">Legg minst to refleksjoner i kartet for å lage en forbindelse.</p>') +
      '</section>' +
      '<section class="psychology-room-note-section"><h4>Legg til en refleksjon</h4>' +
      (picker || '<p class="psychology-room-muted">Ingen flere lagrede situasjoner å legge til.</p>') +
      '<button type="button" class="psychology-room-primary" data-psych-map-new="1">Skriv en ny refleksjon</button></section>' +
      '<p class="psychology-room-privacy">Kartet lagrer bare ID-er til notater i denne nettleseren. Ingen AI, AHA-overføring eller database. GitHub Pages deler nettleserlagring med andre apper på samme domene, og den er ikke kryptert. Ikke lagre sensitive opplysninger her.</p>' +
      '</section>'));
    bindBack();
    bindInnerMapCanvas();
    bindInnerMapGroups();
    document.querySelectorAll("[data-psych-map-add], [data-psych-map-remove]").forEach((button) => {
      button.addEventListener("click", () => {
        const id = button.dataset.psychMapAdd || button.dataset.psychMapRemove;
        const result = toggleInnerMap(id);
        if (!result.ok) window.showToast?.(result.reason === "map_limit"
          ? "Kartet har plass til 16 refleksjoner." : "Kunne ikke oppdatere kartet.");
        renderInnerMap();
      });
    });
    document.querySelectorAll("[data-psych-map-open]").forEach((button) =>
      button.addEventListener("click", () => renderWorkbenchEntry(button.dataset.psychMapOpen)));
    document.querySelector("[data-psych-map-new]")?.addEventListener("click", renderWorkbench);
    document.getElementById("psychologyRoomLinkForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const fromField = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="from"]'));
      const toField = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="to"]'));
      const kindField = /** @type {HTMLSelectElement | null} */ (form.querySelector('select[name="kind"]'));
      const result = connectInnerMapEntries(fromField?.value, toField?.value, kindField?.value);
      if (!result.ok) {
        const errors = {
          invalid_selection: "Velg to forskjellige refleksjoner.",
          already_connected: "Disse refleksjonene er allerede koblet sammen.",
          link_limit: "Kartet har plass til 32 forbindelser.",
          storage_failed: "Kunne ikke lagre forbindelsen på denne enheten."
        };
        window.showToast?.(errors[result.reason] || "Velg en gyldig forbindelse.");
        return;
      }
      renderInnerMap();
    });
    document.querySelectorAll("[data-psych-map-unlink]").forEach((button) => {
      button.addEventListener("click", () => {
        const result = disconnectInnerMapEntries(button.dataset.psychMapUnlink,
          button.dataset.psychMapUnlinkTo);
        if (!result.ok) window.showToast?.("Kunne ikke fjerne forbindelsen.");
        else renderInnerMap();
      });
    });
  }

  function renderWorkbenchEntry(entryId) {
    const entry = getWorkbenchEntries().find((item) => item.id === entryId);
    if (!entry) {
      renderProfile();
      window.showToast?.("Refleksjonen finnes ikke lenger på denne enheten");
      return;
    }
    setActiveSection("profile");
    const originals = [
      ["situation", "Hva skjedde konkret?"],
      ["thoughts", "Hva tenkte eller antok jeg?"],
      ["feelings", "Hvilke følelser la jeg merke til?"],
      ["body", "Hva merket jeg i kroppen?"],
      ["actions", "Hva gjorde jeg?"],
      ["next_step", "Hva ville jeg prøve?"]
    ];
    const followUps = Array.isArray(entry.follow_ups) ? entry.follow_ups : [];
    const originalHtml = originals.map(([key, heading]) =>
      `<div class="psychology-room-note-field"><h4>${escapeHtml(heading)}</h4><p>${escapeHtml(entry[key] || "Ikke fylt ut")}</p></div>`).join("");
    const followUpHtml = followUps.map((item, index) =>
      `<article class="psychology-room-followup-card">
        <div class="psychology-room-note-meta">Oppfølging ${index + 1} · ${escapeHtml(String(item.created_at || "").slice(0, 10))}</div>
        <div class="psychology-room-note-field"><h4>Hva prøvde jeg?</h4><p>${escapeHtml(item.tried || "")}</p></div>
        <div class="psychology-room-note-field"><h4>Hva skjedde?</h4><p>${escapeHtml(item.outcome || "")}</p></div>
        ${item.new_view ? `<div class="psychology-room-note-field"><h4>Ser jeg annerledes på situasjonen?</h4><p>${escapeHtml(item.new_view)}</p></div>` : ""}
        ${item.next_step ? `<div class="psychology-room-note-field"><h4>Hva vil jeg prøve videre?</h4><p>${escapeHtml(item.next_step)}</p></div>` : ""}
      </article>`).join("");
  

    const linkedPathsHtml = pathsForWorkbench(entry.id).map((path) => {
      const progress = getPathProgress(path.id);
      const reflections = readPathReflections()[path.id] || {};
      const dayHistory = Object.entries(reflections)
        .filter(([dayNo, item]) => Number(dayNo) >= 1 && Number(dayNo) <= 7 &&
          typeof item?.reflection === "string" && item.reflection.trim())
        .sort(([a], [b]) => Number(a) - Number(b))
        .map(([dayNo, item]) => '<div class="psychology-room-note-field"><h4>Dag ' +
          escapeHtml(dayNo) + '</h4><p>' + escapeHtml(item.reflection) + '</p></div>').join("");
      return '<article class="psychology-room-linked-path"><strong>' + escapeHtml(path.title) +
        '</strong><p class="psychology-room-muted">' +
        (progress?.completed_at ? 'Fullført' : 'Pågår: ' + (progress?.completed_days?.length || 0) + '/7 dager') +
        '</p>' + (dayHistory || '<p class="psychology-room-muted">Ingen dagrefleksjoner registrert ennå.</p>') +
        '<button type="button" class="psychology-room-back" data-psych-open-linked-path="' +
        escapeHtml(path.id) + '">Åpne 7-dagersløpet</button></article>';
    }).join("");

    setContent(shell(`${backButton("profile")}
      <section class="psychology-room-workbench psychology-room-workbench-detail">
        <div class="psychology-room-eyebrow">TANKEVERKSTED / DIN SITUASJON</div>
        <h3>Fra refleksjon til erfaring</h3>
        <p class="psychology-room-muted">Opprinnelig notat · ${escapeHtml(String(entry.created_at || "").slice(0, 10))}</p>
        <section class="psychology-room-note-section">
          <h4>Den første refleksjonen</h4>
          <div class="psychology-room-note-fields">${originalHtml}</div>
        </section>
        <section class="psychology-room-note-section psychology-room-inner-action">
          <h4>Mitt indre kart</h4>
          <p class="psychology-room-muted">Du bestemmer om denne refleksjonen skal vises i kartet. Ingen automatisk tolkning.</p>
          <button type="button" class="psychology-room-back" data-psych-toggle-map="${escapeHtml(entry.id)}">${getInnerMapIds().includes(entry.id) ? "Fjern fra Mitt indre kart" : "Legg i Mitt indre kart"}</button>
          <button type="button" class="psychology-room-inner-open" data-psych-open-map="1">Åpne Mitt indre kart →</button>
        </section>
        <section class="psychology-room-note-section">
          <h4>Oppfølginger (${followUps.length})</h4>
          ${followUpHtml || '<p class="psychology-room-muted">Ingen oppfølginger ennå. Du kan komme tilbake til samme situasjon flere ganger.</p>'}
        </section>
        <section class="psychology-room-note-section">
          <h4>7-dagersløp knyttet til situasjonen</h4>
          ${linkedPathsHtml || '<p class="psychology-room-muted">Ingen løp knyttet til denne situasjonen.</p>'}
          <button type="button" class="psychology-room-primary" data-psych-choose-linked-path="1">Velg et 7-dagersløp</button>
          <p class="psychology-room-muted">Du velger selv løpet. Daglige refleksjoner vises her når løpet er knyttet til situasjonen, uten å endre originalnotatet.</p>
        </section>
        <form id="psychologyRoomWorkbenchFollowUpForm" class="psychology-room-form">
          <h4>Legg til en oppfølging</h4>
          <label class="psychology-room-textarea-label"><span>1. Hva prøvde du, eller valgte du å ikke gjøre?</span>
            <textarea name="tried" rows="3" maxlength="2400" required></textarea>
          </label>
          <label class="psychology-room-textarea-label"><span>2. Hva skjedde etterpå?</span>
            <textarea name="outcome" rows="3" maxlength="2400" required></textarea>
          </label>
          <label class="psychology-room-textarea-label"><span>3. Ser du annerledes på situasjonen nå? (valgfritt)</span>
            <textarea name="new_view" rows="3" maxlength="2400"></textarea>
          </label>
          <label class="psychology-room-textarea-label"><span>4. Hva vil du eventuelt prøve videre? (valgfritt)</span>
            <textarea name="next_step" rows="3" maxlength="2400"></textarea>
          </label>
          <p class="psychology-room-privacy">Oppfølgingen lagres sammen med dette notatet bare i denne nettleseren. Den gir ingen skår, diagnose eller Civication-kompetanse.</p>
          <button class="psychology-room-primary" type="submit">Lagre oppfølging</button>
        </form>
        <section class="psychology-room-note-section" aria-labelledby="psychologyRoomAhaShareHeading">
          <h4 id="psychologyRoomAhaShareHeading">Kopier en selvvalgt innsikt</h4>
          <p class="psychology-room-privacy">Ingen privat tekst sendes til AHA, og automatisk overføring er deaktivert, også når du er innlogget på AHA. Du kan fortsatt kopiere din egen korte tekst eller lage en kryptert sikkerhetskopi fra Min oversikt.</p>
          <form id="psychologyRoomAhaShareForm" class="psychology-room-form">
            <label class="psychology-room-textarea-label">
              <span>Min valgte tekst (ikke hele refleksjonsnotatet)</span>
              <textarea name="selected_insight" rows="3" maxlength="1500" required placeholder="Skriv en kort innsikt du ønsker å kopiere …"></textarea>
            </label>
            <div class="psychology-room-hero-actions">
              <button type="button" class="psychology-room-back" data-psych-copy-aha="1">Kopier valgt tekst</button>
            </div>
            <p class="psychology-room-muted" id="psychologyRoomAhaShareStatus" role="status" aria-live="polite">Ingen overføring til AHA. Teksten kopieres bare når du trykker på knappen.</p>
          </form>
        </section>
      </section>
    `));
    bindBack();
    document.querySelector("[data-psych-toggle-map]")?.addEventListener("click", (event) => {
      const button = /** @type {HTMLElement} */ (event.currentTarget);
      const result = toggleInnerMap(button.dataset.psychToggleMap);
      if (!result.ok) window.showToast?.("Kunne ikke oppdatere kartet.");
      else renderWorkbenchEntry(entry.id);
    });
    document.querySelector("[data-psych-open-map]")?.addEventListener("click", renderInnerMap);
    const ahaShareForm = /** @type {HTMLFormElement | null} */ (document.getElementById("psychologyRoomAhaShareForm"));
    const ahaShareStatus = document.getElementById("psychologyRoomAhaShareStatus");
    const ahaShareText = /** @type {HTMLTextAreaElement | null} */ (ahaShareForm?.querySelector('textarea[name="selected_insight"]') || null);
    // No verified AHA private origin is available. Disable all window.open
    // and postMessage for private selected reflections. Clipboard is opt-in.
    function selectedAhaText() {
      const text = String(ahaShareText?.value || "").trim();
      return text.length > 0 && text.length <= 1500 ? text : null;
    }
    document.querySelector("[data-psych-copy-aha]")?.addEventListener("click", async () => {
      const selected = selectedAhaText();
      if (!selected) {
        ahaShareStatus.textContent = "Skriv først en kort tekst du vil kopiere.";
        return;
      }
      try {
        await navigator.clipboard.writeText(selected);
        ahaShareStatus.textContent = "Valgt tekst er kopiert lokalt. Oppbevar den selv til en verifisert AHA-adresse er tilgjengelig.";
      } catch {
        ahaShareText.focus();
        ahaShareText.select();
        ahaShareStatus.textContent = "Marker teksten og kopier den selv. Ingen tekst er sendt til AHA.";
      }
    });
    document.querySelector("[data-psych-choose-linked-path]")?.addEventListener("click", () => renderPathsList(entry.id));
    document.querySelectorAll("[data-psych-open-linked-path]").forEach((button) => {
      button.addEventListener("click", () => {
        const path = findById(dataCache?.paths || [], button.dataset.psychOpenLinkedPath);
        if (path) renderPathDetail(path);
      });
    });
    document.getElementById("psychologyRoomWorkbenchFollowUpForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const values = Object.fromEntries(["tried", "outcome", "new_view", "next_step"]
        .map((field) => [field, form.elements[field]?.value || ""]));
      const result = saveWorkbenchFollowUp(entry.id, values);
      if (!result.saved) {
        window.showToast?.(result.reason === "required_fields" ? "Fyll ut hva du prøvde og hva som skjedde"
          : "Oppfølgingen ble IKKE lagret. Kontroller ledig plass og nettleserlagring.");
        return;
      }
      window.showToast?.("Oppfølgingen er lagret på denne enheten");
      renderWorkbenchEntry(entry.id);
    });
  }

  function renderWorkbench() {
    setActiveSection("home");
    const recent = getWorkbenchEntries().slice(-1)[0] || null;
    setContent(shell(`${backButton()}
      <section class="psychology-room-workbench">
        <div class="psychology-room-eyebrow">TRINN 01 / OBSERVER</div>
        <h3>Tankeverksted</h3>
        <p class="psychology-room-lead">Utforsk én situasjon uten å sette merkelapp på deg selv.</p>
        <p class="psychology-room-muted">Skill det som skjedde fra tolkningen din. Du velger selv hvilket fenomen du vil lese om etterpå.</p>
        <form id="psychologyRoomWorkbenchForm" class="psychology-room-form">
          <label class="psychology-room-textarea-label"><span>1. Hva skjedde konkret?</span>
            <textarea name="situation" rows="3" maxlength="2400" placeholder="Beskriv en bestemt hendelse …" required></textarea>
          </label>
          <label class="psychology-room-textarea-label"><span>2. Hva tenkte eller antok du?</span>
            <textarea name="thoughts" rows="3" maxlength="2400" placeholder="Hva var tolkningen din?"></textarea>
          </label>
          <div class="psychology-room-workbench-grid">
            <label class="psychology-room-textarea-label"><span>3. Hvilke følelser la du merke til?</span>
              <textarea name="feelings" rows="3" maxlength="2400"></textarea>
            </label>
            <label class="psychology-room-textarea-label"><span>4. Hva merket du i kroppen?</span>
              <textarea name="body" rows="3" maxlength="2400"></textarea>
            </label>
          </div>
          <label class="psychology-room-textarea-label"><span>5. Hva gjorde du?</span>
            <textarea name="actions" rows="3" maxlength="2400" placeholder="Hva var handlingen eller reaksjonen?"></textarea>
          </label>
          <label class="psychology-room-textarea-label"><span>6. Hva vil du undersøke eller prøve neste gang? (valgfritt)</span>
            <textarea name="next_step" rows="2" maxlength="2400"></textarea>
          </label>
          <p class="psychology-room-privacy">Lagring skjer bare lokalt i nettleseren på denne enheten. Ingen svar sendes til Civication, brukes til diagnostikk eller gir kompetansepoeng.</p>
          <button class="psychology-room-primary" type="submit">Lagre og utforsk fenomener →</button>
        </form>
        ${recent ? '<div class="psychology-room-workbench-recent"><span>Sist lagret refleksjon</span><strong>' +
          escapeHtml(recent.situation.slice(0, 180)) + '</strong></div>' : ""}
      </section>
    `));
    bindBack();
    document.getElementById("psychologyRoomWorkbenchForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const values = Object.fromEntries(["situation", "thoughts", "feelings", "body", "actions", "next_step"]
        .map((field) => [field, form.elements[field]?.value || ""]));
      const result = saveWorkbench(values);
      if (!result.saved) {
        window.showToast?.(result.reason === "situation_required"
          ? "Beskriv først en konkret hendelse."
          : "Refleksjonen ble IKKE lagret. Kontroller ledig plass og nettleserlagring før du prøver igjen.");
        return;
      }
      window.showToast?.("Refleksjonen er lagret på denne enheten");
      renderPhenomenaList(true);
    });
  }

  function readPathProgress() {
    const raw = readJson(STORAGE_KEYS.pathProgress, {});
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  }

  // Course navigation must not announce success if private local data was not saved.
  function persistPathData(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn("[PsychologyRoom.persistPathData]", key, err);
      return false;
    }
  }

  function writePathProgress(progress) {
    if (!persistPathData(STORAGE_KEYS.pathProgress, progress && typeof progress === "object" ? progress : {})) return false;
    window.dispatchEvent(new Event("updateProfile"));
    window.dispatchEvent(new CustomEvent("hg:psychology:path-progress", { detail: { progress: readPathProgress() } }));
    return true;
  }

  function getPathProgress(pathId) {
    const progress = readPathProgress();
    const item = progress[pathId];
    if (!item || typeof item !== "object") return null;
    return {
      path_id: pathId,
      started_at: item.started_at || null,
      current_day: Number(item.current_day || 1),
      completed_days: Array.isArray(item.completed_days) ? item.completed_days.map(Number).filter(Boolean) : [],
      completed_at: item.completed_at || null,
      reward_claimed_at: item.reward_claimed_at || null,
      workbench_entry_id: typeof item.workbench_entry_id === "string" ? item.workbench_entry_id : null
    };
  }

  function savePathProgressItem(pathId, item) {
    const progress = readPathProgress();
    progress[pathId] = item;
    return writePathProgress(progress);
  }

  function readPathReflections() {
    const raw = readJson(STORAGE_KEYS.pathReflections, {});
    return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  }

  function writePathReflections(reflections) {
    if (!persistPathData(STORAGE_KEYS.pathReflections,
      reflections && typeof reflections === "object" && !Array.isArray(reflections) ? reflections : {})) return false;
    window.dispatchEvent(new Event("updateProfile"));
    return true;
  }

  function getDayReflection(pathId, dayNumber) {
    const reflections = readPathReflections();
    const pathReflections = reflections?.[pathId];
    const dayReflection = pathReflections && typeof pathReflections === "object" ? pathReflections[String(Number(dayNumber))] : null;
    return dayReflection && typeof dayReflection === "object" ? dayReflection : { reflection: "", updated_at: null };
  }

  function saveDayReflection(pathId, dayNumber, reflectionText) {
    if (!pathId || !Number.isFinite(Number(dayNumber))) return null;
    const reflections = readPathReflections();
    const pathReflections = reflections[pathId] && typeof reflections[pathId] === "object" && !Array.isArray(reflections[pathId]) ? reflections[pathId] : {};
    const entry = {
      reflection: String(reflectionText || "").trim(),
      updated_at: new Date().toISOString()
    };
    reflections[pathId] = { ...pathReflections, [String(Number(dayNumber))]: entry };
    return writePathReflections(reflections) ? entry : null;
  }

  function startPath(path, workbenchEntryId = null) {
    if (!path?.id) return;
    const existing = getPathProgress(path.id);
    if (existing?.started_at) {
      renderPathDetail(path);
      return;
    }

    if (!savePathProgressItem(path.id, {
      path_id: path.id,
      started_at: new Date().toISOString(),
      current_day: 1,
      completed_days: [],
      completed_at: null,
      reward_claimed_at: null,
      workbench_entry_id: getWorkbenchEntries().some((item) => item.id === workbenchEntryId) ? workbenchEntryId : null
    })) {
      window.showToast?.("Løpet kunne ikke lagres på denne enheten");
      return;
    }
    window.showToast?.(`Startet: ${path.title}`);
    renderPathDetail(path);
  }

  // Associations are a deliberate choice; neither linking nor viewing a note
  // produces an exercise completion, score or Civication event.
  function linkPathToWorkbench(pathId, entryId) {
    if (!findById(dataCache?.paths || [], pathId)) return { linked: false, reason: "unknown_path" };
    if (!getWorkbenchEntries().some((item) => item.id === entryId)) return { linked: false, reason: "not_found" };
    const progress = getPathProgress(pathId);
    if (!progress?.started_at || progress.completed_at) return { linked: false, reason: "not_active" };
    if (progress.workbench_entry_id && progress.workbench_entry_id !== entryId &&
        getWorkbenchEntries().some((item) => item.id === progress.workbench_entry_id)) {
      return { linked: false, reason: "already_linked" };
    }
    if (!savePathProgressItem(pathId, { ...progress, workbench_entry_id: entryId })) {
      return { linked: false, reason: "storage_failed" };
    }
    return { linked: true, path_id: pathId, workbench_entry_id: entryId };
  }

  function pathsForWorkbench(entryId) {
    const progress = readPathProgress();
    return (dataCache?.paths || []).filter((path) => progress[path.id]?.workbench_entry_id === entryId);
  }

  function completePathDay(path, dayNumber, reflectionText = "") {
    if (!path?.id || !Number.isFinite(Number(dayNumber))) return;

    const dayNo = Number(dayNumber);
    const existing = getPathProgress(path.id);
    if (!existing?.started_at || existing.completed_at || dayNo !== existing.current_day ||
        !Array.isArray(path.days) || !path.days.some((day) => Number(day.day) === dayNo)) {
      window.showToast?.("Denne dagen kan ikke fullføres nå");
      return;
    }
    const savedReflection = getDayReflection(path.id, dayNo).reflection || "";
    const finalReflection = String(reflectionText || savedReflection || "").trim();
    if (!finalReflection) {
      window.showToast?.("Skriv en kort refleksjon før du fullfører dagen");
      return;
    }

    const now = new Date().toISOString();
    if (!saveDayReflection(path.id, dayNo, finalReflection)) {
      window.showToast?.("Refleksjonen kunne ikke lagres. Dagen er ikke fullført.");
      return;
    }

    const totalDays = Array.isArray(path.days) ? path.days.length : Number(path.duration_days || 7);
    const completed = new Set(existing.completed_days || []);
    completed.add(dayNo);
    const completedDays = [...completed].sort((a, b) => a - b);
    const isCompleted = completedDays.length >= totalDays;

    const updated = {
      ...existing,
      completed_days: completedDays,
      current_day: isCompleted ? totalDays : Math.min(totalDays, dayNo + 1),
      completed_at: isCompleted ? (existing.completed_at || now) : null
    };

    if (isCompleted && !existing.reward_claimed_at) updated.reward_claimed_at = now;
    if (!savePathProgressItem(path.id, updated)) {
      window.showToast?.("Dagens fremdrift kunne ikke lagres. Prøv igjen.");
      return;
    }

    const dayEntry = {
      id: `psych_path_day_${path.id}_${dayNo}_${Date.now()}`,
      type: "path_day",
      source_id: path.id,
      title: `${path.title} – dag ${dayNo}`,
      reflection: finalReflection,
      insight_points: 0,
      path_id: path.id,
      day: dayNo,
      created_at: now
    };
    appendList(STORAGE_KEYS.sessions, dayEntry);
    appendList(STORAGE_KEYS.insights, dayEntry);

    if (isCompleted && !existing.reward_claimed_at) {
      const reward = path.completion_reward || {};
      const points = Number(reward.insight_points || 0);
      if (points > 0) {
        const profile = getProfile();
        profile.insight_points += points;
        profile.completed_sessions += 1;
        profile.last_session_at = now;
        saveProfile(profile);
      }

      const completionEntry = {
        id: `psych_path_completed_${path.id}_${Date.now()}`,
        type: "path_completion",
        source_id: path.id,
        title: path.title,
        reflection: `Fullført 7-dagersløp: ${path.title}`,
        insight_points: points,
        path_id: path.id,
        created_at: now,
        badge_hint: reward.badge_hint || null
      };
      appendList(STORAGE_KEYS.sessions, completionEntry);
      appendList(STORAGE_KEYS.insights, completionEntry);
      window.showToast?.(`Fullført løp: +${points} innsikt 🧠`);
    } else {
      window.showToast?.(`Dag ${dayNo} fullført`);
    }

    renderPathDetail(path);
  }

  function mergeScreening(oldScreening, newDimensions) {
    const merged = { ...(oldScreening || {}) };
    Object.entries(newDimensions || {}).forEach(([dim, score]) => {
      const oldScore = Number(merged[dim]);
      const newScore = Number(score);
      if (Number.isFinite(oldScore)) merged[dim] = Math.round(oldScore * 0.6 + newScore * 0.4);
      else merged[dim] = Math.round(newScore);
    });
    return merged;
  }

  function scoreTest(test, form) {
    const min = Number(test?.scale?.min ?? 1);
    const max = Number(test?.scale?.max ?? 5);
    const denom = Math.max(1, max - min);
    const answers = {};
    const grouped = {};

    (test.questions || []).forEach((question) => {
      const raw = Number(form.elements[question.id]?.value);
      answers[question.id] = raw;
      const adjusted = question.reverse ? max - (raw - min) : raw;
      const normalized = Math.max(0, Math.min(100, ((adjusted - min) / denom) * 100));
      const dimension = String(question.dimension || "generell");
      grouped[dimension] = grouped[dimension] || [];
      grouped[dimension].push(normalized);
    });

    const dimensions = Object.fromEntries(
      Object.entries(grouped).map(([dimension, values]) => [dimension, Math.round(values.reduce((sum, v) => sum + v, 0) / values.length)])
    );

    const sorted = Object.entries(dimensions).sort((a, b) => b[1] - a[1]);
    const [topDimension = "", topScore = 0] = sorted[0] || [];

    const matchingRules = (test.result_rules || [])
      .filter((rule) => rule.dimension === topDimension && Number(topScore) >= Number(rule.min || 0))
      .sort((a, b) => Number(b.min || 0) - Number(a.min || 0));

    const bestRule = matchingRules[0] || null;
    const resultLanguage = String(getTextConfig().result_language || "").trim();
    const defaultText = resultLanguage === "faglig_screening"
      ? `Dette er et screeningmønster knyttet til ${topDimension || "dette området"}. Bruk resultatet som et øyeblikksbilde av hvordan du svarer akkurat nå.`
      : "Svarene dine er lagret som et screeningmønster. Bruk dette som et øyeblikksbilde av hvordan du svarer akkurat nå.";

    return {
      answers,
      dimensions,
      top_dimension: topDimension,
      top_score: Number(topScore) || 0,
      result_title: bestRule?.title || "Screeningprofil registrert",
      result_text: bestRule?.text || defaultText,
      recommended_exercise_id: bestRule?.recommended_exercise_id || null
    };
  }

  function findById(list, id) {
    return (Array.isArray(list) ? list : []).find((item) => String(item?.id || "") === String(id || "")) || null;
  }

  function titleFor(list, id) {
    const item = findById(list, id);
    return item?.title || id;
  }

  function renderTags(values) {
    const list = Array.isArray(values) ? values : [];
    if (!list.length) return "";
    return `<div class="psychology-room-tag-row">${list.map((item) => `<span class="psychology-room-tag">${escapeHtml(item)}</span>`).join("")}</div>`;
  }

  function renderRelatedActions(title, ids, source, kind) {
    const entries = (Array.isArray(ids) ? ids : [])
      .map((id) => findById(source, id)).filter(Boolean);
    if (!entries.length) return "";
    return '<section class="psychology-room-related"><h4>' + escapeHtml(title) +
      '</h4><div class="psychology-room-related-grid">' +
      entries.map((item) => '<button type="button" class="psychology-room-related-action" data-psych-related="' +
        escapeHtml(kind) + '" data-psych-related-id="' + escapeHtml(item.id) +
        '"><strong>' + escapeHtml(item.title) + '</strong><span aria-hidden="true">↗</span></button>').join("") +
      '</div></section>';
  }

  function renderLinkedList(title, ids, sourceList, className = "psychology-room-link-list") {
    const list = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (!list.length) return "";
    return `<section class="${escapeHtml(className)}"><h4>${escapeHtml(title)}</h4><ul>${list.map((id) => `<li>${escapeHtml(titleFor(sourceList, id))}</li>`).join("")}</ul></section>`;
  }


  // Learning cards reference canonical Fagverk chapter and emne IDs. They never
  // score mental health, modify psychology competence, or award insight points.
  function theoryChapterLink(chapterId) {
    return "fagverk.html?subject=psykologi&chapter=" + encodeURIComponent(chapterId);
  }

  function theoryEmneLink(emneId) {
    return "fagverk.html?subject=psykologi&emne=" + encodeURIComponent(emneId);
  }

  function renderTheoryList() {
    setActiveSection("theories");
    const chapters = dataCache?.theoryChapters || [];
    const theories = dataCache?.theories || [];
    const sections = chapters.map((chapter) => {
      const grouped = theories.filter((item) => item.chapter_id === chapter.id);
      if (!grouped.length) return "";
      return '<section class="psychology-room-theory-group"><div class="psychology-room-theory-head"><h4>' +
        escapeHtml(chapter.title) + '</h4><a href="' + escapeHtml(theoryChapterLink(chapter.id)) +
        '">Les fagverkskapittelet ↗</a></div><div class="psychology-room-list">' +
        grouped.map((item) => '<button class="psychology-room-list-item psychology-room-card" type="button" data-theory-id="' +
          escapeHtml(item.id) + '"><strong>' + escapeHtml(item.title) + '</strong><span>' +
          escapeHtml(item.teaching_view?.idea || item.idea) + '</span></button>').join("") + '</div></section>';
    }).join("");
    setContent(shell(backButton() + '<section class="psychology-room-section"><h3>Psykoteori</h3><p class="psychology-room-muted">' +
      escapeHtml(dataCache?.theoryIntroduction || "Innføring i psykologiske teorier.") +
      '</p><a class="psychology-room-fagverk-link" href="fagverk.html?subject=psykologi">Åpne hele psykologifagverket ↗</a></section>' +
      (sections || '<p class="psychology-room-muted">Ingen teorier funnet.</p>') + 
      (dataCache?.theorySafetyNote ? '<p class="psychology-room-safety-note">' + escapeHtml(dataCache.theorySafetyNote) + '</p>' : '')));
    bindBack();
    document.querySelectorAll("[data-theory-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(theories, button.dataset.theoryId);
        if (theory) renderTheoryDetail(theory);
      });
    });
  }

  function renderTheoryDetail(theory) {
    setActiveSection("theories");
    const theories = dataCache?.theories || [];
    const chapter = (dataCache?.theoryChapters || []).find((item) => item.id === theory.chapter_id);
    const comparison = findById(theories, theory.compare_with);
    const related = (theory.related_phenomena || []).map((id) =>
      findById(dataCache?.phenomena || [], id)).filter(Boolean);
    const reading = theory.teaching_view || theory;
    const information = [
      ["Kjerneidé", reading.idea],
      ["Hvordan undersøkes dette?", reading.method],
      ["Begrensninger og kritikk", reading.limit],
      ["Undervisningseksempel 1 (hypotetisk)", theory.example],
      ["Undervisningseksempel 2 (hypotetisk)", theory.example_secondary]
    ].map(([heading, value]) => '<section><h4>' + escapeHtml(heading) + '</h4><p>' +
      escapeHtml(value || "") + '</p></section>').join("");
    const comparisonHtml = comparison
      ? '<section class="psychology-room-theory-compare"><h4>Sammenlign teoriene</h4><p>' +
        escapeHtml(theory.contrast || "") + '</p><button type="button" class="psychology-room-mini-action" data-theory-compare="' +
        escapeHtml(comparison.id) + '">Se ' + escapeHtml(comparison.title) + ' →</button></section>'
      : '';
    const phenomenaHtml = related.length
      ? '<section class="psychology-room-section"><h4>Beslektede fenomener</h4><div class="psychology-room-theory-links">' +
        related.map((item) => '<button type="button" class="psychology-room-mini-action" data-theory-phenomenon="' +
          escapeHtml(item.id) + '">' + escapeHtml(item.title) + ' →</button>').join("") + '</div></section>'
      : '';
    const additionalEmnes = Array.isArray(theory.related_emne_links)
      ? theory.related_emne_links.filter((item) => item?.emne_id && item.title && item.why && item.emne_id !== theory.emne_id)
      : [];
    const extraEmneHtml = additionalEmnes.length
      ? '<div class="psychology-room-theory-related-emner"><h5>Også relevant for</h5>' +
        additionalEmnes.map((item) => '<p><a class="psychology-room-fagverk-link" href="' +
          escapeHtml(theoryEmneLink(item.emne_id)) + '">' + escapeHtml(item.title) +
          ' ↗</a><span> ' + escapeHtml(item.why) + '</span></p>').join("") + '</div>'
      : '';
    const references = Array.isArray(theory.reference_links) ? theory.reference_links.filter((item) =>
      item && /^https:\/\/[^\s"'<>]+$/.test(String(item.url || "")) && item.title && item.supports) : [];
    const featuredUrls = Array.isArray(reading.featured_reference_urls)
      ? reading.featured_reference_urls : [];
    const featured = featuredUrls.length
      ? featuredUrls.map((url) => references.find((item) => item.url === url)).filter(Boolean)
      : references;
    const preferred = featuredUrls.length ? featured.slice(0, 4) : references;
    const remaining = featuredUrls.length
      ? references.filter((item) => !preferred.some((selected) => selected.url === item.url))
      : [];
    const referenceItems = (items) => '<ul class="psychology-room-theory-references">' +
      items.map((item) => '<li><a href="' + escapeHtml(item.url) +
        '" target="_blank" rel="noopener noreferrer">' + escapeHtml(item.title) +
        ' ↗</a><span>' + escapeHtml(item.supports) + '</span></li>').join("") + '</ul>';
    const sourcesHtml = references.length
      ? '<section class="psychology-room-theory-source"><h4>Kilder og videre lesning</h4>' +
        '<p>Kildene viser den historiske bakgrunnen og forskningen bak kortet. For fordypning, se psykologifagverket.</p>' +
        referenceItems(preferred) +
        (remaining.length ? '<details><summary>Vis flere kilder (' + remaining.length +
          ')</summary>' + referenceItems(remaining) + '</details>' : '') +
        '</section>'
      : '';
    setContent(shell(backButton("theories") + '<article class="psychology-room-detail psychology-room-theory-detail">' +
      '<div class="psychology-room-kicker">Psykoteori · ' + escapeHtml(chapter?.title || "Psykologi") + '</div>' +
      '<h3>' + escapeHtml(theory.title) + '</h3><p class="psychology-room-muted">' +
      escapeHtml(theory.founders || "") + ' · ' + escapeHtml(reading.period || theory.period || "") + '</p>' +
      information + comparisonHtml + phenomenaHtml + sourcesHtml +
      '<section class="psychology-room-theory-source"><h4>Fordypning i psykologifagverket</h4>' +
      '<p>Kortet er en innføring. Les hele fagkapittelet for forskning, historikk og kildegrunnlag.</p>' +
      '<div class="psychology-room-theory-links"><a class="psychology-room-fagverk-link" href="' +
      escapeHtml(theoryChapterLink(theory.chapter_id)) + '">Les ' + escapeHtml(chapter?.title || "kapittelet") +
      ' ↗</a><a class="psychology-room-fagverk-link" href="' + escapeHtml(theoryEmneLink(theory.emne_id)) +
      '">Åpne tilknyttet fagverksemne ↗</a></div>' + extraEmneHtml + '</section>' +
      (dataCache?.theorySafetyNote ? '<p class="psychology-room-safety-note">' + escapeHtml(dataCache.theorySafetyNote) + '</p>' : '') +
      '</article>'));
    bindBack();
    document.querySelector("[data-theory-compare]")?.addEventListener("click", () => {
      if (comparison) renderTheoryDetail(comparison);
    });
    document.querySelectorAll("[data-theory-phenomenon]").forEach((button) => {
      button.addEventListener("click", () => {
        const phenomenon = findById(dataCache?.phenomena || [], button.dataset.theoryPhenomenon);
        if (phenomenon) renderPhenomenonDetail(phenomenon, { type: "theory", theoryId: theory.id });
      });
    });
  }

  function renderTheoryCrossLinks(phenomenon) {
    const theories = (dataCache?.theories || []).filter((item) =>
      Array.isArray(item.related_phenomena) && item.related_phenomena.includes(phenomenon.id));
    if (!theories.length) return "";
    return '<section class="psychology-room-section"><h4>Teoretisk bakgrunn</h4><div class="psychology-room-theory-links">' +
      theories.map((item) => '<button type="button" class="psychology-room-mini-action" data-phenomenon-theory="' +
        escapeHtml(item.id) + '">' + escapeHtml(item.title) + ' →</button>').join("") + '</div></section>';
  }

  function renderHome() {
    setActiveSection("home");
    const profile = getProfile();
    const pathProgress = readPathProgress();
    const activePaths = Object.values(pathProgress).filter((item) => item && !item.completed_at).length;
    const sessions = readJson(STORAGE_KEYS.sessions, []);
    const recent = Array.isArray(sessions) ? sessions[sessions.length - 1] : null;
    const suggested = [
      "unngaelsesforsterkning", "ruminasjon", "bekreftelsesbias"
    ].map((id) => findById(dataCache?.phenomena || [], id)).filter(Boolean);

    setContent(shell(`
      <section class="psychology-room-hero">
        <div class="psychology-room-eyebrow"><span class="psychology-room-spark" aria-hidden="true"></span> DIN ARBEIDSFLATE</div>
        <h3>Hva vil du forstå<br><em>i dag?</em></h3>
        <p>Begynn med en konkret situasjon. Undersøk et mønster, prøv en øvelse og finn forskningen bak.</p>
        <div class="psychology-room-hero-actions">
          <button class="psychology-room-hero-primary" type="button" data-psych-action="workbench">Åpne tankeverkstedet <span aria-hidden="true">↗</span></button>
          <button class="psychology-room-hero-secondary" type="button" data-psych-action="tests">Ta en frivillig innsjekk <span aria-hidden="true">→</span></button>
        </div>
      </section>
      <section class="psychology-room-section psychology-room-journey">
        <div class="psychology-room-section-heading">
          <div><div class="psychology-room-eyebrow">ET SAMMENHENGENDE LØP</div><h3>Fra opplevelse til innsikt</h3></div>
          <span class="psychology-room-section-count">01 — 04</span>
        </div>
        <div class="psychology-room-journey-grid">
          <div class="psychology-room-journey-item"><span class="psychology-room-journey-index">01</span><strong>Observer</strong><p>Beskriv hendelsen, tankene, følelsene, kroppen og handlingen.</p><button type="button" data-psych-action="workbench">Åpne tankeverkstedet →</button></div>
          <div class="psychology-room-journey-item"><span class="psychology-room-journey-index">02</span><strong>Forstå</strong><p>Finn et fenomen som kan belyse situasjonen.</p><button type="button" data-psych-action="phenomena">Utforsk fenomener →</button></div>
          <div class="psychology-room-journey-item"><span class="psychology-room-journey-index">03</span><strong>Prøv</strong><p>Bruk et konkret verktøy eller en øvelse.</p><button type="button" data-psych-action="tools">Åpne verktøy →</button></div>
          <div class="psychology-room-journey-item"><span class="psychology-room-journey-index">04</span><strong>Lær</strong><p>Se hvordan forskere har undersøkt fenomenet.</p><button type="button" data-psych-action="theories">Utforsk Psykoteori →</button></div>
        </div>
      </section>
      <section class="psychology-room-section psychology-room-featured">
        <div class="psychology-room-section-heading"><div><div class="psychology-room-eyebrow">UTFORSK ET MØNSTER</div><h3>Et sted å begynne</h3></div></div>
        <div class="psychology-room-featured-grid">
          ${suggested.map((item, index) => `<button class="psychology-room-featured-card" type="button" data-psych-focus="${escapeHtml(item.id)}">
            <span class="psychology-room-featured-number">0${index + 1}</span><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.short || "")}</span>
            <span class="psychology-room-featured-arrow" aria-hidden="true">↗</span>
          </button>`).join("")}
        </div>
      </section>
      <section class="psychology-room-section psychology-room-continue">
        <div class="psychology-room-continue-copy">
          <div class="psychology-room-eyebrow">DIN EGEN OVERSIKT</div>
          <h3>${recent ? "Fortsett der du slapp" : "Ta vare på det du lærer"}</h3>
          <p>${recent ? "Siste aktivitet: " + escapeHtml(recent.title || "Refleksjon") : "Refleksjoner og øvelser samles i din egen oversikt."}</p>
          <div class="psychology-room-meta-row"><span>${profile.completed_sessions} økter</span><span>${activePaths} aktive løp</span></div>
        </div>
        <button type="button" class="psychology-room-continue-button" data-psych-action="profile">Min oversikt →</button>
      </section>
      <section class="psychology-room-utility-row psychology-room-utility-row--three">
        <button type="button" data-psych-action="journal">Fri refleksjon <span aria-hidden="true">↗</span></button>
        <button type="button" data-psych-action="paths">7-dagersløp <span aria-hidden="true">↗</span></button>
        <button type="button" data-psych-action="inner-map">Mitt indre kart <span aria-hidden="true">↗</span></button>
      </section>
      <p class="psychology-room-safety-inline">Refleksjon og faglig informasjon – ikke diagnostikk eller behandling.</p>
    `));

    document.querySelectorAll("[data-psych-action='workbench']").forEach((button) => button.addEventListener("click", renderWorkbench));
    document.querySelector("[data-psych-action='tests']")?.addEventListener("click", renderTestList);
    document.querySelector("[data-psych-action='exercises']")?.addEventListener("click", renderExerciseList);
    document.querySelector("[data-psych-action='phenomena']")?.addEventListener("click", () => renderPhenomenaList());
    document.querySelector("[data-psych-action='theories']")?.addEventListener("click", renderTheoryList);
    document.querySelector("[data-psych-action='tools']")?.addEventListener("click", renderToolsList);
    document.querySelector("[data-psych-action='paths']")?.addEventListener("click", renderPathsList);
    document.querySelector("[data-psych-action='journal']")?.addEventListener("click", renderJournal);
    document.querySelector("[data-psych-action='profile']")?.addEventListener("click", renderProfile);
    document.querySelector("[data-psych-action='inner-map']")?.addEventListener("click", renderInnerMap);
    document.querySelectorAll("[data-psych-focus]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = findById(dataCache?.phenomena || [], button.dataset.psychFocus);
        if (item) renderPhenomenonDetail(item);
      });
    });
  }

  function renderTestList() {
    setActiveSection("home");
    const tests = dataCache?.tests || [];
    setContent(shell(`${backButton()}<section class="psychology-room-list">${tests.map(test => `<button class="psychology-room-list-item psychology-room-card" type="button" data-test-id="${escapeHtml(test.id)}"><strong>${escapeHtml(test.title)}</strong><span>${escapeHtml(test.description)}</span></button>`).join("") || `<p class="psychology-room-muted">Ingen tester funnet.</p>`}</section>`));
    bindBack();
    document.querySelectorAll("[data-test-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const test = tests.find(item => item.id === button.dataset.testId);
        if (test) renderTest(test);
      });
    });
  }

  function renderTest(test) {
    setActiveSection("home");
    setContent(shell(`${backButton()}<form id="psychologyRoomTestForm" class="psychology-room-form"><h3>${escapeHtml(test.title)}</h3><p class="psychology-room-muted">${escapeHtml(test.description)}</p>${(test.questions || []).map(question => `<fieldset class="psychology-room-question"><legend>${escapeHtml(question.text)}</legend><div class="psychology-room-scale">${[1,2,3,4,5].map(value => `<label><input type="radio" name="${escapeHtml(question.id)}" value="${value}" required><span>${value}</span></label>`).join("")}</div></fieldset>`).join("")}<button class="psychology-room-primary" type="submit">Lagre test</button></form>`));
    bindBack();
    document.getElementById("psychologyRoomTestForm")?.addEventListener("submit", event => {
      event.preventDefault();
      const results = scoreTest(test, event.currentTarget);
      completeSession("screening", test.id, test.title, 10, "", results);
      renderScreeningResult(test, results);
    });
  }

  function renderScreeningResult(test, result) {
    setActiveSection("home");
    const exercise = (dataCache?.exercises || []).find((item) => item.id === result.recommended_exercise_id);
    const highGuidance = Number(result.top_score) >= 70;
    const followUpText = getFollowUpText();
    const terms = getScreeningTerms();
    setContent(shell(`${backButton()}<section class="psychology-room-result"><h3>${escapeHtml(test.title)}</h3><p class="psychology-room-kicker">${escapeHtml(result.result_title)}</p><p>${escapeHtml(result.result_text)}</p>${terms.length ? `<p class="psychology-room-muted"><strong>Faglige nøkkelord:</strong> ${escapeHtml(terms.join(", "))}</p>` : ""}<p class="psychology-room-guidance">Dette er screening og selvinnsikt, ikke en endelig klinisk vurdering.</p>${highGuidance && followUpText ? `<p class="psychology-room-guidance">${escapeHtml(followUpText)}</p>` : ""}<section class="psychology-room-section"><h4>Dimensjonsscorer</h4>${Object.entries(result.dimensions || {}).map(([dim, score]) => `<div class="psychology-room-score"><span>${escapeHtml(dim)}</span><strong>${escapeHtml(score)}</strong></div>`).join("")}</section>${exercise ? `<button class="psychology-room-primary" type="button" data-open-exercise="${escapeHtml(exercise.id)}">Anbefalt øvelse: ${escapeHtml(exercise.title)}</button>` : ""}</section>`));
    bindBack();
    document.querySelector("[data-open-exercise]")?.addEventListener("click", () => { if (exercise) renderExercise(exercise); });
  }

  function renderExerciseList() {
    setActiveSection("practice");
    const exercises = dataCache?.exercises || [];
    setContent(shell(`${backButton()}<section class="psychology-room-list">${exercises.map(exercise => `<button class="psychology-room-list-item psychology-room-card" type="button" data-exercise-id="${escapeHtml(exercise.id)}"><strong>${escapeHtml(exercise.title)}</strong><span>${escapeHtml(exercise.description)}</span></button>`).join("") || `<p class="psychology-room-muted">Ingen øvelser funnet.</p>`}</section>`));
    bindBack();
    document.querySelectorAll("[data-exercise-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const exercise = exercises.find(item => item.id === button.dataset.exerciseId);
        if (exercise) renderExercise(exercise);
      });
    });
  }

  function renderExercise(exercise, context = null) {
    setActiveSection("practice");
    const isPathContext = context?.type === "path";
    const path = isPathContext ? findById(dataCache?.paths || [], context.pathId) : null;
    const contextText = path ? `Denne øvelsen hører til: ${path.title} – dag ${Number(context.dayNumber || 1)}` : "";
    const back = path ? pathBackButton(path.id) : context?.type === "phenomenon" ? backButton("phenomenon:" + context.phenomenonId) : backButton();
    setContent(shell(`${back}<form id="psychologyRoomExerciseForm" class="psychology-room-form"><h3>${escapeHtml(exercise.title)}</h3>${contextText ? `<p class="psychology-room-path-context">${escapeHtml(contextText)}</p>` : ""}<p class="psychology-room-muted">${escapeHtml(exercise.description)}</p><ol class="psychology-room-steps">${(exercise.steps || []).map(step => `<li>${escapeHtml(step.text)}</li>`).join("")}</ol><label class="psychology-room-textarea-label">Kort refleksjon${exercise.reflection_optional ? " (valgfritt)" : ""}<textarea name="reflection" rows="5"${exercise.reflection_optional ? "" : " required"}></textarea></label><button class="psychology-room-primary" type="submit">Lagre øvelse</button></form>`));
    bindBack();
    document.getElementById("psychologyRoomExerciseForm")?.addEventListener("submit", event => {
      event.preventDefault();
      const reflection = String(/** @type {any} */ (event.currentTarget).elements.reflection?.value || "").trim();
      completeSession("exercise", exercise.id, exercise.title, Number(exercise.reward?.insight_points || 5), reflection, null, { returnPathId: path?.id || null, returnPhenomenonId: context?.type === "phenomenon" ? context.phenomenonId : null });
    });
  }

  function renderPhenomenaList(fromWorkbench = false) {
    fromWorkbench = fromWorkbench === true;
    setActiveSection("phenomena");
    const phenomena = dataCache?.phenomena || [];
    const workbenchNotice = fromWorkbench ? '<div class="psychology-room-workbench-next"><span>TRINN 02 / FORSTÅ</span><strong>Velg selv et fenomen å undersøke</strong><p>Dette er begreper fra psykologien, ikke en automatisk tolkning av refleksjonen din.</p></div>' : "";
    setContent(shell(`${backButton(fromWorkbench ? "workbench" : "home")}${workbenchNotice}<section class="psychology-room-section"><h3>Fenomenleksikon</h3><p class="psychology-room-muted">Psykologiske fenomener og kognitive mønstre som kan hjelpe deg å forstå egne reaksjoner.</p></section><section class="psychology-room-list">${phenomena.map((item) => `<button class="psychology-room-list-item psychology-room-card" type="button" data-phenomenon-id="${escapeHtml(item.id)}"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.short || "")}</span>${renderTags(item.appears_when)}</button>`).join("") || `<p class="psychology-room-muted">Ingen fenomener funnet.</p>`}</section>`));
    bindBack();
    document.querySelectorAll("[data-phenomenon-id]").forEach((button) => {
      button.addEventListener("click", () => {
        const item = findById(phenomena, button.dataset.phenomenonId);
        if (item) renderPhenomenonDetail(item, fromWorkbench ? { type: "workbench" } : null);
      });
    });
  }

  function renderPhenomenonDetail(item, context = null) {
    setActiveSection("phenomena");
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    const back = path ? pathBackButton(path.id) : context?.type === "theory" ? backButton("theory:" + context.theoryId) : backButton("phenomena");
    setContent(shell(`${back}<article class="psychology-room-detail psychology-room-phenomenon-detail">
      <div class="psychology-room-kicker">${escapeHtml(item.category || "fenomen")}</div>
      <h3>${escapeHtml(item.title)}</h3>
      ${context?.type === "workbench" ? '<p class="psychology-room-privacy">Du har valgt dette fenomenet selv etter å ha skrevet en refleksjon. Ingen automatisk analyse er gjort.</p>' : ""}
      <p class="psychology-room-lead">${escapeHtml(item.short || "")}</p>
      <p>${escapeHtml(item.description || "")}</p>
      ${renderTags(item.appears_when)}
      ${renderLinkedList("Vanlige tegn", item.common_signs, [])}
      ${renderLinkedList("Spørsmål å undersøke", item.helpful_questions, [])}
      <section class="psychology-room-next"><div class="psychology-room-eyebrow">FRA BEGREP TIL HANDLING</div><h3>Hva vil du gjøre videre?</h3>
      ${renderRelatedActions("Prøv et refleksjonsverktøy", item.related_tools, dataCache?.tools || [], "tool")}
      ${renderRelatedActions("Prøv en kort øvelse", item.related_exercises, dataCache?.exercises || [], "exercise")}
      ${renderRelatedActions("Undersøk en innsjekk", item.related_tests, dataCache?.tests || [], "test")}
      </section>
      ${item.history_go_angle ? `<p class="psychology-room-guidance">${escapeHtml(item.history_go_angle)}</p>` : ""}
      ${renderTheoryCrossLinks(item)}
      ${dataCache?.phenomenaSafetyNote ? `<p class="psychology-room-safety-note">${escapeHtml(dataCache.phenomenaSafetyNote)}</p>` : ""}
      </article>`));
    bindBack();
    document.querySelectorAll("[data-psych-related]").forEach((button) => {
      button.addEventListener("click", () => {
        const kind = button.dataset.psychRelated;
        const id = button.dataset.psychRelatedId;
        if (kind === "tool") {
          const tool = findById(dataCache?.tools || [], id);
          if (tool) renderToolDetail(tool, path ? { type: "path", pathId: path.id } : { type: "phenomenon", phenomenonId: item.id });
        } else if (kind === "exercise") {
          const exercise = findById(dataCache?.exercises || [], id);
          if (exercise) renderExercise(exercise, path ? { type: "path", pathId: path.id } : { type: "phenomenon", phenomenonId: item.id });
        } else if (kind === "test") {
          const test = findById(dataCache?.tests || [], id);
          if (test) renderTest(test);
        }
      });
    });
    document.querySelectorAll("[data-phenomenon-theory]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(dataCache?.theories || [], button.dataset.phenomenonTheory);
        if (theory) renderTheoryDetail(theory);
      });
    });
  }

  function getToolCompletions(toolId) {
    const sessions = readJson(STORAGE_KEYS.sessions, []);
    return (Array.isArray(sessions) ? sessions : []).filter((entry) => entry && entry.type === "tool" && String(entry.source_id || "") === String(toolId || ""));
  }

  // Builds the stored worksheet text from the player's step and reflection answers.
  // Shared by the interactive form and the programmatic completeTool API.
  function buildToolReflection(tool, stepValues, reflectionValues) {
    const steps = Array.isArray(tool?.steps) ? tool.steps : [];
    const questions = Array.isArray(tool?.reflection_questions) ? tool.reflection_questions : [];
    const stepAnswers = steps
      .map((step, index) => {
        const value = String((Array.isArray(stepValues) ? stepValues[index] : "") || "").trim();
        return value ? `${step.text || step} → ${value}` : "";
      })
      .filter(Boolean);
    const reflectionAnswers = questions
      .map((question, index) => {
        const value = String((Array.isArray(reflectionValues) ? reflectionValues[index] : "") || "").trim();
        return value ? `${question} ${value}` : "";
      })
      .filter(Boolean);
    return [...stepAnswers, ...reflectionAnswers].join("\n").trim();
  }

  // Applies the concrete player effect for finishing a CBT tool: logs the session,
  // adds insight points and (anti-farmed) psychology competence via completeSession.
  function runToolCompletion(tool, combinedReflection, context) {
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    completeSession("tool", tool.id, tool.title, Number(tool.reward?.insight_points || 0), combinedReflection, null, {
      returnPathId: path?.id || null,
      returnPhenomenonId: context?.type === "phenomenon" ? context.phenomenonId : null
    });
  }

  // Programmatic completion (used by tests / future automation). Returns a result
  // object instead of rendering; the concrete psyche effect still runs.
  function completeTool(toolId, answers = {}) {
    const tool = findById(dataCache?.tools || [], toolId);
    if (!tool) return { completed: false, reason: "unknown_tool" };
    const combined = buildToolReflection(tool, answers.steps, answers.reflections);
    if (!combined) return { completed: false, reason: "empty" };
    runToolCompletion(tool, combined, answers.pathId ? { type: "path", pathId: answers.pathId } : null);
    return { completed: true, tool_id: tool.id, insight_points: Number(tool.reward?.insight_points || 0) };
  }

  function renderToolsList() {
    setActiveSection("practice");
    const tools = dataCache?.tools || [];
    setContent(shell(`${backButton()}<section class="psychology-room-section"><h3>CBT-verktøy</h3><p class="psychology-room-muted">Kognitive og atferdsbaserte verktøy for strukturert selvhjelp. Fyll ut verktøyet steg for steg. Refleksjonene dine blir ikke brukt som psykologiske målinger eller Civication-poeng.</p></section><section class="psychology-room-list">${tools.map((tool) => {
      const done = getToolCompletions(tool.id).length;
      return `<button class="psychology-room-list-item psychology-room-card" type="button" data-tool-id="${escapeHtml(tool.id)}"><strong>${escapeHtml(tool.title)}</strong><span>${escapeHtml(tool.short || "")}</span>${renderTags([label(tool.type), `${Number(tool.duration_minutes || 0)} min`, ...(done ? [`Utfylt ${done}×`] : [])])}</button>`;
    }).join("") || `<p class="psychology-room-muted">Ingen verktøy funnet.</p>`}</section>`));
    bindBack();
    document.querySelectorAll("[data-tool-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const tool = findById(tools, button.dataset.toolId);
        if (tool) renderToolDetail(tool);
      });
    });
  }

  function renderToolDetail(tool, context = null) {
    setActiveSection("practice");
    const reward = tool.reward || {};
    const points = Number(reward.insight_points || 0);
    const path = context?.type === "path" ? findById(dataCache?.paths || [], context.pathId) : null;
    const back = path ? pathBackButton(path.id) : context?.type === "phenomenon" ? backButton("phenomenon:" + context.phenomenonId) : backButton("tools");
    const steps = Array.isArray(tool.steps) ? tool.steps : [];
    const questions = Array.isArray(tool.reflection_questions) ? tool.reflection_questions : [];
    const priorCompletions = getToolCompletions(tool.id).length;

    setContent(shell(`${back}<form id="psychologyRoomToolForm" class="psychology-room-form"><div class="psychology-room-kicker">${escapeHtml(label(tool.type || "verktøy"))}</div><h3>${escapeHtml(tool.title)}</h3><p>${escapeHtml(tool.short || "")}</p>${renderTags([`${Number(tool.duration_minutes || 0)} min`, ...(priorCompletions ? [`Utfylt ${priorCompletions}×`] : [])])}${renderLinkedList("Når brukes det", tool.when_to_use, [])}<section class="psychology-room-section"><h4>Fyll ut verktøyet</h4>${steps.map((step, index) => `<label class="psychology-room-textarea-label"><span class="psychology-room-step-number">${index + 1}.</span> ${escapeHtml(step.text || step)}<textarea name="step_${index}" rows="2" placeholder="Ditt svar"></textarea></label>`).join("")}</section>${questions.length ? `<section class="psychology-room-section"><h4>Refleksjonsspørsmål</h4>${questions.map((question, index) => `<label class="psychology-room-textarea-label">${escapeHtml(question)}<textarea name="reflection_${index}" rows="2"></textarea></label>`).join("")}</section>` : ""}${renderLinkedList("Relaterte fenomener", tool.related_phenomena, dataCache?.phenomena || [])}${renderLinkedList("Relaterte øvelser", tool.related_exercises, dataCache?.exercises || [])}<button class="psychology-room-primary" type="submit">Fullfør verktøy${points ? ` (+${escapeHtml(points)} innsikt)` : ""}</button>${dataCache?.toolsSafetyNote ? `<p class="psychology-room-safety-note">${escapeHtml(dataCache.toolsSafetyNote)}</p>` : ""}</form>`));
    bindBack();
    document.getElementById("psychologyRoomToolForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const elements = /** @type {any} */ (event.currentTarget).elements;
      const stepValues = steps.map((step, index) => String(elements[`step_${index}`]?.value || ""));
      const reflectionValues = questions.map((question, index) => String(elements[`reflection_${index}`]?.value || ""));
      const combined = buildToolReflection(tool, stepValues, reflectionValues);
      if (!combined) {
        window.showToast?.("Fyll ut minst ett felt før du fullfører verktøyet");
        return;
      }
      runToolCompletion(tool, combined, context);
    });
  }

  function renderPathsList(workbenchEntryId = null) {
    setActiveSection("practice");
    const paths = dataCache?.paths || [];
    const selectedEntry = getWorkbenchEntries().find((item) => item.id === workbenchEntryId);
    const contextHtml = selectedEntry ?
      '<section class="psychology-room-path-link"><span class="psychology-room-note-meta">DIN SITUASJON</span><strong>' +
        escapeHtml(selectedEntry.situation.slice(0, 220)) +
        '</strong><p>Velg selv hvilket av de seks løpene du ønsker å knytte til denne situasjonen.</p>' +
        '<button type="button" class="psychology-room-back" data-psych-return-workbench="1">Tilbake til situasjonen</button></section>' : "";
    setContent(shell(`${backButton()}${contextHtml}<section class="psychology-room-section"><h3>7-dagersløp</h3><p class="psychology-room-muted">Velg et løp som passer temaet du vil arbeide med. Du bestemmer selv om du vil lese fagstoffet og prøve øvelsene. Skriv en kort refleksjon for å fullføre hver dag.</p></section><section class="psychology-room-list">${paths.map((path) => {
      const progress = getPathProgress(path.id);
      const completed = progress?.completed_days?.length || 0;
      const total = Array.isArray(path.days) ? path.days.length : Number(path.duration_days || 7);
      const status = progress?.completed_at ? "Fullført" : progress?.started_at ? `${completed}/${total} dager` : "Ikke startet";
      return `<button class="psychology-room-list-item psychology-room-card" type="button" data-path-id="${escapeHtml(path.id)}"><strong>${escapeHtml(path.title)}</strong><span>${escapeHtml(path.description || "")}</span>${renderTags([`${total} dager`, status, ...(path.focus || [])])}</button>`;
    }).join("") || `<p class="psychology-room-muted">Ingen løp funnet.</p>`}</section>`));
    bindBack();
    document.querySelector("[data-psych-return-workbench]")?.addEventListener("click", () => {
      if (selectedEntry) renderWorkbenchEntry(selectedEntry.id);
    });
    document.querySelectorAll("[data-path-id]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const path = findById(paths, button.dataset.pathId);
        if (path) renderPathDetail(path, selectedEntry?.id || null);
      });
    });
  }

  function renderPathDayAction(kind, title, buttonText, datasetName, idValue) {
    const hasItem = Boolean(idValue);
    const dataAttr = hasItem ? ` data-${datasetName}="${escapeHtml(idValue)}"` : " disabled";
    return `<button class="psychology-room-mini-action" type="button"${dataAttr}><strong>${escapeHtml(buttonText)}</strong><span>${escapeHtml(title || "Ikke satt opp for denne dagen")}</span></button>`;
  }

  function renderActivePathDay(path, day, currentDay) {
    if (!day) return "";
    const phenomenon = findById(dataCache?.phenomena || [], day.phenomenon_id);
    const tool = findById(dataCache?.tools || [], day.tool_id);
    const exercise = findById(dataCache?.exercises || [], day.exercise_id);
    const saved = getDayReflection(path.id, currentDay).reflection || "";

    return `<section class="psychology-room-active-day"><div class="psychology-room-kicker">Dagens steg</div><h4>Dag ${escapeHtml(currentDay)}: ${escapeHtml(day.title || "")}</h4>${day.reflection_prompt ? `<p class="psychology-room-guidance">${escapeHtml(day.reflection_prompt)}</p>` : ""}<ul class="psychology-room-link-list"><li>Fenomen: ${escapeHtml(phenomenon?.title || day.phenomenon_id || "Ikke satt")}</li><li>Verktøy: ${escapeHtml(tool?.title || day.tool_id || "Ikke satt")}</li><li>Øvelse: ${escapeHtml(exercise?.title || day.exercise_id || "Ikke satt")}</li></ul><div class="psychology-room-day-actions">${renderPathDayAction("phenomenon", phenomenon?.title || day.phenomenon_id || "", "Les fenomen", "path-phenomenon-id", phenomenon?.id || "")}${renderPathDayAction("tool", tool?.title || day.tool_id || "", "Bruk verktøy", "path-tool-id", tool?.id || "")}${renderPathDayAction("exercise", exercise?.title || day.exercise_id || "", "Gjør øvelse", "path-exercise-id", exercise?.id || "")}</div><p class="psychology-room-muted">Fenomen, verktøy og øvelse er frivillige. Refleksjonen er det som fullfører dagen.</p><div class="psychology-room-day-reflection"><label class="psychology-room-textarea-label">Dagens refleksjon<textarea id="psychologyRoomDayReflection" rows="4" placeholder="Hva la du merke til i dag?">${escapeHtml(saved)}</textarea></label><button class="psychology-room-primary" type="button" data-save-day-reflection="${escapeHtml(currentDay)}">Lagre refleksjon</button></div><button class="psychology-room-primary" type="button" data-complete-path-day="${escapeHtml(currentDay)}">Fullfør dag</button></section>`;
  }

  function renderPathDetail(path, workbenchEntryId = null) {
    setActiveSection("practice");
    if (!path?.id) return renderPathsList();
    const progress = getPathProgress(path.id);
    const days = Array.isArray(path.days) ? path.days : [];
    const completedDays = new Set(progress?.completed_days || []);
    const total = days.length || Number(path.duration_days || 7);
    const currentDay = progress?.current_day || 1;
    const isStarted = Boolean(progress?.started_at);
    const isCompleted = Boolean(progress?.completed_at);
    const reward = path.completion_reward || {};
    const activeDay = days.find((day) => Number(day.day || 0) === Number(currentDay)) || days[Math.max(0, Number(currentDay) - 1)] || null;
    const activeDayHtml = isStarted && !isCompleted ? renderActivePathDay(path, activeDay, currentDay) : "";
    const workbenchEntries = getWorkbenchEntries();
    const linkedEntry = workbenchEntries.find((item) => item.id === progress?.workbench_entry_id);
    const candidateEntry = workbenchEntries.find((item) => item.id === workbenchEntryId);
    const entryOptions = workbenchEntries.slice().reverse().map((item) =>
      '<option value="' + escapeHtml(item.id) + '">' + escapeHtml(item.situation.slice(0, 110)) + '</option>').join("");
    const linkContent = linkedEntry ?
      '<strong>' + escapeHtml(linkedEntry.situation.slice(0, 220)) + '</strong>' +
      '<p>Dagrefleksjonene vises også i denne situasjonen, uten å endre den opprinnelige beskrivelsen.</p>' +
      '<button class="psychology-room-back" type="button" data-psych-open-linked-note="' +
        escapeHtml(linkedEntry.id) + '">Åpne situasjonen</button>' :
      isCompleted ? '<p>Løpet ble fullført uten en bevart kobling til et Tankeverksted-notat.</p>' :
      candidateEntry ?
        '<strong>' + escapeHtml(candidateEntry.situation.slice(0, 220)) + '</strong>' +
        (isStarted ? '<button class="psychology-room-primary" type="button" data-psych-link-path="' +
          escapeHtml(candidateEntry.id) + '">Knytt løpet til denne situasjonen</button>' :
          '<p>Når du starter løpet, knyttes det til denne situasjonen. Du kan følge dagene fra begge steder.</p>') :
      isStarted && workbenchEntries.length ?
        '<p>Vil du følge løpet gjennom en tidligere refleksjon? Velg en situasjon selv.</p>' +
        '<label for="psychologyRoomPathWorkbenchPicker">Situasjon</label>' +
        '<select id="psychologyRoomPathWorkbenchPicker"><option value="">Velg en situasjon</option>' +
          entryOptions + '</select>' +
        '<button class="psychology-room-primary" type="button" data-psych-link-path="">Knytt valgt situasjon</button>' :
      '<p>Du kan bruke løpet selvstendig eller knytte det til en refleksjon fra Tankeverkstedet senere.</p>';
    const pathLinkHtml = '<section class="psychology-room-path-link"><h4>Din situasjon</h4>' +
      linkContent + '</section>';

    setContent(shell(`${backButton("paths")}<article class="psychology-room-detail"><div class="psychology-room-kicker">7-dagersløp</div><h3>${escapeHtml(path.title)}</h3><p>${escapeHtml(path.description || "")}</p>${renderTags([`${total} dager`, ...(path.focus || [])])}<section class="psychology-room-section"><h4>Status</h4><div class="psychology-room-score"><span>Progresjon</span><strong>${escapeHtml(completedDays.size)}/${escapeHtml(total)}</strong></div>${isCompleted ? `<p class="psychology-room-guidance">Løpet er fullført.</p>` : isStarted ? `<p class="psychology-room-guidance">Dagens steg: dag ${escapeHtml(currentDay)}.</p>` : `<p class="psychology-room-muted">Dette løpet er ikke startet ennå.</p>`}${reward.insight_points ? `<p class="psychology-room-muted">Fullføring: ${escapeHtml(reward.insight_points)} innsiktspoeng${reward.badge_hint ? ` · ${escapeHtml(reward.badge_hint)}` : ""}</p>` : ""}</section>${!isStarted ? `<button class="psychology-room-primary" type="button" data-start-path="${escapeHtml(path.id)}">Start løp</button>` : ""}${pathLinkHtml}${activeDayHtml}<section class="psychology-room-section"><details class="psychology-room-days-disclosure"><summary>Se hele 7-dagersplanen</summary>${days.length ? days.map((day) => {
      const dayNo = Number(day.day || 0);
      const done = completedDays.has(dayNo);
      const isToday = dayNo === Number(currentDay) && isStarted && !isCompleted;
      return `<article class="psychology-room-day${done ? " is-done" : ""}${isToday ? " is-active" : ""}"><div class="psychology-room-day-head"><strong>Dag ${escapeHtml(dayNo)}: ${escapeHtml(day.title || "")}</strong><span>${done ? "Fullført" : isToday ? "Dagens steg" : ""}</span></div><p>${escapeHtml(day.reflection_prompt || "")}</p><ul class="psychology-room-link-list"><li>Fenomen: ${escapeHtml(titleFor(dataCache?.phenomena || [], day.phenomenon_id) || "Ikke satt")}</li><li>Verktøy: ${escapeHtml(titleFor(dataCache?.tools || [], day.tool_id) || "Ikke satt")}</li><li>Øvelse: ${escapeHtml(titleFor(dataCache?.exercises || [], day.exercise_id) || "Ikke satt")}</li></ul></article>`;
    }).join("") : `<p class="psychology-room-muted">Ingen dager er satt opp for dette løpet.</p>`}</details></section>${dataCache?.pathsSafetyNote ? `<p class="psychology-room-safety-note">${escapeHtml(dataCache.pathsSafetyNote)}</p>` : ""}</article>`));

    bindBack();
    document.querySelector("[data-start-path]")?.addEventListener("click", () => startPath(path, candidateEntry?.id || null));
    document.querySelector("[data-psych-open-linked-note]")?.addEventListener("click", () => {
      if (linkedEntry) renderWorkbenchEntry(linkedEntry.id);
    });
    document.querySelector("[data-psych-link-path]")?.addEventListener("click", (event) => {
      const requestedId = /** @type {HTMLElement} */ (event.currentTarget)?.dataset.psychLinkPath ||
        /** @type {HTMLSelectElement|null} */ (document.getElementById("psychologyRoomPathWorkbenchPicker"))?.value || "";
      if (!requestedId) {
        window.showToast?.("Velg først en situasjon");
        return;
      }
      const result = linkPathToWorkbench(path.id, requestedId);
      if (!result.linked) {
        window.showToast?.("Kunne ikke knytte løpet til denne situasjonen");
        return;
      }
      window.showToast?.("Løpet er knyttet til situasjonen");
      renderPathDetail(path);
    });
    document.querySelector("[data-save-day-reflection]")?.addEventListener("click", () => {
      const dayNo = Number(/** @type {HTMLElement|null} */ (document.querySelector("[data-save-day-reflection]"))?.dataset.saveDayReflection || currentDay);
      const reflection = String(/** @type {HTMLTextAreaElement|null} */ (document.getElementById("psychologyRoomDayReflection"))?.value || "").trim();
      if (!saveDayReflection(path.id, dayNo, reflection)) {
        window.showToast?.("Refleksjonen kunne ikke lagres på denne enheten");
        return;
      }
      window.showToast?.("Dagens refleksjon er lagret");
      renderPathDetail(path);
    });
    document.querySelectorAll("[data-complete-path-day]").forEach((/** @type {HTMLElement} */ button) => {
      button.addEventListener("click", () => {
        const reflection = String(/** @type {HTMLTextAreaElement|null} */ (document.getElementById("psychologyRoomDayReflection"))?.value || "").trim();
        completePathDay(path, Number(button.dataset.completePathDay), reflection);
      });
    });
    document.querySelector("[data-path-phenomenon-id]")?.addEventListener("click", (event) => {
      const item = findById(dataCache?.phenomena || [], /** @type {HTMLElement} */ (event.currentTarget).dataset.pathPhenomenonId);
      if (item) renderPhenomenonDetail(item, { type: "path", pathId: path.id });
    });
    document.querySelector("[data-path-tool-id]")?.addEventListener("click", (event) => {
      const tool = findById(dataCache?.tools || [], /** @type {HTMLElement} */ (event.currentTarget).dataset.pathToolId);
      if (tool) renderToolDetail(tool, { type: "path", pathId: path.id });
    });
    document.querySelector("[data-path-exercise-id]")?.addEventListener("click", (event) => {
      const exercise = findById(dataCache?.exercises || [], /** @type {HTMLElement} */ (event.currentTarget).dataset.pathExerciseId);
      if (exercise) renderExercise(exercise, { type: "path", pathId: path.id, dayNumber: currentDay });
    });
  }

  function renderJournal() {
    setActiveSection("home");
    setContent(shell(`${backButton()}<form id="psychologyRoomJournalForm" class="psychology-room-form"><h3>Refleksjonsrom</h3><label class="psychology-room-textarea-label">Hva legger du merke til i deg selv akkurat nå?<textarea name="reflection" rows="6" required></textarea></label><button class="psychology-room-primary" type="submit">Lagre refleksjon</button></form>`));
    bindBack();
    document.getElementById("psychologyRoomJournalForm")?.addEventListener("submit", event => {
      event.preventDefault();
      const reflection = String(/** @type {any} */ (event.currentTarget).elements.reflection?.value || "").trim();
      completeSession("journal", "reflection_room", "Refleksjonsrom", 4, reflection);
    });
  }

  function renderJourneyNext(phenomenon, completedTitle) {
    setActiveSection("practice");
    const related = (dataCache?.theories || []).filter((theory) =>
      Array.isArray(theory.related_phenomena) && theory.related_phenomena.includes(phenomenon.id));
    setContent(shell(`${backButton("phenomenon:" + phenomenon.id)}
      <section class="psychology-room-journey-finish">
        <div class="psychology-room-eyebrow">TRINN 03 AVSLUTTET / VIDERE TIL KUNNSKAP</div>
        <h3>Du har gjennomført en øvelse</h3>
        <p>«${escapeHtml(completedTitle)}» er lagret i Psykologrommet. Det gir ingen vurdering av deg eller din psykiske helse.</p>
        <div class="psychology-room-journey-context"><span>Fenomenet du valgte</span><strong>${escapeHtml(phenomenon.title)}</strong></div>
        <h4>Trinn 04: Utforsk forskningen</h4>
        <div class="psychology-room-related-grid">
          ${related.map((theory) => '<button type="button" class="psychology-room-related-action" data-psych-next-theory="' +
            escapeHtml(theory.id) + '"><strong>' + escapeHtml(theory.title) + '</strong><span aria-hidden="true">↗</span></button>').join("") ||
            '<button type="button" class="psychology-room-related-action" data-psych-show-theories="1">Se alle teorier <span aria-hidden="true">↗</span></button>'}
        </div>
        <button type="button" class="psychology-room-back" data-psych-next-workbench="1">Undersøk en ny situasjon →</button>
      </section>
    `));
    bindBack();
    document.querySelectorAll("[data-psych-next-theory]").forEach((button) => {
      button.addEventListener("click", () => {
        const theory = findById(dataCache?.theories || [], button.dataset.psychNextTheory);
        if (theory) renderTheoryDetail(theory);
      });
    });
    document.querySelector("[data-psych-show-theories]")?.addEventListener("click", renderTheoryList);
    document.querySelector("[data-psych-next-workbench]")?.addEventListener("click", renderWorkbench);
  }

  function completeSession(type, sourceId, title, points, reflection = "", screeningResult = null, options = null) {
    const now = new Date().toISOString();
    const entry = {
      id: `psych_${type}_${Date.now()}`,
      type,
      source_id: sourceId,
      title,
      reflection,
      insight_points: points,
      created_at: now,
      ...(screeningResult || {})
    };

    appendList(STORAGE_KEYS.sessions, entry);
    if (reflection || screeningResult) appendList(STORAGE_KEYS.insights, entry);

    const profile = getProfile();
    profile.insight_points += points;
    profile.completed_sessions += 1;
    profile.last_session_at = now;
    if (screeningResult?.dimensions) {
      profile.screening = mergeScreening(profile.screening, screeningResult.dimensions);
    }
    saveProfile(profile);

    window.showToast?.(`Psykologrommet: ${type === "exercise" ? "øvelse fullført" : screeningResult ? "innsjekk lagret" : "refleksjon lagret"} · +${points} innsikt`);
    if (options?.returnPathId) {
      const path = findById(dataCache?.paths || [], options.returnPathId);
      if (path) {
        renderPathDetail(path);
        return;
      }
    }
    if (options?.returnPhenomenonId) {
      const phenomenon = findById(dataCache?.phenomena || [], options.returnPhenomenonId);
      if (phenomenon) {
        renderJourneyNext(phenomenon, title);
        return;
      }
    }
    if (!screeningResult) renderHome();
  }

  function getLatestPathReflection(pathId, completedDays = []) {
    const pathReflections = readPathReflections()[pathId];
    if (!pathReflections || typeof pathReflections !== "object") return "";
    const preferredDays = Array.isArray(completedDays) ? completedDays.map(Number).filter(Boolean).sort((a, b) => b - a) : [];
    const fallbackDays = Object.keys(pathReflections).map(Number).filter(Boolean).sort((a, b) => b - a);
    const days = preferredDays.length ? preferredDays : fallbackDays;
    const foundDay = days.find((day) => String(pathReflections[String(day)]?.reflection || "").trim());
    return foundDay ? String(pathReflections[String(foundDay)]?.reflection || "").trim() : "";
  }


  let privateBackupScriptPromise = null;
  function loadPrivateBackupScript() {
    if (window.HGPsychologyPrivateBackup) return Promise.resolve(window.HGPsychologyPrivateBackup);
    if (privateBackupScriptPromise) return privateBackupScriptPromise;
    privateBackupScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "js/psychologyPrivateBackup.js?v=20261120-psychology-crypto-v1";
      script.async = true;
      script.onload = () => window.HGPsychologyPrivateBackup ?
        resolve(window.HGPsychologyPrivateBackup) : reject(new Error("backup module unavailable"));
      script.onerror = () => reject(new Error("backup module load failed"));
      document.head.appendChild(script);
    }).catch((error) => {
      privateBackupScriptPromise = null;
      throw error;
    });
    return privateBackupScriptPromise;
  }

  function backupErrorMessage(code, restoring = false) {
    const messages = {
      invalid_password: "Velg et passord på minst 12 tegn.",
      crypto_unavailable: "Denne nettleseren støtter ikke sikker kryptering her.",
      invalid_file: "Filen er ikke en gyldig kryptert sikkerhetskopi.",
      invalid_backup: "Sikkerhetskopien inneholder ugyldige data.",
      invalid_stored_data: "Lokale notater kan ikke leses trygt. Ingen sikkerhetskopi ble laget.",
      too_large: "Sikkerhetskopien er for stor for denne løsningen.",
      archive_not_empty: "Denne nettleseren har allerede et arkiv. Gjenoppretting erstatter aldri eksisterende notater.",
      cannot_decrypt: "Passordet er feil eller sikkerhetskopien er skadet.",
      rollback_failed: "Gjenopprettingen feilet og oppryddingen kunne ikke bekreftes. Undersøk lokale data før nytt forsøk.",
      storage_failed: "Nettleseren avviste lagring. Ingen vellykket gjenoppretting er bekreftet."
    };
    return messages[code] || (restoring ?
      "Gjenoppretting mislyktes. Ingen vellykket lagring er bekreftet." :
      "Sikkerhetskopien ble ikke opprettet. Kontroller nettleseren og prøv igjen.");
  }

  function renderPrivateBackupSection() {
    return '<section class="psychology-room-section psychology-room-private-backup" ' +
      'aria-labelledby="psychologyPrivateBackupHeading">' +
      '<h3 id="psychologyPrivateBackupHeading">Min krypterte sikkerhetskopi</h3>' +
      '<p class="psychology-room-muted">Lagre Tankeverksted-notater og Mitt indre kart i én passordkryptert fil. ' +
      'Du velger selv når du laster den ned. Filen inneholder ikke screening, profil eller sjudagersløp.</p>' +
      '<form id="psychologyPrivateBackupExport" class="psychology-room-form">' +
      '<label>Velg passord (minst 12 tegn)<input type="password" name="password" minlength="12" ' +
      'maxlength="512" autocomplete="new-password" required></label>' +
      '<label>Gjenta passordet<input type="password" name="confirm_password" minlength="12" ' +
      'maxlength="512" autocomplete="new-password" required></label>' +
      '<button type="submit" class="psychology-room-primary">Lag kryptert sikkerhetskopi</button>' +
      '<p role="status" aria-live="polite" class="psychology-room-muted"></p>' +
      '<div class="psychology-room-backup-download"></div></form>' +
      '<details class="psychology-room-backup-restore"><summary>Gjenopprett fra kryptert fil</summary>' +
      '<p class="psychology-room-privacy">Av sikkerhetshensyn er gjenoppretting bare tilgjengelig ' +
      'når denne nettleseren ikke har noen lagrede Tankeverksted-notater eller kartdata. ' +
      'Ingen eksisterende notater overskrives.</p>' +
      '<form id="psychologyPrivateBackupRestore" class="psychology-room-form">' +
      '<label>Kryptert fil<input type="file" name="file" accept=".json,application/json" required></label>' +
      '<label>Passord<input type="password" name="password" minlength="12" ' +
      'maxlength="512" autocomplete="off" required></label>' +
      '<label class="psychology-room-backup-consent"><input type="checkbox" name="confirm" required> ' +
      'Jeg vil gjenopprette denne filen i et tomt lokalt arkiv.</label>' +
      '<button type="submit" class="psychology-room-primary">Gjenopprett lokalt</button>' +
      '<p role="status" aria-live="polite" class="psychology-room-muted"></p></form></details>' +
      '<p class="psychology-room-privacy">Kryptering skjer på denne enheten. ' +
      'Passordet sendes ikke til AHA eller History GO. AHA-kontoen lagrer eller ' +
      'synkroniserer ikke denne filen automatisk. Mister du passordet, kan ikke filen åpnes. ' +
      'Notatene som allerede ligger i nettleseren, er fortsatt ukrypterte.</p>' +
      '<div class="psychology-room-insight" id="psychologyAccountVaultPilot">' +
      '<h4>Kryptert kontohvelv i AHA – begrenset pilot</h4>' +
      '<p>Ordinær kontolagring er ikke åpnet. Bare godkjente pilotkontoer kan laste opp, og da kun syntetiske testfiler. Ikke bruk ekte private refleksjoner.</p>' +
      '<p>Åpne AHA separat. Ingen fil, tekst eller passord følger med lenken. Du velger selv filen i AHA.</p>' +
      '<a href="https://aha-echo-net.vercel.app/psykologi-vault.html" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Åpne kontohvelvets testpilot (ny fane)</a>' +
      '</div></section>';
  }

  function bindPrivateBackup() {
    document.getElementById("psychologyPrivateBackupExport")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const input = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="password"]'));
      const confirmInput = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="confirm_password"]'));
      const status = form.querySelector('[role="status"]');
      const downloadArea = form.querySelector(".psychology-room-backup-download");
      if (!input || !confirmInput || !status || !downloadArea) return;
      if (input.value !== confirmInput.value) {
        status.textContent = "Passordene er forskjellige. Sikkerhetskopien ble ikke opprettet.";
        return;
      }
      status.textContent = "Krypterer på denne enheten …";
      downloadArea.replaceChildren();
      try {
        const backup = await loadPrivateBackupScript();
        const result = await backup.exportEncrypted(localStorage, input.value);
        const blob = new Blob([result.text], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "psykologirommet-kryptert-" + new Date().toISOString().slice(0, 10) + ".json";
        link.className = "psychology-room-inner-open";
        link.textContent = "Last ned kryptert fil (" + result.count + " refleksjoner)";
        downloadArea.appendChild(link);
        link.addEventListener("click", () => window.setTimeout(() => URL.revokeObjectURL(url), 60000),
          { once: true });
        status.textContent = "Sikkerhetskopien er kryptert og klar. Trykk på nedlastingslenken og oppbevar filen trygt.";
      } catch (error) {
        status.textContent = backupErrorMessage(error?.code);
      } finally {
        input.value = "";
        confirmInput.value = "";
      }
    });
    document.getElementById("psychologyPrivateBackupRestore")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = /** @type {HTMLFormElement} */ (event.currentTarget);
      const file = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="file"]'))?.files?.[0];
      const passwordField = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="password"]'));
      const consent = /** @type {HTMLInputElement | null} */ (form.querySelector('input[name="confirm"]'));
      const status = form.querySelector('[role="status"]');
      if (!file || !passwordField || !consent?.checked || !status) return;
      status.textContent = "Kontrollerer kryptert fil …";
      try {
        const backup = await loadPrivateBackupScript();
        if (file.size > backup.maxFileBytes) throw Object.assign(new Error("too large"), { code: "too_large" });
        const restored = await backup.restoreEncrypted(localStorage, await file.text(), passwordField.value);
        window.showToast?.("Gjenopprettet " + restored.count + " refleksjoner lokalt.");
        renderProfile();
      } catch (error) {
        status.textContent = backupErrorMessage(error?.code, true);
      } finally {
        passwordField.value = "";
      }
    });
  }

  function renderProfile() {
    setActiveSection("profile");
    const profile = getProfile();
    const insights = readJson(STORAGE_KEYS.insights, []);
    const screenings = Array.isArray(insights) ? insights.filter((item) => item.type === "screening") : [];
    const pathProgress = readPathProgress();
    const pathEntries = Object.values(pathProgress).filter((item) => item && typeof item === "object");
    const workbenchEntries = getWorkbenchEntries();
    const mapCount = getInnerMapIds().length;
    const overviewHtml = '<section class="psychology-room-section psychology-room-personal-overview">' +
      '<div class="psychology-room-eyebrow">MITT PSYKOLOGIROM</div><h3>Min oversikt</h3>' +
      '<p class="psychology-room-muted">Samle trådene i egne refleksjoner, oppfølginger og løp. Ingen automatisk personanalyse.</p>' +
      '<div class="psychology-room-inner-stats"><div><strong>' + workbenchEntries.length +
      '</strong><span>situasjoner</span></div><div><strong>' + mapCount +
      '</strong><span>i kartet</span></div><div><strong>' +
      pathEntries.filter((item) => !item.completed_at).length +
      '</strong><span>aktive løp</span></div></div>' +
      '<div class="psychology-room-inner-actions">' +
      '<button type="button" class="psychology-room-primary" data-psych-overview-map="1">Åpne Mitt indre kart →</button>' +
      '<button type="button" class="psychology-room-back" data-psych-overview-new="1">Ny refleksjon</button>' +
      '</div></section>';
    const workbenchHtml = '<section class="psychology-room-section"><div class="psychology-room-section-heading"><h3>Tankeverkstedet mitt</h3></div>' +
      (workbenchEntries.length ? '<p class="psychology-room-muted">Åpne en tidligere situasjon for å se hele refleksjonen og legge til hva som skjedde etterpå.</p>' +
        workbenchEntries.slice().reverse().map((item) =>
          '<button type="button" class="psychology-room-workbench-entry" data-psych-open-workbench="' + escapeHtml(item.id) +
          '"><span class="psychology-room-note-meta">' + escapeHtml(String(item.created_at || "").slice(0, 10)) +
          ' · ' + (Array.isArray(item.follow_ups) ? item.follow_ups.length : 0) +
          ((Array.isArray(item.follow_ups) ? item.follow_ups.length : 0) === 1 ? ' oppfølging' : ' oppfølginger') +
          '</span><strong>' +
          escapeHtml(item.situation.slice(0, 180)) + '</strong><span class="psychology-room-workbench-entry-arrow">Åpne refleksjon →</span></button>').join("")
        : '<p class="psychology-room-muted">Ingen situasjoner lagret ennå.</p>') +
      '<p class="psychology-room-privacy">Disse notatene lagres bare på denne enheten. De brukes ikke til psykologisk vurdering eller Civication-progresjon.</p>' +
      (workbenchEntries.length ? '<button type="button" class="psychology-room-back" data-psych-clear-workbench="1">Slett lagrede tankeverksted-notater</button>' : '') +
      '</section>';

    const backupHtml = renderPrivateBackupSection();
    setContent(shell(`${backButton()}${overviewHtml}${workbenchHtml}${backupHtml}<section class="psychology-room-profile-card"><div><span>Innsiktspoeng</span><strong>${profile.insight_points}</strong></div><div><span>Økter</span><strong>${profile.completed_sessions}</strong></div><div><span>Lagrede situasjoner</span><strong>${getWorkbenchEntries().length}</strong></div></section><section class="psychology-room-section"><h3>Screeningprofil</h3>${Object.keys(profile.screening || {}).length ? Object.entries(profile.screening).map(([dimension, score]) => `<div class="psychology-room-score"><span>${escapeHtml(dimension)}</span><strong>${escapeHtml(score)}</strong></div>`).join("") : `<p class="psychology-room-muted">Ingen screeningdata lagret ennå.</p>`}</section><section class="psychology-room-section"><h3>7-dagersløp</h3>${pathEntries.length ? pathEntries.map((item) => { const path = findById(dataCache?.paths || [], item.path_id); const total = path?.days?.length || path?.duration_days || 7; const completed = Array.isArray(item.completed_days) ? item.completed_days.map(Number).filter(Boolean) : []; const done = completed.length; const currentDay = Number(item.current_day || 1); const today = (path?.days || []).find((day) => Number(day.day || 0) === currentDay); const latestReflection = getLatestPathReflection(item.path_id, completed); return `<article class="psychology-room-insight"><strong>${escapeHtml(path?.title || item.path_id)} — ${item.completed_at ? "Fullført" : `Pågår: ${done}/${total} dager`}</strong>${!item.completed_at ? `<p>Dagens steg: dag ${escapeHtml(currentDay)}${today?.title ? ` – ${escapeHtml(today.title)}` : ""}</p>` : `<p>Fullført: ${escapeHtml(done)}/${escapeHtml(total)} dager</p>`}<p>Fullførte dager: ${escapeHtml(done)}/${escapeHtml(total)}</p>${latestReflection ? `<p>Siste refleksjon: ${escapeHtml(latestReflection)}</p>` : ""}</article>`; }).join("") : `<p class="psychology-room-muted">Ingen løp startet ennå.</p>`}</section><section class="psychology-room-section"><h3>Siste refleksjoner / screeningresultater</h3>${Array.isArray(insights) && insights.length ? insights.slice(-7).reverse().map(item => `<article class="psychology-room-insight"><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.reflection || item.result_text || "")}</p></article>`).join("") : `<p class="psychology-room-muted">Ingen refleksjoner lagret ennå.</p>`}</section><section class="psychology-room-section"><h3>Siste screening</h3>${screenings.length ? screenings.slice(-3).reverse().map(item => `<article class="psychology-room-insight"><strong>${escapeHtml(item.result_title || item.title)}</strong><p>${escapeHtml(item.result_text || "")}</p></article>`).join("") : `<p class="psychology-room-muted">Ingen screeningresultater lagret ennå.</p>`}</section>`));
    bindBack();
    bindPrivateBackup();
    document.querySelector("[data-psych-overview-map]")?.addEventListener("click", renderInnerMap);
    document.querySelector("[data-psych-overview-new]")?.addEventListener("click", renderWorkbench);
    document.querySelectorAll("[data-psych-open-workbench]").forEach((button) => {
      button.addEventListener("click", () => renderWorkbenchEntry(button.dataset.psychOpenWorkbench));
    });
    document.querySelector("[data-psych-clear-workbench]")?.addEventListener("click", () => {
      if (typeof window.confirm !== "function" ||
          !window.confirm("Slette alle lagrede tankeverksted-notater på denne enheten?")) return;
      try {
        localStorage.removeItem(STORAGE_KEYS.workbench);
        localStorage.removeItem(STORAGE_KEYS.innerMap);
        window.showToast?.("Tankeverksted-notatene og kartvalgene er slettet fra denne enheten");
        renderProfile();
      } catch (err) {
        console.warn("[PsychologyRoom.clearWorkbench]", err);
      }
    });
  }

  /** @param {{ dayReturnTarget?: HTMLElement }} [options] */
  async function open(options = {}) {
    try {
      await loadData();
      renderHome();
      // Only a DOM focus target is passed from Civication. Nothing from its
      // appointment or the room's private journal needs a return payload.
      dayReturnTarget = options?.dayReturnTarget?.isConnected ? options.dayReturnTarget : null;
      const overlay = makeOverlay();
      const dayReturn = /** @type {HTMLButtonElement|null} */ (overlay.querySelector(".psychology-room-day-return"));
      if (dayReturn) dayReturn.hidden = !dayReturnTarget;
      if (dayReturnTarget) (/** @type {HTMLButtonElement|null} */ (overlay.querySelector(".psychology-room-close")))?.focus({ preventScroll: true });
      return true;
    } catch (err) {
      console.warn("[PsychologyRoom.open]", err);
      if (!options?.dayReturnTarget) window.showToast?.("Psykologrommet kunne ikke lastes");
      return false;
    }
  }

  window.PsychologyRoom = {
    open,
    close,
    getProfile,
    getPathProgress,
    getToolCompletions,
    getWorkbenchEntries,
    getInnerMapIds,
    getInnerMapModel,
    getInnerMapLinks,
    getInnerMapPositions,
    getInnerMapGroups,
    getInnerMapAssignments,
    getInnerMapTimeline,
    createInnerMapGroup,
    setInnerMapGroup,
    deleteInnerMapGroup,
    setInnerMapPosition,
    connectInnerMapEntries,
    disconnectInnerMapEntries,
    toggleInnerMap,
    saveWorkbench,
    saveWorkbenchFollowUp,
    linkPathToWorkbench,
    completeTool,
    storageKeys: STORAGE_KEYS
  };
})();
