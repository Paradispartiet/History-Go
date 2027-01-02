// History Go — Personal Collection v1
// Presentation/orchestration only. Existing stores remain canonical.
(function installPersonalCollectionV1(global) {
  "use strict";

  const AHA_URL = "https://paradispartiet.github.io/AHA-EchoNet/?source=historygo&intent=collection";
  const SECONDARY_PANELS = [
    ["spill", "Spill"],
    ["socialmeet", "Social Meet"],
    ["profilvalg", "Profilvalg og personvern"]
  ];

  const s = value => String(value == null ? "" : value).trim();
  const esc = value => s(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
  const list = value => Array.isArray(value) ? value : value == null ? [] : [value];
  const unique = values => [...new Set(values.map(s).filter(Boolean))];

  function readJson(key, fallback) {
    try {
      const raw = global.localStorage?.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    } catch {
      return fallback;
    }
  }

  function timestamp(value) {
    if (typeof value === "number") return Number.isFinite(value) ? value : 0;
    if (typeof value === "string") return Date.parse(value) || Number(value) || 0;
    if (!value || typeof value !== "object") return 0;
    return timestamp(value.collected_at || value.collectedAt || value.visited_at || value.visitedAt || value.earned_at || value.earnedAt || value.unlocked_at || value.unlockedAt || value.last_seen_at || value.updated_at || value.updatedAt || value.timestamp || value.ts);
  }

  function progressRows(key) {
    const raw = readJson(key, {});
    if (Array.isArray(raw)) {
      return raw.map((value, index) => typeof value === "object" && value
        ? { id: s(value.id || value.place_id || value.placeId || value.person_id || value.personId), value, at: timestamp(value), index }
        : { id: s(value), value, at: 0, index }).filter(row => row.id);
    }
    if (!raw || typeof raw !== "object") return [];
    return Object.entries(raw).filter(([, value]) => Boolean(value)).map(([id, value], index) => ({ id: s(id), value, at: timestamp(value), index }));
  }

  function latest(rows) {
    return rows.slice().sort((a, b) => b.at - a.at || b.index - a.index)[0] || null;
  }

  function countProgress(value) {
    if (Array.isArray(value)) return value.length;
    if (!value || typeof value !== "object") return 0;
    return Object.values(value).filter(Boolean).length;
  }

  function knowledgeEntries() {
    try {
      const rows = global.HGKnowledgeV2?.getEntries?.();
      if (Array.isArray(rows)) return rows;
    } catch {}
    const rows = readJson("hg_knowledge_entries_v2", []);
    return Array.isArray(rows) ? rows : [];
  }

  function collectionCounts() {
    const knowledge = knowledgeEntries();
    const notes = readJson("hg_user_notes_v1", []);
    const merits = readJson("merits_by_category", {});
    const meritCount = Object.values(merits || {}).reduce((sum, value) => {
      if (Array.isArray(value)) return sum + value.length;
      if (value && typeof value === "object") return sum + (Number(value.points || value.level || 0) > 0 ? 1 : 0);
      return sum + (Number(value) > 0 ? 1 : 0);
    }, 0);
    const domBadges = document.querySelectorAll("#merits .badge-mini, #merits [data-badge-id]").length;
    return {
      places: countProgress(readJson("visited_places", {})),
      knowledge: knowledge.length,
      people: countProgress(readJson("people_collected", {})),
      badges: Math.max(meritCount, domBadges),
      contributions: Array.isArray(notes) ? notes.length : 0
    };
  }

  function humanize(value) {
    return s(value).replace(/^em_[a-z]+_/i, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  }

  function dataRows(name) {
    const rows = global[name];
    return Array.isArray(rows) ? rows : [];
  }

  function byId(name, id) {
    const key = s(id);
    return dataRows(name).find(row => s(row?.id) === key) || null;
  }

  function labelFor(name, id) {
    const row = byId(name, id);
    return s(row?.name || row?.title) || humanize(id);
  }

  function imageFor(name, id) {
    const row = byId(name, id);
    // Recent cards cannot guarantee adjacent credit or uncropped framing.
    if (name === "PEOPLE" && (row?.imageMeta?.adjacentCredit === true || row?.imageMeta?.preserveFullImage === true)) return "";
    return s(row?.cardImage || row?.imageCard || row?.image || row?.frontImage || row?.icon);
  }

  function activatePanel(panelId) {
    const tab = document.querySelector(`.profile-tab[data-tab="${CSS.escape(s(panelId))}"]`);
    if (tab instanceof HTMLElement) tab.click();
  }

  // Link actions in the embedded profile must navigate the owning History Go
  // tab: a base target only affects native links, not scripted location writes.
  function navigateCollectionDestination(href) {
    try {
      if (global.parent && global.parent !== global &&
          document.documentElement.classList.contains("hg-profile-card-embedded") &&
          global.parent.location.origin === global.location.origin) {
        global.parent.location.assign(new URL(href, global.location.href).href);
        return;
      }
    } catch { /* Preserve the pre-existing standalone navigation fallback. */ }
    global.location.href = href;
  }

  function openCollectedObject(type, id) {
    const key = s(id);
    if (!key) return;
    if (type === "place") {
      navigateCollectionDestination(`index.html?collectionPlace=${encodeURIComponent(key)}`);
      return;
    }
    const panel = type === "badge" ? "merker" : "samling";
    const selector = type === "badge" ? `[data-badge-id="${CSS.escape(key)}"]` : `[data-person="${CSS.escape(key)}"]`;
    activatePanel(panel);
    global.setTimeout(() => {
      const target = document.querySelector(selector);
      if (target instanceof HTMLElement) target.click();
    }, 40);
  }

  function renderHomeHero() {
    const hero = document.querySelector("[data-personal-collection-hero]");
    if (!(hero instanceof HTMLElement)) return;
    const counts = collectionCounts();
    const visited = document.getElementById("statVisited");
    if (visited) visited.textContent = String(counts.places);
    hero.querySelector('[data-collection-count="knowledge"]')?.replaceChildren(String(counts.knowledge));
    hero.querySelector('[data-collection-count="people"]')?.replaceChildren(String(counts.people));
    hero.querySelector('[data-collection-count="badges"]')?.replaceChildren(String(counts.badges));
    if (hero.dataset.collectionBound === "1") return;
    hero.dataset.collectionBound = "1";
    hero.querySelector("[data-collection-map]")?.addEventListener("click", () => {
      const mapButton = document.getElementById("btnSeeMap");
      if (mapButton instanceof HTMLElement) mapButton.click();
      else navigateCollectionDestination("index.html");
    });
    hero.querySelector("[data-collection-aha-button]")?.addEventListener("click", () => void openAhaCollection());
  }

  function renderCollectionOverview() {
    const panel = document.querySelector('[data-panel="samling"]');
    if (!(panel instanceof HTMLElement)) return;
    const counts = collectionCounts();
    let root = panel.querySelector("[data-collection-overview]");
    if (!root) {
      root = document.createElement("section");
      root.setAttribute("data-collection-overview", "1");
      panel.prepend(root);
    }
    root.innerHTML = `
      <div class="collection-overview-grid" aria-label="Deler av samlingen">
        <a class="collection-overview-card" href="index.html"><span>Steder</span><strong>${counts.places}</strong><small>Besøkte og låste steder</small></a>
        <a class="collection-overview-card" href="knowledge.html"><span>Kunnskap</span><strong>${counts.knowledge}</strong><small>Canonical Knowledge V2</small></a>
        <button class="collection-overview-card" type="button" data-collection-target="people"><span>Personer</span><strong>${counts.people}</strong><small>Åpne personbiblioteket</small></button>
        <button class="collection-overview-card" type="button" data-collection-target="merker"><span>Merker</span><strong>${counts.badges}</strong><small>Åpne merkebiblioteket</small></button>
        <a class="collection-overview-card" href="notater.html"><span>Mine bidrag</span><strong>${counts.contributions}</strong><small>Egne notater og refleksjoner</small></a>
      </div>`;
    root.querySelector('[data-collection-target="people"]')?.addEventListener("click", () => document.getElementById("peopleLibrary")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    root.querySelector('[data-collection-target="merker"]')?.addEventListener("click", () => activatePanel("merker"));
  }

  function visitRows() {
    const rows = progressRows("visited_places");
    const stats = readJson("hg_groundhopper_stats_v1", {});
    const dates = stats?.last_visit_by_place || {};
    return rows.map(row => ({ ...row, at: Math.max(row.at, timestamp(dates[row.id])) }));
  }

  function knowledgeRow() {
    return latest(knowledgeEntries().map((entry, index) => ({
      id: s(entry?.id || entry?.knowledge_unit_id) || `knowledge-${index}`,
      value: entry,
      at: timestamp(entry?.last_seen_at || entry?.learned_at),
      index
    })));
  }

  function meritRows() {
    const merits = readJson("merits_by_category", {});
    return Object.entries(merits || {}).filter(([, value]) => value && (typeof value !== "object" || Number(value.points || value.level || 0) > 0)).map(([id, value], index) => ({ id, value, at: timestamp(value), index }));
  }

  function recentCard(type, row) {
    const labels = { place: "Sted", knowledge: "Kunnskap", person: "Person", badge: "Merke" };
    if (!row) return `<article class="collection-recent-card is-empty"><span>${labels[type]}</span><strong>Ikke samlet ennå</strong><small>Dette fylles fra den eksisterende samlingen.</small></article>`;
    let title = humanize(row.id);
    let meta = "Samlet i History Go";
    let image = "";
    let action = "";
    if (type === "place") {
      title = labelFor("PLACES", row.id);
      image = imageFor("PLACES", row.id);
      action = `<a href="index.html?collectionPlace=${encodeURIComponent(row.id)}">Åpne sted</a>`;
    } else if (type === "person") {
      title = labelFor("PEOPLE", row.id);
      image = imageFor("PEOPLE", row.id);
      action = `<button type="button" data-open-collected="person" data-collected-id="${esc(row.id)}">Åpne person</button>`;
    } else if (type === "badge") {
      title = labelFor("BADGES", row.id);
      image = imageFor("BADGES", row.id);
      action = `<button type="button" data-open-collected="badge" data-collected-id="${esc(row.id)}">Åpne merke</button>`;
    } else {
      const entry = row.value || {};
      const subject = s(entry.subject_id || entry.fagkart_category_id);
      title = s(entry.topic) || "Kunnskapsenhet";
      meta = s(entry.text) || "Canonical Knowledge V2";
      action = `<a href="knowledge.html${subject ? `?subject=${encodeURIComponent(subject)}&entry=${encodeURIComponent(row.id)}` : `?entry=${encodeURIComponent(row.id)}`}">Åpne kunnskap</a>`;
    }
    const date = row.at ? new Date(row.at).toLocaleDateString("nb-NO", { day: "numeric", month: "short", year: "numeric" }) : "";
    return `<article class="collection-recent-card" data-recent-type="${type}">${image ? `<img src="${esc(image)}" alt="">` : `<span class="collection-recent-symbol" aria-hidden="true">${type === "knowledge" ? "Aa" : type === "place" ? "⌖" : type === "person" ? "◎" : "◇"}</span>`}<div><span>${labels[type]}${date ? ` · ${esc(date)}` : ""}</span><strong>${esc(title)}</strong><small>${esc(meta)}</small>${action}</div></article>`;
  }

  function renderRecentlyCollected() {
    const overview = document.querySelector('[data-panel="oversikt"]');
    const grid = overview?.querySelector(".profile-dashboard-grid");
    if (!(overview instanceof HTMLElement) || !grid) return;
    let section = overview.querySelector("[data-recently-collected]");
    if (!section) {
      section = document.createElement("section");
      section.className = "collection-recent-section";
      section.setAttribute("data-recently-collected", "1");
      grid.insertAdjacentElement("beforebegin", section);
    }
    section.innerHTML = `<div class="section-head"><div><span class="collection-kicker">På tvers av samlingen</span><h2>Nylig samlet</h2></div><span class="section-meta">Siste canonical objekt i hver del</span></div><div class="collection-recent-grid">${recentCard("place", latest(visitRows()))}${recentCard("person", latest(progressRows("people_collected")))}${recentCard("knowledge", knowledgeRow())}${recentCard("badge", latest(meritRows()))}</div>`;
    section.querySelectorAll("[data-open-collected]").forEach(button => button.addEventListener("click", () => openCollectedObject(button.getAttribute("data-open-collected"), button.getAttribute("data-collected-id"))));
  }

  function explicitPlaceIds(entry) {
    const source = entry?.source || {};
    const atlasGeo = entry?.atlas_provenance?.geographic_scope || {};
    return unique([source.place_id, ...list(source.place_ids), ...list(source.related_place_ids), ...list(entry?.place_ids), ...list(entry?.related_place_ids), ...list(atlasGeo.place_ids), source.target_type === "place" ? source.target_id : ""]);
  }

  function explicitPersonIds(entry) {
    const source = entry?.source || {};
    return unique([source.person_id, ...list(source.person_ids), ...list(source.related_person_ids), ...list(entry?.person_ids), ...list(entry?.related_person_ids), source.target_type === "person" ? source.target_id : ""]);
  }

  function badgeForSubject(subjectId) {
    const subject = s(subjectId);
    if (!subject) return "";
    const merits = readJson("merits_by_category", {});
    if (Object.prototype.hasOwnProperty.call(merits || {}, subject)) return subject;
    const badge = dataRows("BADGES").find(row => [row?.id, row?.categoryId, row?.key].some(value => s(value) === subject));
    const id = s(badge?.id);
    return id && Object.prototype.hasOwnProperty.call(merits || {}, id) ? id : "";
  }

  function buildRelationshipPaths() {
    const requested = s(new URLSearchParams(global.location.search).get("collectionRelation"));
    return knowledgeEntries().map((entry, index) => {
      const id = s(entry?.id || entry?.knowledge_unit_id) || `knowledge-${index}`;
      if (requested && id !== requested) return null;
      const subjectId = s(entry?.subject_id || entry?.fagkart_category_id);
      const placeIds = explicitPlaceIds(entry);
      const personIds = explicitPersonIds(entry);
      return { id, title: s(entry?.topic) || "Kunnskapsenhet", subjectId, placeIds, personIds, badgeId: badgeForSubject(subjectId) };
    }).filter(row => row && (row.placeIds.length || row.personIds.length)).slice(0, requested ? 1 : 6);
  }

  function relationshipNode(label, href, kind) {
    return href ? `<a class="collection-relation-node" data-node-kind="${kind}" href="${href}">${esc(label)}</a>` : `<span class="collection-relation-node" data-node-kind="${kind}">${esc(label)}</span>`;
  }

  function renderRelationships() {
    const overview = document.querySelector('[data-panel="oversikt"]');
    const grid = overview?.querySelector(".profile-dashboard-grid");
    if (!(overview instanceof HTMLElement) || !grid) return;
    let card = overview.querySelector("[data-collection-relationships]");
    if (!card) {
      card = document.createElement("section");
      card.className = "collection-relationship-card";
      card.setAttribute("data-collection-relationships", "1");
      grid.insertAdjacentElement("beforebegin", card);
    }
    const rows = buildRelationshipPaths();
    card.innerHTML = `<div class="section-head"><div><span class="collection-kicker">Canonical relasjoner</span><h2>Sammenhenger i samlingen din</h2></div><a class="collection-action" href="knowledge.html">Utforsk kunnskapen</a></div><p>Hver sti bruker bare eksplisitte sted-, person-, fag- og merkekoblinger som allerede finnes i samlingen.</p>${rows.length ? `<div class="collection-relation-paths">${rows.map(row => {
      const subjectHref = row.subjectId ? `knowledge.html?subject=${encodeURIComponent(row.subjectId)}&entry=${encodeURIComponent(row.id)}` : `knowledge.html?entry=${encodeURIComponent(row.id)}`;
      const anchors = [
        ...row.placeIds.slice(0, 2).map(id => relationshipNode(labelFor("PLACES", id), `index.html?collectionPlace=${encodeURIComponent(id)}`, "place")),
        ...row.personIds.slice(0, 2).map(id => relationshipNode(labelFor("PEOPLE", id), `profile.html?collectionPerson=${encodeURIComponent(id)}`, "person"))
      ];
      return anchors.map(anchor => {
        const nodes = [
          anchor,
          relationshipNode(row.title, subjectHref, "knowledge"),
          row.subjectId ? relationshipNode(humanize(row.subjectId), `knowledge.html?subject=${encodeURIComponent(row.subjectId)}`, "subject") : "",
          row.badgeId ? relationshipNode(labelFor("BADGES", row.badgeId), `profile.html?collectionBadge=${encodeURIComponent(row.badgeId)}`, "badge") : ""
        ].filter(Boolean);
        return `<article class="collection-relation-path" data-relation-entry="${esc(row.id)}">${nodes.join('<span class="collection-relation-arrow" aria-hidden="true">→</span>')}</article>`;
      }).join("");
    }).join("")}</div>` : `<p class="muted">Når kunnskapen har eksplisitte sted- eller personkoblinger, vises klikkbare relasjonsstier her.</p>`}`;
  }

  function renderGeography() {
    const root = document.getElementById("collectionGeography");
    if (!root) return;
    const ids = new Set(progressRows("visited_places").map(row => row.id));
    const groups = new Map();
    dataRows("PLACES").filter(place => ids.has(s(place?.id))).forEach(place => {
      const label = s(place?.address?.city || place?.city || place?.municipality || place?.region || place?.address?.country || place?.country) || "Uten områdemetadata";
      groups.set(label, (groups.get(label) || 0) + 1);
    });
    const rows = [...groups.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "nb"));
    root.innerHTML = rows.length ? `<span class="collection-geography-label">Geografisk fordelt</span>${rows.slice(0, 8).map(([label, count]) => `<span class="collection-geography-chip"><strong>${count}</strong> ${esc(label)}</span>`).join("")}` : "";
  }

  function installLibraryControls() {
    const bind = (inputSelector, cardSelector, metaSelector, countLabel) => {
      const input = document.querySelector(inputSelector);
      if (!(input instanceof HTMLInputElement) || input.dataset.collectionBound === "1") return;
      input.dataset.collectionBound = "1";
      const apply = () => {
        const query = s(input.value).toLocaleLowerCase("nb");
        const cards = [...document.querySelectorAll(cardSelector)];
        let visible = 0;
        cards.forEach(card => {
          const haystack = `${s(card.textContent)} ${s(card.querySelector("img")?.getAttribute("alt"))}`.toLocaleLowerCase("nb");
          const show = !query || haystack.includes(query);
          card.toggleAttribute("hidden", !show);
          if (show) visible += 1;
        });
        const meta = document.querySelector(metaSelector);
        if (meta) meta.textContent = `${visible} ${countLabel}${query ? " i søket" : " samlet"}`;
      };
      input.addEventListener("input", apply);
    };
    bind("[data-people-library-search]", "#peopleGrid .avatar-card", "[data-people-library-meta]", "personer");
    bind("[data-badge-library-search]", "#merits .badge-mini", "[data-badge-library-meta]", "merker");
  }

  function refreshLibraryMeta() {
    const people = document.querySelectorAll("#peopleGrid .avatar-card:not([hidden])").length;
    const badges = document.querySelectorAll("#merits .badge-mini:not([hidden])").length;
    const peopleMeta = document.querySelector("[data-people-library-meta]");
    const badgeMeta = document.querySelector("[data-badge-library-meta]");
    if (peopleMeta) peopleMeta.textContent = `${people} personer samlet · åpne et kort for objektvisning`;
    if (badgeMeta) badgeMeta.textContent = `${badges} merker samlet · åpne et kort for detaljer`;
  }

  async function openAhaCollection() {
    const auth = global.HistoryGoAHAAuth;
    let state = null;
    try { state = await auth?.refresh?.(); } catch {}
    if (!state?.signed_in) {
      if (typeof global.HGUserProfile?.openLoginPopup === "function") { global.HGUserProfile.openLoginPopup(); return; }
      if (typeof auth?.openAhaLogin === "function") { auth.openAhaLogin(); return; }
    }
    try { global.exportHistoryGoData?.(); } catch {}
    navigateCollectionDestination(AHA_URL);
  }

  function renderAhaCard() {
    const overview = document.querySelector('[data-panel="oversikt"]');
    const grid = overview?.querySelector(".profile-dashboard-grid");
    if (!(overview instanceof HTMLElement) || !grid) return;
    let card = overview.querySelector("[data-collection-aha]");
    if (!card) {
      card = document.createElement("section");
      card.className = "collection-aha-card";
      card.setAttribute("data-collection-aha", "1");
      grid.insertAdjacentElement("beforebegin", card);
    }
    card.innerHTML = `<div><h2>Se samlingen din på en ny måte</h2><p>AHA kan analysere mønstre mellom stedene, kunnskapen, menneskene og fagene du har samlet. Eksisterende private History Go → AHA-grense brukes; ingen egen samlings-eksport opprettes.</p></div><button class="collection-action primary" type="button" data-collection-aha-section-button>Utforsk samlingen min med AHA</button>`;
    card.querySelector("[data-collection-aha-section-button]")?.addEventListener("click", () => void openAhaCollection());
  }

  function renderCanonicalNextUpStatus() {
    const card = document.getElementById("nextUpProfileCard");
    if (!(card instanceof HTMLElement)) return;
    const path = readJson("hg_active_path_v1", {});
    const tri = readJson("hg_nextup_tri", {});
    const because = s(global.localStorage?.getItem("hg_nextup_because"));
    const summary = path?.summary || {};
    const hasState = Boolean(summary?.step_count || because || tri?.current_place_id || (tri?.suggestions || []).length);
    if (!hasState) { card.style.display = "none"; return; }
    const pathEl = document.getElementById("nextUpProfilePath");
    const titleEl = card.querySelector(".nextup-profile-title");
    if (titleEl) titleEl.textContent = s(summary?.title) || "Next Up er klar på kartet";
    if (pathEl) pathEl.innerHTML = `${Number(summary?.step_count || 0) ? `${Number(summary.step_count)} steg i pågående rute` : "Neste forslag velges i footer-popupen på hovedkartet."}<div class="profile-nextup-canonical-note"><span>➜ i footeren er den autoritative Next Up-flaten.</span><a class="collection-action" href="index.html?nextup=1">Åpne Next Up</a></div>`;
    card.style.display = "block";
  }

  function installMoreMenu() {
    const tabs = document.querySelector(".profile-tabs");
    if (!(tabs instanceof HTMLElement) || tabs.querySelector("[data-profile-more-wrap]")) return;
    const wrap = document.createElement("div");
    wrap.className = "profile-more-wrap";
    wrap.setAttribute("data-profile-more-wrap", "1");
    wrap.innerHTML = `<button class="profile-more-trigger" type="button" aria-expanded="false">Mer</button><div class="profile-more-menu">${SECONDARY_PANELS.map(([id, label]) => `<button type="button" data-secondary-panel="${esc(id)}">${esc(label)}</button>`).join("")}</div>`;
    tabs.appendChild(wrap);
    const trigger = wrap.querySelector(".profile-more-trigger");
    trigger?.addEventListener("click", event => {
      event.stopPropagation();
      const open = !wrap.classList.contains("is-open");
      wrap.classList.toggle("is-open", open);
      trigger.setAttribute("aria-expanded", open ? "true" : "false");
    });
    wrap.querySelectorAll("[data-secondary-panel]").forEach(button => button.addEventListener("click", () => {
      activatePanel(button.getAttribute("data-secondary-panel"));
      wrap.classList.remove("is-open");
      trigger?.classList.add("is-active");
      trigger?.setAttribute("aria-expanded", "false");
    }));
    tabs.querySelectorAll('.profile-tab:not([data-tab="spill"]):not([data-tab="socialmeet"]):not([data-tab="profilvalg"])').forEach(tab => tab.addEventListener("click", () => trigger?.classList.remove("is-active")));
    document.addEventListener("click", event => {
      if (!(event.target instanceof Node) || !wrap.contains(event.target)) {
        wrap.classList.remove("is-open");
        trigger?.setAttribute("aria-expanded", "false");
      }
    });
  }

  function handleCollectionIntent() {
    if (document.body?.dataset.collectionIntentHandled === "1") return;
    const params = new URLSearchParams(global.location.search);
    const personId = s(params.get("collectionPerson"));
    const badgeId = s(params.get("collectionBadge"));
    const relationId = s(params.get("collectionRelation"));
    if (!personId && !badgeId && !relationId) return;
    document.body.dataset.collectionIntentHandled = "1";
    global.setTimeout(() => {
      if (personId) openCollectedObject("person", personId);
      else if (badgeId) openCollectedObject("badge", badgeId);
      else document.querySelector("[data-collection-relationships]")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 1250);
  }


  // Thematic collections use canonical place IDs and existing progress only.
  const COLLECTORS = [
  {
    "id": "stavkirker",
    "label": "Stavkirkesamler",
    "icon": "⛪",
    "description": "Alle 28 bevarte stavkirker i Norge, etter Riksantikvarens oversikt.",
    "ids": [
      "nore_stavkirke",
      "uvdal_stavkirke",
      "rollag_stavkirke",
      "flesberg_stavkirke",
      "torpo_stavkirke",
      "ringebu_stavkirke",
      "lom_stavkirke",
      "hegge_stavkirke",
      "reinli_stavkirke",
      "lomen_stavkirke",
      "oye_stavkirke",
      "hedalen_stavkirke",
      "garmo_stavkirke_maihaugen",
      "hoyjord_stavkirke",
      "heddal_stavkirke",
      "eidsborg_stavkirke",
      "gol_stavkirke_bygdoy"
    ],
    "target": 28,
    "source": "https://riksantikvaren.no/arbeidsomrader/stavkirker",
    "pendingEntries": [
      {
        "id": "borgund_stavkirke",
        "name": "Borgund stavkirke",
        "municipality": "Lærdal",
        "county": "Vestland",
        "source": "https://snl.no/Borgund_stavkirke"
      },
      {
        "id": "grip_stavkirke",
        "name": "Grip stavkirke",
        "municipality": "Kristiansund",
        "county": "Møre og Romsdal",
        "source": "https://snl.no/Grip_stavkirke"
      },
      {
        "id": "haltdalen_stavkirke",
        "name": "Haltdalen stavkirke",
        "municipality": "Trondheim",
        "county": "Trøndelag",
        "source": "https://snl.no/Haltdalen_stavkirke"
      },
      {
        "id": "hopperstad_stavkirke",
        "name": "Hopperstad stavkirke",
        "municipality": "Vik",
        "county": "Vestland",
        "source": "https://snl.no/Hopperstad_stavkirke"
      },
      {
        "id": "hore_stavkirke",
        "name": "Høre stavkirke",
        "municipality": "Vang",
        "county": "Innlandet",
        "source": "https://snl.no/H%C3%B8re_stavkirke"
      },
      {
        "id": "kaupanger_stavkirke",
        "name": "Kaupanger stavkirke",
        "municipality": "Sogndal",
        "county": "Vestland",
        "source": "https://snl.no/Kaupanger_stavkirke"
      },
      {
        "id": "kvernes_stavkirke",
        "name": "Kvernes stavkirke",
        "municipality": "Averøy",
        "county": "Møre og Romsdal",
        "source": "https://snl.no/Kvernes_stavkirke"
      },
      {
        "id": "rodven_stavkirke",
        "name": "Rødven stavkirke",
        "municipality": "Rauma",
        "county": "Møre og Romsdal",
        "source": "https://snl.no/R%C3%B8dven_stavkirke"
      },
      {
        "id": "roldal_stavkirke",
        "name": "Røldal stavkirke",
        "municipality": "Ullensvang",
        "county": "Vestland",
        "source": "https://snl.no/R%C3%B8ldal_stavkirke"
      },
      {
        "id": "undredal_stavkirke",
        "name": "Undredal stavkirke",
        "municipality": "Aurland",
        "county": "Vestland",
        "source": "https://snl.no/Undredal_stavkirke"
      },
      {
        "id": "urnes_stavkirke",
        "name": "Urnes stavkirke",
        "municipality": "Luster",
        "county": "Vestland",
        "source": "https://snl.no/Urnes_stavkirke"
      }
    ],
    "group": "historie"
  },
  {
    "id": "groundhopper",
    "label": "Groundhopper",
    "icon": "⚽",
    "description": "Idrettsarenaer i Groundhopper-registeret.",
    "groundhopper": true,
    "group": "idrett"
  },
  {
    "id": "festninger",
    "label": "Festningssamler",
    "icon": "🏰",
    "description": "Festninger og historiske forsvarsanlegg i denne samlingen.",
    "ids": [
      "akershus_festning",
      "oscarsborg_festning",
      "fredriksten_festning",
      "fredrikstad_festning_gamlebyen",
      "basmo_festning",
      "kongsvinger_festning",
      "christiansholm_festning_kristiansand",
      "bohus_festning_bagaholmen"
    ],
    "group": "historie"
  },
  {
    "id": "museer",
    "label": "Museumssamler",
    "icon": "🏛️",
    "description": "Museer i den første kuraterte samlingen.",
    "ids": [
      "gamle_hvam_museum",
      "nannestad_bygdemuseum",
      "borgarsyssel_museum_olavsbyen",
      "moss_mollebyen_industri",
      "folkenborg_museum",
      "nes_lensemuseum",
      "hallingdal_museum_nesbyen",
      "drammen_museum_marienlyst",
      "dagali_museum",
      "aal_bygdamuseum",
      "gol_bygdemuseum",
      "norsk_skogmuseum_elverum",
      "lesja_bygdemuseum",
      "tolga_os_museum",
      "hadeland_folkemuseum",
      "norsk_vegmuseum_oyer",
      "finnetunet_skogfinsk_museum",
      "valdres_folkemuseum_fagernes",
      "tynset_bygdemuseum",
      "eidskog_museum_almenninga",
      "rendalen_bygdemuseum",
      "skjaak_bygdamuseum",
      "stenberg_toten_museum",
      "solor_museum_flisa",
      "blokkodden_villmarksmuseum",
      "husantunet_alvdal_bygdemuseum",
      "koppangtunet_stor_elvdal",
      "land_museum_dokka",
      "kistefos_tresliperi_jevnaker",
      "jutulheimen_vagaa_bygdamuseum",
      "larvik_museum_verksgarden",
      "preus_museum_horten",
      "vest_telemark_museum_eidsborg",
      "tinn_museum_austbygde",
      "kuben_aust_agder_museum",
      "mollenborg_kanonmuseum_kristiansand",
      "lista_museum_vanse",
      "bygland_museum",
      "mandal_museum_andorsengarden",
      "flekkefjord_museum",
      "lillesand_by_og_sjofartsmuseum",
      "risor_museum",
      "arendal_sjofartsmuseum",
      "lindesnes_bygdemuseum",
      "egge_gard_steinkjer",
      "nasjonalmuseet",
      "munch_museet",
      "astrup_fearnley",
      "naturhistorisk_museum",
      "teknisk_museum",
      "nordisk_bibelmuseum",
      "norges_hjemmefrontmuseum",
      "flop_museum",
      "norsk_folkemuseum",
      "norsk_maritimt_museum",
      "historisk_museum",
      "vigelandmuseet",
      "jodisk_museum_oslo",
      "ibsen_museum_teater",
      "ekebergparken_museum"
    ],
    "group": "kultur"
  },
  {
    "id": "fyr",
    "label": "Fyrsamler",
    "icon": "💡",
    "description": "Fyr og fyrstasjoner langs kysten.",
    "ids": [
      "homlungen_fyr",
      "faerder_fyr",
      "lindesnes_fyr",
      "lista_fyr",
      "ryvingen_fyr_mandal",
      "oksoy_fyr_kristiansand",
      "gronningen_fyr_kristiansand",
      "torungen_fyr_arendal",
      "homborsund_fyr_grimstad"
    ],
    "group": "by_natur"
  },
  {
    "id": "domkirker",
    "label": "Domkirkesamler",
    "icon": "⛪",
    "description": "Domkirker i den første kuraterte samlingen.",
    "ids": [
      "oslo_domkirke",
      "tonsberg_domkirke",
      "kristiansand_domkirke_byhistorie"
    ],
    "group": "historie"
  },
  {
    "id": "jernbane",
    "label": "Jernbanesamler",
    "icon": "🚂",
    "description": "Jernbanestasjoner, museumsbaner og jernbaneminner i pilotregisteret.",
    "ids": [
      "nationaltheatret_stasjon",
      "kornsjo_grensestasjon",
      "kroderbanen_kroderen_stasjon",
      "vikersund_stasjon_randsfjordbanen",
      "hamar_stasjon_jernbanebyen",
      "eina_stasjon_totenbanen",
      "fagernes_stasjon_valdresbanen",
      "lillehammer_stasjon",
      "dombas_stasjon_jernbaneknutepunkt",
      "kongsvinger_stasjon_grensebanen",
      "elverum_stasjon_jernbanemiljo",
      "tynset_stasjon_rorosbanen",
      "stange_stasjon_dovrebanen",
      "gran_stasjon_gjovikbanen",
      "lena_stasjon_totenbanen",
      "reinsvoll_stasjon_totenbanen",
      "dokka_stasjon_valdresbanen",
      "skarnes_stasjon_kongsvingerbanen",
      "skreia_stasjon_totenbanen",
      "flisa_stasjon_solorbanen",
      "os_stasjon_rorosbanen",
      "horten_stasjon_vestfoldbanen",
      "tonsberg_stasjon_vestfoldbanen",
      "sandefjord_stasjon_vestfoldbanen",
      "larvik_stasjon_vestfoldbanen",
      "rjukanbanen_rjukan_stasjon",
      "tinnoset_stasjon_tinnosbanen",
      "mael_stasjon_rjukanbanen",
      "kragero_stasjon_kragerobanen",
      "treungen_stasjon_treungenbanen",
      "bo_stasjon_sorlandsbanen",
      "nelaug_stasjon_amli",
      "kristiansand_stasjon",
      "arendal_stasjon",
      "grimstad_stasjon_grimstadbanen",
      "audnedal_stasjon_lyngdal",
      "oslo_s",
      "otta_stasjon_gudbrandsdalen",
      "notodden_stasjon_industriarv",
      "norsk_jernbanemuseum_hamar"
    ],
    "group": "by_natur"
  },
  {
    "id": "slott",
    "label": "Slottssamler",
    "icon": "🏰",
    "description": "Historiske slott i pilotregisteret.",
    "ids": [
      "slottet",
      "kalmar_slott",
      "akershus_slott"
    ],
    "group": "historie"
  },
  {
    "id": "skulpturer",
    "label": "Skulptursamler",
    "icon": "🗿",
    "description": "Offentlige skulpturer og skulpturparker i pilotregisteret.",
    "ids": [
      "tigeren",
      "ekebergparken",
      "alf_proysen_statue_nittedal",
      "camilla_collett_statue",
      "henrik_wergeland_statue",
      "sigrid_undset_statue",
      "skulptursonen_ovre_slottsgate",
      "klosterenga_skulpturpark"
    ],
    "group": "kultur"
  },
  {
    "id": "parker",
    "label": "Park- og hagesamler",
    "icon": "🌳",
    "description": "Parker, hager og kulturparker i det kuraterte stedsregisteret.",
    "ids": [
      "st_hanshaugen_park",
      "slottsparken",
      "botsparken",
      "stensparken",
      "vigelandsparken",
      "middelalder_oslo",
      "brekkeparken_skien",
      "furulunden_mandal_kulturpark",
      "baneheia_kristiansand_bypark",
      "ekebergparken",
      "furuset_haugerud_skogbelte",
      "kuba_parken",
      "vaterlandsparken",
      "alnaparken",
      "botanisk_hage",
      "minneparken_gamlebyen",
      "torshovparken",
      "frognerparken",
      "sofienbergparken",
      "kampen_park",
      "nygardsparken_bergen",
      "grorudparken",
      "klosterenga_skulpturpark",
      "peer_gynt_parken"
    ],
    "group": "by_natur"
  },
  {
    "id": "broer",
    "label": "Brosamler",
    "icon": "🌉",
    "description": "Broer med byhistorisk, arkitektonisk eller historisk betydning.",
    "ids": [
      "menstad_bru_menstadslaget",
      "beierbrua",
      "hausmannsbrua",
      "ankerbrua",
      "nybrua_vaterlandsparken",
      "akrobaten_gangbro",
      "aamot_bru"
    ],
    "group": "by_natur"
  },
  {
    "id": "biblioteker",
    "label": "Biblioteksamler",
    "icon": "📚",
    "description": "Bibliotekbygninger, inkludert historiske biblioteksteder.",
    "ids": [
      "deichman_bjorvika",
      "nasjonalbiblioteket",
      "gamle_deichman",
      "deichman_grunerlokka"
    ],
    "group": "kultur"
  },
  {
    "id": "teatre",
    "label": "Teater- og scenesamler",
    "icon": "🎭",
    "description": "Teatre, opera og kuraterte scenekunststeder.",
    "ids": [
      "fredrikshalds_teater",
      "nationaltheatret",
      "det_norske_teatret",
      "chat_noir",
      "edderkoppen_scene",
      "latter",
      "folketeateret",
      "operahuset",
      "black_box_teater",
      "dansens_hus_oslo",
      "riksscenen",
      "oslo_nye_teater_hovedscenen",
      "det_andre_teatret",
      "nordic_black_theatre_cafeteatret",
      "centralteatret",
      "kloden_teater_pilotscenen",
      "grusomhetens_teater",
      "rommen_scene",
      "kilden_teater_konserthus_kristiansand",
      "lisbon_teatro_nacional_d_maria_ii",
      "lisbon_teatro_sao_luiz",
      "lisbon_teatro_tivoli_bbva",
      "den_nationale_scene",
      "rogaland_teater",
      "trondelag_teater",
      "halogaland_teater",
      "teater_ibsen",
      "nordland_teater",
      "teatret_vart_plassen",
      "teater_vestland_nynorskhuset",
      "det_vestnorske_teateret",
      "beaivvas_coarvematta",
      "brageteatret_union_scene",
      "haugesund_teater_haut_scene",
      "ostfold_teater",
      "turneteatret_i_trondelag",
      "teater_innlandet_hamar_kulturhus",
      "teateret_kristiansand",
      "rosendal_teater",
      "cornerteateret",
      "drammens_teater",
      "teater_manu",
      "sandvika_teater",
      "papirhuset_teater",
      "grenland_friteater",
      "samovarteateret_sor_varanger_kultursal",
      "radstua_teaterhus",
      "hamar_teater"
    ],
    "group": "kultur"
  },
  {
    "id": "middelalderkirker",
    "label": "Middelalderkirkesamler",
    "icon": "⛪",
    "group": "historie",
    "description": "Kuraterte stående kirker med middelaldersk bygningshistorie, uten stavkirkene i egen samling.",
    "ids": [
      "gamle_aker_kirke",
      "tanum_kirke",
      "haslum_kirke",
      "skedsmo_kirke",
      "enebakk_kirke",
      "ski_middelalderkirke",
      "krakstad_kirke_og_gravhaug",
      "lunner_kirke",
      "nesodden_kirke",
      "frogner_gamle_kirke",
      "sorum_kirke",
      "eidsberg_kirke",
      "rygge_kirke",
      "hvaler_kirke",
      "skjeberg_kirke",
      "rodenes_kirke",
      "idd_kirke",
      "hobol_kirke",
      "rakkestad_kirke",
      "trogstad_kirke",
      "skiptvet_kirke",
      "boensnes_kirke",
      "fiskum_gamle_kirke",
      "granavollen_sosterkirkene",
      "stange_kirke",
      "balke_kirke_toten",
      "ringsaker_kirke",
      "tingelstad_gamle_kirke",
      "follebu_kirke",
      "hoff_kirke_toten",
      "slidredomen_vestre_slidre",
      "sem_kirke_tonsberg",
      "bo_gamle_kyrkje",
      "seljord_kirke",
      "nidarosdomen",
      "giske_kyrkje",
      "talgje_kyrkje",
      "stodle_kyrkje",
      "lisbon_se_de_lisboa"
    ]
  },
  {
    "id": "klostre",
    "label": "Klostersamler",
    "icon": "🏛️",
    "group": "historie",
    "description": "Historiske klostre, klosterruiner og dokumenterte klostersteder.",
    "ids": [
      "hovedoya_kloster",
      "nonneseter_kloster",
      "st_hallvard_kirke_kloster",
      "varne_kloster",
      "reinskloster",
      "munkeliv_kloster",
      "elgeseter_kloster",
      "lisbon_convento_do_carmo",
      "lisbon_sao_vicente_de_fora"
    ]
  },
  {
    "id": "herregarder",
    "label": "Herregårdssamler",
    "icon": "🏡",
    "group": "historie",
    "description": "Kuraterte herregårder, hovedgårder og gods.",
    "ids": [
      "heggedal_hovedgard",
      "losby_gods",
      "hafslund_hovedgard",
      "rod_herregard",
      "tomb_herregard",
      "elingaard_herregard",
      "fossesholm_herregard",
      "herregarden_larvik",
      "jarlsberg_hovedgard",
      "ulefoss_hovedgaard",
      "vigeland_hovedgard_lindesnes",
      "nordre_skoyen_hovedgard",
      "frogner_hovedgard",
      "toyen_hovedgard"
    ]
  },
  {
    "id": "industri",
    "label": "Industriminnesamler",
    "icon": "🏭",
    "group": "by_natur",
    "description": "Historiske industristeder, verk, fabrikker, gruver og kraftanlegg.",
    "ids": [
      "feiring_jernverk",
      "moss_jernverk_konventionsgarden",
      "askim_gummivarefabrikk",
      "moss_mollebyen_industri",
      "hassel_jernverk",
      "nore_i_kraftverk",
      "union_papirfabrikk_drammen",
      "klevfos_cellulose",
      "folldal_gruver",
      "raufoss_industripark_ammunisjon",
      "kistefos_tresliperi_jevnaker",
      "kapp_melkefabrikk",
      "braskereidfoss_kraftverk",
      "einunna_kraftverk_folldal",
      "eidsfoss_jernverk",
      "fredriksvern_verft_stavern",
      "melsomvik_verft",
      "svelgfoss_kraftverk_notodden",
      "heroya_industripark_porsgrunn",
      "saheim_kraftverk_rjukan",
      "nes_jernverk_tvedestrand",
      "knaben_gruver_kvinesdal",
      "hunsfos_fabrikker_vennesla",
      "flot_gruve_evje",
      "boylefoss_kraftverk_froland",
      "tonstad_kraftverk_sirdal",
      "laudal_kraftverk_lindesnes",
      "brokke_kraftverk_valle",
      "holen_kraftverk_bykle",
      "ovre_foss",
      "lilleborg_fabrikker",
      "seilduksfabrikken_nydalen",
      "skanevik_hermetikkfabrikk",
      "litledalen_kraftverk",
      "hardeland_kraftverk",
      "tandbergs_radiofabrikk_kjelsas",
      "freia_fabrikken"
    ]
  },
  {
    "id": "slagsteder",
    "label": "Slagstedsamler",
    "icon": "⚔️",
    "group": "historie",
    "description": "Historiske slagsteder og landskap knyttet til dokumenterte slag eller slagtradisjoner.",
    "ids": [
      "matrand_slagsted_1814",
      "kalvskinnet_slagsted",
      "fimreite_slagsted",
      "sekken_slagsted",
      "re_slagsted_ramnes",
      "stamford_bridge_battlefield",
      "hafrsfjord",
      "stiklestad"
    ]
  },
  {
    "id": "lesekiosker",
    "label": "Lesekiosksamler",
    "icon": "📕",
    "group": "kultur",
    "description": "Lesekiosker i det eksisterende History Go-registeret.",
    "ids": [
      "lesekiosk_11_kjelsasveien_141",
      "lesekiosk_22_vigelandsparken",
      "lesekiosk_79_inkognitogata",
      "lesekiosk_42_munkedamsveien",
      "lesekiosk_10_refstadsvingen",
      "lesekiosk_76_hjemmets_kolonihager",
      "lesekiosk_13_jacob_aalls_gate_58",
      "lesekiosk_74_huk_aveny_35",
      "lesekiosk_56_vestgrensa_2",
      "lesekiosk_51_skedsmogata_20",
      "lesekiosk_9_akershusstranda_3",
      "lesekiosk_70_sagene_kirke",
      "lesekiosk_71_sagene_kirke",
      "lesekiosk_0_sentralen",
      "lesekiosk_23_skoyen_stasjon",
      "lesekiosk_1_solli_plass",
      "lesekiosk_50_bislett_stadion",
      "lesekiosk_78_olav_kyrres_plass",
      "lesekiosk_80_majorstukrysset",
      "lesekiosk_8_radhusgata_28",
      "lesekiosk_48_valerenga_kirke"
    ]
  },
  {
    "id": "verdensarv",
    "label": "Verdensarvsamler",
    "icon": "🌍",
    "group": "historie",
    "description": "Registrerte besøkssteder innen UNESCOs verdensarvområder; flere steder kan tilhøre samme innskriving.",
    "ids": [
      "vemork_rjukan_industriarv",
      "notodden_industriarv_hydro",
      "jelling_kongsgard",
      "lisbon_torre_de_belem",
      "lisbon_mosteiro_dos_jeronimos"
    ]
  },
  {
    "id": "arkeologi",
    "label": "Arkeologisamler",
    "icon": "🏺",
    "group": "historie",
    "description": "Kuraterte funnsteder, gravfelt, boplasser, bergkunst og arkeologiske kulturminner.",
    "ids": [
      "nostvet_boplass",
      "raknehaugen",
      "stunner_boplass",
      "krakstad_kirke_og_gravhaug",
      "solbergfeltet_helleristninger",
      "hunnfeltet_gravfelt",
      "gjellestadskipet_jellhaugen",
      "veien_kulturminnepark",
      "stein_gard_halvdanshaugen",
      "kaupang_bikjholberget",
      "oseberghaugen_tonsberg",
      "borrerhaugene_midgard",
      "gokstadhaugen_sandefjord",
      "istrehagan_steinsetting",
      "bjarkoy_tore_hund",
      "helgaberget_etne",
      "bruteigsteinen_etne",
      "duesteinen_etne",
      "sorheimsmoen_gravfelt",
      "grindheimsveien_nord_gravfelt",
      "tesdal_gravfelt",
      "etnesjoen_forromersk_landsby",
      "gjerdesvagen_jernvinne",
      "grindheim_jernvinne",
      "keisarhaugen_frette",
      "stampehaug_meland",
      "hoyland_gravhaug_etne",
      "grindheim_runestein",
      "ekeberg_helleristninger",
      "tune_skipet_funnsted"
    ]
  },
  {
    "id": "vikingtid",
    "label": "Vikingtidssamler",
    "icon": "🛡️",
    "group": "historie",
    "description": "Vikingtidens funnsteder, maktlandskap, historiske minnesteder og formidlingssteder.",
    "ids": [
      "tune_skipet_funnsted",
      "kaupang_bikjholberget",
      "oseberghaugen_tonsberg",
      "borrerhaugene_midgard",
      "gokstadhaugen_sandefjord",
      "midgard_vikingsenter_horten",
      "hafrsfjord",
      "avaldsnes_kongsgard",
      "stiklestad",
      "viking_planet_oslo",
      "vikingtidsmuseet",
      "gjellestadskipet_jellhaugen",
      "grindheim_runestein",
      "jelling_kongsgard",
      "bjarkoy_tore_hund"
    ]
  },
  {
    "id": "bergkunst",
    "label": "Bergkunstsamler",
    "icon": "🪨",
    "group": "historie",
    "description": "Registrerte helleristningsfelt og bergkunstlokaliteter.",
    "ids": [
      "solbergfeltet_helleristninger",
      "ekeberg_helleristninger",
      "helgaberget_etne",
      "bruteigsteinen_etne",
      "duesteinen_etne"
    ]
  },
  {
    "id": "minnesmerker",
    "label": "Minnesmerkesamler",
    "icon": "🕊️",
    "group": "historie",
    "description": "Kuraterte minnesmerker, minnesteder og snublesteiner. Besøk registreres med respekt for stedets betydning.",
    "ids": [
      "peststotten_krist_kirkegard",
      "trandumskogen",
      "minnehallen_stavern",
      "hakonshella_bauta",
      "bjarkoy_tore_hund",
      "sekken_slagsted",
      "alf_proysen_statue_nittedal",
      "ruth_maier_minne",
      "camilla_collett_statue",
      "henrik_wergeland_statue",
      "sigrid_undset_statue",
      "oscar_braaten_statuen",
      "folgefonden_minnesmerke_skanevik",
      "reichwald_snublesteiner_skanevik",
      "lisbon_padrao_dos_descobrimentos",
      "lisbon_estatua_eca_de_queiros",
      "snublestein_rebekka_blatt_nordre_gate_13",
      "snublestein_fanny_steinsapir_bjerregaards_gate_68",
      "snublestein_benno_damelin_schonings_gate_14",
      "snublestein_salomon_bogomolno_d_y_jens_bjelkes_gate_64",
      "snublestein_harry_isidor_mendel_ullevalsveien_97",
      "snublestein_isak_kaplan_kirkegardsgata_2"
    ]
  },
  {
    "id": "kunstgallerier",
    "label": "Kunstgallerisamler",
    "icon": "🖼️",
    "group": "kultur",
    "description": "Kuraterte gallerier, kunsthaller og kunstnerstyrte utstillingssteder.",
    "ids": [
      "tbs_gallery",
      "galleri_map",
      "the_oslo_gallery",
      "kunsthall_oslo",
      "galleri_mini_oslo",
      "purenkel_galleri",
      "fotogalleriet",
      "norske_grafikere",
      "galleri_lnm",
      "ram_galleri",
      "galleri_schaeffers_gate_5",
      "kunstnernes_hus",
      "kosk_oslo",
      "oslo_prosjektrom",
      "kunstnerforbundet"
    ]
  },
  {
    "id": "universiteter",
    "label": "Universitets- og høgskolesamler",
    "icon": "🎓",
    "group": "kultur",
    "description": "Universitets- og høgskolecampuser samt historiske undervisningsbygninger.",
    "ids": [
      "universitetets_gamle_hovedbygning",
      "universitetets_gamle_kjemi",
      "universitetet_i_oslo_blindern",
      "oslo_met_pilestredet",
      "arkitektur_og_designhogskolen",
      "bi_nydalen",
      "psykologisk_institutt_uio",
      "lisbon_instituto_superior_tecnico"
    ]
  },
  {
    "id": "historiske_hotell",
    "label": "Historisk hotellsamler",
    "icon": "🏨",
    "group": "by_natur",
    "description": "Kuraterte historiske hotellsteder og hotellbygninger med dokumentert kulturhistorie.",
    "ids": [
      "sundvollen_hotell_skysskifte",
      "dalen_hotel_tokke",
      "lisbon_pestana_palace_hotel",
      "lisbon_bairro_alto_hotel_praca_luis_de_camoes",
      "hotel_du_nord",
      "grand_hotel"
    ]
  },
  {
    "id": "havner",
    "label": "Havnesamler",
    "icon": "⚓",
    "group": "by_natur",
    "description": "Kuraterte historiske havneområder, uthavner og kaianlegg.",
    "ids": [
      "drammen_tollbod_havn",
      "grimstad_byhistorie_og_havn",
      "tvedestrand_byhistorie_og_havn",
      "farsund_byhistorie_havn",
      "lillesand_byhistorie_og_havn",
      "ny_hellesund_uthavn_sogne",
      "lyngor_uthavn_tvedestrand",
      "merdo_uthavn_arendal",
      "etnesjoen_torg_og_kai",
      "havnelageret"
    ]
  },
  {
    "id": "gravlunder",
    "label": "Gravlundssamler",
    "icon": "🪦",
    "group": "historie",
    "description": "Kuraterte historiske gravlunder og kirkegårder; besøk skjer med respekt.",
    "ids": [
      "gamlebyen_gravlund",
      "var_frelsers_gravlund",
      "vestre_gravlund",
      "lisbon_cemiterio_dos_prazeres"
    ]
  },
  {
    "id": "parlamenter",
    "label": "Parlamentssamler",
    "icon": "🏛️",
    "group": "historie",
    "description": "Registrerte parlamentariske bygninger.",
    "ids": [
      "stortinget",
      "lisbon_assembleia_da_republica"
    ]
  },
  {
    "id": "kinoer",
    "label": "Kinosamler",
    "icon": "🎬",
    "group": "kultur",
    "description": "Kuraterte kinoer og cinematek med filmhistorisk betydning.",
    "ids": [
      "saga_kino",
      "klingenberg_kino",
      "gimle_kino",
      "vika_kino",
      "colosseum_kino",
      "cinemateket_oslo",
      "lisbon_cinemateca_portuguesa",
      "lisbon_cinema_sao_jorge",
      "lisbon_cinema_ideal",
      "lisbon_cinema_nimas"
    ]
  },
  {
    "id": "torg",
    "label": "Torgsamler",
    "icon": "⛲",
    "group": "by_natur",
    "description": "Kuraterte offentlige torg, byplasser og markedsplasser.",
    "ids": [
      "radhusplassen",
      "toyen_torg",
      "olaf_ryes_plass",
      "carl_berner_plass",
      "momarken_markedsplass",
      "inger_hagerups_plass",
      "alexander_kiellands_plass",
      "eidsvolls_plass",
      "arbeidersamfunnets_plass",
      "etnesjoen_torg_og_kai",
      "wessels_plass",
      "grev_wedels_plass",
      "rudolf_nilsens_plass",
      "hammersborg_torg"
    ]
  },
  {
    "id": "radhus",
    "label": "Rådhussamler",
    "icon": "🏫",
    "group": "historie",
    "description": "Registrerte rådhus og historiske kommunale administrasjonsbygninger.",
    "ids": [
      "gamle_radhus",
      "arendal_gamle_radhus",
      "oslo_radhus"
    ]
  },
  {
    "id": "observatorier",
    "label": "Observatoriesamler",
    "icon": "🔭",
    "group": "kultur",
    "description": "Registrerte astronomiske observatorier og formidlingssteder.",
    "ids": [
      "observatoriet",
      "folkeobservatoriet_holmenkollen"
    ]
  },
  {
    "id": "bryggerier",
    "label": "Bryggerihistoriesamler",
    "icon": "🏭",
    "group": "historie",
    "description": "Kuraterte historiske bryggerier og bryggerimiljøer.",
    "ids": [
      "lillehammer_bryggeri_historisk_miljo",
      "schous_bryggeri",
      "ringnes_bryggeri",
      "st_halvard_bryggeri"
    ]
  },
  {
    "id": "kraftverk",
    "label": "Kraftverksamler",
    "icon": "⚡",
    "group": "historie",
    "description": "Kuraterte kraftverk og kraftstasjoner som dokumenterer energihistorie. Bare offentlig tilgjengelige områder.",
    "ids": [
      "nore_i_kraftverk",
      "braskereidfoss_kraftverk",
      "einunna_kraftverk_folldal",
      "svelgfoss_kraftverk_notodden",
      "saheim_kraftverk_rjukan",
      "boylefoss_kraftverk_froland",
      "tonstad_kraftverk_sirdal",
      "laudal_kraftverk_lindesnes",
      "brokke_kraftverk_valle",
      "holen_kraftverk_bykle",
      "lisbon_maat",
      "litledalen_kraftverk",
      "hardeland_kraftverk",
      "frysja_33_brekke_kraftstasjon"
    ]
  },
  {
    "id": "kanaler_sluser",
    "label": "Kanal- og slusesamler",
    "icon": "🚢",
    "group": "by_natur",
    "description": "Kuraterte kanaler og sluseanlegg, opplevd fra offentlig tilgjengelige områder.",
    "ids": [
      "orje_sluser_haldenkanalen",
      "brekke_sluser_haldenkanalen",
      "stromsfoss_sluser",
      "telemarkskanalen_vrangfoss",
      "lunde_sluse_telemarkskanalen",
      "kjeldal_sluse_telemarkskanalen",
      "hogga_sluse_telemarkskanalen",
      "spangereidkanalen_lindesnes"
    ]
  },
  {
    "id": "gruver",
    "label": "Gruvesamler",
    "icon": "⛏️",
    "group": "historie",
    "description": "Registrerte gruver og bergverkshistoriske steder. Besøk bare godkjente besøksområder, aldri avstengte gruveganger.",
    "ids": [
      "kongsberg_solvverk",
      "folldal_gruver",
      "kvikne_kobberverk",
      "espedalen_nikkelverk",
      "knaben_gruver_kvinesdal",
      "flot_gruve_evje"
    ]
  },
  {
    "id": "badesteder",
    "label": "Badestedssamler",
    "icon": "🏊",
    "group": "by_natur",
    "description": "Registrerte badeanlegg, sjøbad og badestrender. Bading er ikke nødvendig for å registrere et besøk.",
    "ids": [
      "toyenbadet",
      "holmlia_bad",
      "sorenga_sjobad",
      "operastranda",
      "ingierstrand_bad"
    ]
  },
  {
    "id": "fosser",
    "label": "Fossesamler",
    "icon": "💧",
    "group": "by_natur",
    "description": "Kuraterte fossefall og historiske fossesteder, sett fra trygge og lovlige utsiktspunkter.",
    "ids": [
      "sarpsfossen",
      "bjoelsenfossen",
      "nedre_foss",
      "langfoss_etne",
      "svandalsfossen"
    ]
  },
  {
    "id": "kunstnerhjem",
    "label": "Kunstner- og dikterhjemsamler",
    "icon": "🎨",
    "group": "kultur",
    "description": "Registrerte kunstner- og forfatterhjem. Private boliger oppleves kun fra offentlig sted.",
    "ids": [
      "lauvlia_kittelsen",
      "hagan_skredsvig",
      "aulestad_bjornson",
      "bjerkebaek_undset",
      "grotta"
    ]
  },
  {
    "id": "medisinhistorie",
    "label": "Medisinhistorisk samler",
    "icon": "🏥",
    "group": "historie",
    "description": "Historiske helsebygg, kursteder og historiske markører. Respekter privatliv og adgangsgrenser; ingen besøk i behandlingsområder kreves.",
    "ids": [
      "oslo_hospital",
      "modum_bad_st_olafs_kilde",
      "lier_sykehus_historisk_omrade",
      "sanderud_sykehus_historisk_omrade",
      "sandefjord_kurbad",
      "bla_skilt_holmenkollen_sanatorium_kongeveien_26"
    ]
  },
  {
    "id": "konsertscener",
    "label": "Konsertsamler",
    "icon": "🎵",
    "group": "kultur",
    "description": "Registrerte konsertlokaler, musikkpaviljonger og scener for musikkframføring.",
    "ids": [
      "operahuset",
      "kilden_teater_konserthus_kristiansand",
      "blaa",
      "rockefeller",
      "john_dee",
      "sentrum_scene",
      "musikkpaviljongen_doktorhagen"
    ]
  },
  {
    "id": "skolehistorie",
    "label": "Skolehistoriesamler",
    "icon": "🏫",
    "group": "historie",
    "description": "Registrerte skolehistoriske bygg og miljøer. Aktive skoler besøkes bare fra offentlig sted; ingen adgang til skoleområdet kreves.",
    "ids": [
      "hartvig_nissens_skole_skam",
      "sagene_skole",
      "elverum_folkehogskole_1940",
      "kristiansand_katedralskole",
      "gamlebyen_skole",
      "den_gamle_krigsskolen",
      "mollergata_skole"
    ]
  },
  {
    "id": "moller",
    "label": "Møllesamler",
    "icon": "⚙️",
    "group": "historie",
    "description": "Historiske korn- og papirmøller og bevarte møllemiljøer.",
    "ids": [
      "moss_mollebyen_industri",
      "eggedal_molle",
      "brumunddal_molle_industri",
      "glads_molle"
    ]
  },
  {
    "id": "rettshistorie",
    "label": "Rettshistoriesamler",
    "icon": "⚖️",
    "group": "historie",
    "description": "Registrerte rettsbygninger og historiske rettslokaler. Ingen adgang til rettssaler kreves.",
    "ids": [
      "tinghuset",
      "hoyesteretts_hus",
      "mollergata_19"
    ]
  },
  {
    "id": "post_tele",
    "label": "Post- og telehistoriesamler",
    "icon": "✉️",
    "group": "historie",
    "description": "Historiske bygninger knyttet til post, telefoni og telegraf.",
    "ids": [
      "oslo_posthus",
      "telegrafbygningen"
    ]
  },
  {
    "id": "kafehistorie",
    "label": "Kafé- og serveringssamler",
    "icon": "☕",
    "group": "kultur",
    "description": "Kuraterte serveringssteder med dokumentert kultur- eller byhistorie, også historiske lokaler. Kjøp er ikke nødvendig.",
    "ids": [
      "kafe_haerverk",
      "kafe_grei",
      "cafe_engebret",
      "ekebergrestauranten"
    ]
  },
  {
    "id": "bokhandel",
    "label": "Bokhandelsamler",
    "icon": "📚",
    "group": "kultur",
    "description": "Registrerte bokhandelssteder med litteratur- og byhistorie.",
    "ids": [
      "tronsmo_bokhandel",
      "eldorado_bokhandel"
    ]
  },
  {
    "id": "pressehistorie",
    "label": "Pressehistoriesamler",
    "icon": "📰",
    "group": "kultur",
    "description": "Historiske og nåværende redaksjonsadresser og avishus. Besøk fra offentlig sted.",
    "ids": [
      "aftenposten_akersgata",
      "dagbladet_akersgata",
      "klassekampen_redaksjon",
      "grannar_redaksjon_etne",
      "avisen_tiden_radhusgata_10",
      "arbeiderbladet_youngstorget"
    ]
  },
  {
    "id": "prestegarder",
    "label": "Prestegårdssamler",
    "icon": "🏡",
    "group": "historie",
    "description": "Historiske prestegårder og embetsmiljøer. Respekter privat eiendom og adgangsgrenser.",
    "ids": [
      "spydeberg_prestegard_1814",
      "rakkestad_prestegard_1814",
      "norderhov_prestegard_1716",
      "ullinsvin_vagaa_prestegard",
      "ringebu_prestegard",
      "bjorgan_prestegard_kvikne",
      "sogne_gamle_prestegard"
    ]
  },
  {
    "id": "bla_skilt",
    "label": "Blåskiltsamler",
    "icon": "🔵",
    "group": "historie",
    "description": "Kuraterte offentlig synlige blå kulturhistoriske skilt. Ingen adgang til private boliger kreves.",
    "ids": [
      "bla_skilt_stein_mehren_ullevalsveien_60",
      "bla_skilt_christopher_hornsrud_mogens_thorsens_gate_5",
      "bla_skilt_helverschous_lokke_munkedamsveien_35",
      "bla_skilt_enerhaugen_samfund_smedgata_34",
      "bla_skilt_aud_schonemann_vetlandsveien_69d",
      "bla_skilt_gartnerlokka_urtegata_50",
      "bla_skilt_cathinka_guldberg_lovisenberggata_15a",
      "bla_skilt_sulpen_keysers_gate_5",
      "bla_skilt_vebjorn_tandberg_kongens_gate_15",
      "bla_skilt_kjeglebanen_briskebyveien_21",
      "bla_skilt_fredrikke_qvam_pilestredet_81",
      "bla_skilt_sophie_borchgrevink_cort_adelers_gate_33",
      "bla_skilt_universal_presentkort_lille_grensen_7",
      "bla_skilt_inger_sitter_president_harbitz_gate_19b",
      "bla_skilt_per_ung_jarlsborgveien_12a",
      "bla_skilt_robert_levin_gabels_gate_46b",
      "bla_skilt_helga_eng_waldemar_thranes_gate_42",
      "bla_skilt_thekla_resvoll_bestum_tverrvei_1",
      "bla_skilt_anne_cath_vestly_wergelandsveien_7",
      "bla_skilt_eyde_birkeland_bolteloekka_alle_10",
      "bla_skilt_holmenkollen_sanatorium_kongeveien_26",
      "bla_skilt_kim_friele_haakon_tveters_vei_12",
      "bla_skilt_elisabet_helsing_thor_olsens_gate_10",
      "bla_skilt_marcus_thrane_fredriksborgveien_18",
      "bla_skilt_anna_rogstad_henrichsens_gate_3",
      "bla_skilt_astri_stockfleth_sofies_gate_74"
    ]
  },
  {
    "id": "oyer",
    "label": "Øysamler",
    "icon": "🏝️",
    "group": "by_natur",
    "description": "Registrerte øyer i fjord- og kystlandskap. Bruk lovlige landingssteder og respekter ferdselsforbud.",
    "ids": [
      "hovedoya",
      "gressholmen",
      "heggholmen",
      "rambergoya",
      "ormoya",
      "malmoya",
      "nakholmen",
      "lindoya",
      "bleikoya",
      "ulvoya",
      "taraldsoy"
    ]
  },
  {
    "id": "innsjoer",
    "label": "Innsjø- og tjernsamler",
    "icon": "🌊",
    "group": "by_natur",
    "description": "Registrerte innsjøer og tjern. Besøk fra tillatte stier og utsiktspunkter; respekter drikkevannsrestriksjoner.",
    "ids": [
      "alnsjoen_alna_kilde",
      "ostensjovannet",
      "maridalsvannet",
      "skraperudtjern",
      "stordalsvatnet_etne",
      "suldalsvatnet",
      "bogstadvannet",
      "rullestadvatnet",
      "krokavatnet_etneforkastningen",
      "sandvikevatnet_etne"
    ]
  },
  {
    "id": "elver",
    "label": "Elvesamler",
    "icon": "🏞️",
    "group": "by_natur",
    "description": "Registrerte elver og vassdrag som hele geografiske besøksmål, ikke separate delstrekninger.",
    "ids": [
      "akerselva",
      "alnaelva",
      "ljanselva",
      "etneelva",
      "vikedalselva",
      "mosneselva_etne",
      "vaulaelva_vassdraget"
    ]
  },
  {
    "id": "glassverk",
    "label": "Glassverksamler",
    "icon": "🫙",
    "group": "historie",
    "description": "Historiske glassverk og dokumenterte produksjonsmiljøer, også nedlagte anlegg.",
    "ids": [
      "hurdal_verk_glassverk",
      "hadeland_glassverk",
      "nostetangen_glassverk",
      "magnor_glassverk",
      "gjovik_glassverk_historisk_miljo",
      "biri_glassverk_historisk_sted"
    ]
  },
  {
    "id": "jernverk",
    "label": "Jernverksamler",
    "icon": "⚒️",
    "group": "historie",
    "description": "Historiske jernverk og bevarte verkssamfunn. Besøk bare tilgjengelige områder.",
    "ids": [
      "feiring_jernverk",
      "moss_jernverk_konventionsgarden",
      "hassel_jernverk",
      "eidsfoss_jernverk",
      "nes_jernverk_tvedestrand",
      "eidsvoll_verk_andelva"
    ]
  },
  {
    "id": "kirkeruiner",
    "label": "Kirkeruinsamler",
    "icon": "🧱",
    "group": "historie",
    "description": "Registrerte ruiner av kirker og kapeller. Respekter vernebestemmelser.",
    "ids": [
      "nes_kirkeruiner",
      "lausen_kapell_ruin",
      "holla_kirkeruin_ulefoss",
      "mariakirken_ruin_oslo",
      "clemenskirken_ruin_oslo"
    ]
  },
  {
    "id": "luftfart",
    "label": "Luftfartshistoriesamler",
    "icon": "✈️",
    "group": "historie",
    "description": "Historiske flyplassmiljøer, kun fra offentlig tilgjengelige besøksområder; aldri adgang til operative eller avstengte områder.",
    "ids": [
      "kjeller_flyplass",
      "lista_flystasjon_farsund",
      "kristiansand_lufthavn_kjevik"
    ]
  },
  {
    "id": "forhistoriske_gravminner",
    "label": "Forhistorisk gravminnesamler",
    "icon": "🪨",
    "group": "historie",
    "description": "Registrerte gravhauger, gravfelt og gravrøyser. Kulturminnene skal ikke berøres eller forstyrres.",
    "ids": [
      "krakstad_kirke_og_gravhaug",
      "hunnfeltet_gravfelt",
      "molen_brunlanes_gravroysfelt",
      "sorheimsmoen_gravfelt",
      "grindheimsveien_nord_gravfelt",
      "tesdal_gravfelt",
      "varhaug_nervik",
      "dysjanes_rivaisen_gravroys",
      "hidlesnes_nernes_gravroys",
      "hoyland_gravhaug_etne"
    ]
  },
  {
    "id": "kirker_1800",
    "label": "1800-tallets kirkesamler",
    "icon": "⛪",
    "group": "historie",
    "description": "Kuraterte kirkebygg registrert med bygge- eller innvielsesår på 1800-tallet. Eldre kirkesteder kan ha en ny kirke fra perioden.",
    "ids": [
      "kampen_kirke",
      "sofienberg_kirke",
      "onsøy_kirke",
      "spydeberg_kirke",
      "bragernes_kirke",
      "lillehammer_kirke",
      "romedal_kirke",
      "tolga_kirke",
      "grue_finnskog_kirke",
      "alvdal_kirke",
      "tjome_kirke_faerder",
      "stokke_kirke_sandefjord",
      "tonsberg_domkirke",
      "bamble_kirke",
      "hjartdal_kirke",
      "atra_kirke_tinn",
      "amli_kirke",
      "hornnes_kirke",
      "lyngdal_kirke",
      "gjerstad_kirke",
      "kvinesdal_kirke",
      "haegebostad_kirke",
      "vegarshei_kirke",
      "birkenes_kirke",
      "iveland_kirke",
      "uranienborg_kirke",
      "paulus_kirke",
      "gronland_kirke"
    ]
  },
  {
    "id": "motorsport",
    "label": "Motorsportsamler",
    "icon": "🏁",
    "group": "idrett",
    "description": "Registrerte motorsportbaner og historiske banesteder. Besøk fra godkjente publikumsområder.",
    "ids": [
      "rudskogen_motorsenter",
      "valerbanen",
      "gardermoen_raceway",
      "gardermoen_motorpark",
      "grenland_motorsportsenter",
      "varna_kartring",
      "naf_gokartsenter_andebu",
      "kongsberg_motorsenter",
      "finnskogbanen",
      "momarken_bilbane",
      "lyngasbanen"
    ]
  },
  {
    "id": "skate_bmx",
    "label": "Skate- og BMX-samler",
    "icon": "🛹",
    "group": "idrett",
    "description": "Registrerte skateparker, BMX-anlegg og pumptracks. Aktivitet er ikke nødvendig for å registrere et besøk.",
    "ids": [
      "skur13",
      "gamlebyen_sport_og_fritid",
      "oslo_skatehall",
      "etne_bmx_og_skatepark",
      "skanevik_skatepark",
      "etne_pumptrack",
      "voldslokka_pumptrack",
      "trikkestallen_skatepark_trondheim",
      "arena_bekkestua"
    ]
  },
  {
    "id": "ski_ake",
    "label": "Ski- og akehistoriesamler",
    "icon": "🎿",
    "group": "idrett",
    "description": "Registrerte skianlegg, skihistoriske museer og akebakker.",
    "ids": [
      "morgedal_norsk_skieventyr",
      "holmenkollen_nasjonalanlegg",
      "holmenkollen_skimuseum",
      "skimore_oslo",
      "korketrekkeren"
    ]
  },
  {
    "id": "ishockey",
    "label": "Ishockeysamler",
    "icon": "🏒",
    "group": "idrett",
    "description": "Registrerte ishockeyhaller og baner med dokumentert hockeyhistorie.",
    "ids": [
      "jordal_amfi",
      "manglerudhallen",
      "furuset_forum",
      "jordal_ungdomshall"
    ]
  },
  {
    "id": "friidrett",
    "label": "Friidrettssamler",
    "icon": "🏃",
    "group": "idrett",
    "description": "Registrerte friidrettsarenaer og flerbruksanlegg med dokumentert friidrettsaktivitet.",
    "ids": [
      "bislett_stadion",
      "daelenenga_idrettspark",
      "lisbon_pista_moniz_pereira",
      "etne_idrettsanlegg",
      "london_stadium_london"
    ]
  },
  {
    "id": "vitenskapsmuseer",
    "label": "Vitenskapsmuseumsamler",
    "icon": "🔬",
    "group": "kultur",
    "description": "Registrerte museer og formidlingssentre for vitenskap, teknologi og naturhistorie.",
    "ids": [
      "agder_naturmuseum_kristiansand",
      "naturhistorisk_museum",
      "teknisk_museum",
      "lisbon_museu_nacional_de_historia_natural_e_da_ciencia",
      "lisbon_pavilhao_do_conhecimento",
      "klimahuset",
      "setesdal_mineralpark_evje"
    ]
  },
  {
    "id": "forskningshistorie",
    "label": "Forskningsinstitusjonssamler",
    "icon": "🧪",
    "group": "historie",
    "description": "Registrerte forskningsmiljøer og institusjoner. Besøk kun fra offentlig tilgjengelige områder; ingen adgang til laboratorier kreves.",
    "ids": [
      "forskningsparken",
      "meteorologisk_institutt",
      "nobelinstituttet",
      "lisbon_laboratorio_nacional_engenharia_civil",
      "lisbon_instituto_ricardo_jorge",
      "sintef_minalab"
    ]
  },
  {
    "id": "elektronikkhistorie",
    "label": "Elektronikk- og radiohistoriesamler",
    "icon": "📻",
    "group": "historie",
    "description": "Registrerte steder knyttet til radio, elektronikk og kommunikasjonsteknologi.",
    "ids": [
      "radionette_fodested_bygdoy_alle_67",
      "stk_pex_kabeltarnet",
      "tandbergs_radiofabrikk_kjelsas",
      "bla_skilt_vebjorn_tandberg_kongens_gate_15",
      "lisbon_antena_1_rdp"
    ]
  },
  {
    "id": "filmhistorie",
    "label": "Filmhistoriesamler",
    "icon": "🎞️",
    "group": "kultur",
    "description": "Registrerte filmarkiv, cinemateker og produksjonssteder; omfatter ikke enhver kino.",
    "ids": [
      "lisbon_cinemateca_portuguesa",
      "lisbon_tobis_portuguesa",
      "cinemateket_oslo"
    ]
  },
  {
    "id": "fado",
    "label": "Fadosamler",
    "icon": "🎸",
    "group": "kultur",
    "description": "Registrerte fadohus, museer og kulturmiljøer knyttet til portugisisk fado.",
    "ids": [
      "lisbon_mouraria_fado",
      "lisbon_museu_do_fado",
      "lisbon_clube_de_fado",
      "lisbon_tasca_do_chico",
      "lisbon_casa_museu_amalia_rodrigues"
    ]
  },
  {
    "id": "uavhengige_kulturhus",
    "label": "Uavhengig kulturhussamler",
    "icon": "🎭",
    "group": "kultur",
    "description": "Registrerte uavhengige og kunstnerdrevne kulturhus, historiske og nåværende. Respekter private og lukkede rom.",
    "ids": [
      "hausmania",
      "blitzhuset",
      "xray_ungdomskulturhus",
      "uffa_huset_trondheim",
      "hulen_bergen",
      "bergen_kjott_kulturhus",
      "tou_stavanger",
      "lisbon_galeria_ze_dos_bois",
      "lisbon_fabrica_braco_de_prata",
      "lisbon_crew_hassan",
      "lisbon_desterro",
      "lisbon_anjos70"
    ]
  },
  {
    "id": "tekstilindustri",
    "label": "Tekstilindustrisamler",
    "icon": "🧵",
    "group": "historie",
    "description": "Registrerte spinnerier, veverier og tekstilfabrikker med dokumentert produksjonshistorie.",
    "ids": [
      "solberg_spinderi",
      "sjolingstad_ullvarefabrikk",
      "bomuldsfabriken_arendal",
      "ovre_foss",
      "christiania_seildugsfabrik",
      "seilduksfabrikken_nydalen"
    ]
  },
  {
    "id": "grunnlovshistorie",
    "label": "Grunnlovs- og 1814-samler",
    "icon": "📜",
    "group": "historie",
    "description": "Registrerte steder med dokumentert tilknytning til grunnlovsåret 1814, valg, forhandlinger og unionshistorie.",
    "ids": [
      "eidsvollsbygningen",
      "eidsvoll_verk_andelva",
      "sorum_kirke",
      "moss_jernverk_konventionsgarden",
      "spydeberg_prestegard_1814",
      "rakkestad_prestegard_1814",
      "ringebu_stavkirke",
      "matrand_slagsted_1814",
      "avisen_tiden_radhusgata_10",
      "bygdoy_kongsgard"
    ]
  },
  {
    "id": "historiske_tingsteder",
    "label": "Tingstedsamler",
    "icon": "⚖️",
    "group": "historie",
    "description": "Registrerte historiske tingsteder og rettshistoriske samlingsmiljøer.",
    "ids": [
      "gulatinget_flolid",
      "frostatinget_logtun",
      "byremo_tingsted_lyngdal",
      "tingvatn_fornminnepark_haegebostad"
    ]
  },
  {
    "id": "bankhistorie",
    "label": "Bank- og børshistoriesamler",
    "icon": "🏦",
    "group": "historie",
    "description": "Registrerte historiske bankbygninger og børsmiljøer, ikke alle moderne bankfilialer.",
    "ids": [
      "grunnlovsbygget_bankplassen",
      "centralbanken_kirkegata",
      "borsen_oslo",
      "norges_bank_bankplassen_4",
      "norges_bank_bankplassen_2"
    ]
  },
  {
    "id": "arbeiderhistorie",
    "label": "Arbeiderbevegelses- og arbeiderboligsamler",
    "icon": "🤝",
    "group": "historie",
    "description": "Registrerte steder knyttet til organisert arbeiderbevegelse og historiske arbeiderboligmiljøer. Private boliger besøkes bare fra offentlig sted.",
    "ids": [
      "youngstorget",
      "folkets_hus_oslo",
      "folketeateret",
      "ovre_verket_ulefoss",
      "honse_lovisas_hus",
      "bla_skilt_marcus_thrane_fredriksborgveien_18",
      "baerums_verk_jernverk"
    ]
  },
  {
    "id": "verft",
    "label": "Verfts- og skipsbyggingssamler",
    "icon": "⚓",
    "group": "historie",
    "description": "Registrerte historiske skipsverft og fartøyvernmiljøer. Bruk kun offentlig tilgjengelige besøksområder.",
    "ids": [
      "isegran_fort_verft",
      "karljohansvern_horten",
      "fredriksvern_verft_stavern",
      "melsomvik_verft",
      "bredalsholmen_dokk_kristiansand",
      "pusnes_mekaniske_verksted_arendal",
      "oslo_mek",
      "aker_brygge"
    ]
  },
  {
    "id": "geologi",
    "label": "Geologisamler",
    "icon": "🪨",
    "group": "by_natur",
    "description": "Registrerte geologiske lokaliteter og landskapsformasjoner samt geologiske formidlingssteder. Respekter vern og ferdselsregler.",
    "ids": [
      "evje_mineralsti",
      "setesdal_mineralpark_evje",
      "jettegrytene_rullestad",
      "vannes_geologiske_omrade",
      "flateskar_stordalen",
      "terrasselandskapet_etne",
      "moreneryggen_skanevik",
      "krokavatnet_etneforkastningen"
    ]
  },
  {
    "id": "utsiktspunkter",
    "label": "Utsiktspunktsamler",
    "icon": "🔭",
    "target": 15,
    "pendingEntries": [
    {
        "id": "grefsenkollen",
        "name": "Grefsenkollen",
        "municipality": "Oslo",
        "county": "Oslo",
        "source": "https://www.visitnorway.no/listings/outtt/182186/"
    },
    {
        "id": "havnabakken",
        "name": "Havnabakken",
        "municipality": "Oslo",
        "county": "Oslo",
        "source": "https://www.oslo.kommune.no/natur-kultur-og-fritid/tur-og-friluftsliv/parker-og-lekeplasser/havnabakken"
    },
    {
        "id": "roverkollen",
        "name": "Røverkollen",
        "municipality": "Oslo",
        "county": "Oslo",
        "source": "https://www.dnt.no/en/DNT-where-you-are/dnt-oslo-og-omegn/turforslag/lette-toppturer-i-oslomarka/"
    },
    {
        "id": "mellomkollen",
        "name": "Mellomkollen",
        "municipality": "Oslo",
        "county": "Oslo",
        "source": "https://www.oslo.kommune.no/natur-kultur-og-fritid/tur-og-friluftsliv/parker-og-lekeplasser/mellomkollen/"
    }
],
    "group": "by_natur",
    "description": "Kuraterte utsiktspunkter og utsiktstårn. Bruk trygge og lovlige adkomstveier.",
    "ids": [
      "kampen_park",
      "frognerseteren",
      "st_hanshaugen_park",
      "ekebergparken",
      "holmenkollen_nasjonalanlegg",
      "operahuset",
      "vettakollen",
      "stovnertarnet",
      "lisbon_miradouro_sao_pedro_de_alcantara",
      "lisbon_miradouro_da_graca",
      "lisbon_miradouro_da_senhora_do_monte"
    ]
  },
  {
    "id": "verneomrader",
    "label": "Naturvernsamler",
    "icon": "🌿",
    "group": "by_natur",
    "description": "Registrerte naturreservater, landskapsvernområder og nasjonalparker. Besøk bare der ferdsel er tillatt; respekter sesongvise stengninger.",
    "ids": [
      "langebudalen_naturreservat",
      "saevareidberget_landskapsvernomrade",
      "brattholmen_naturreservat_etne",
      "skano_naturreservat_etne",
      "folgefonnanasjonalpark_etne"
    ]
  },
  {
    "id": "botaniske_hager",
    "label": "Botanisk hagesamler",
    "icon": "🌱",
    "group": "by_natur",
    "description": "Registrerte botaniske hager med levende plantesamlinger.",
    "ids": [
      "botanisk_hage",
      "lisbon_jardim_botanico",
      "lisbon_jardim_botanico_tropical"
    ]
  },
  {
    "id": "rockklubber",
    "label": "Rockeklubbsamler",
    "icon": "🎸",
    "group": "kultur",
    "description": "Registrerte steder med dokumentert rocke- og undergrunnsmusikkhistorie, også historiske lokaler.",
    "ids": [
      "revolver_oslo",
      "vaterland_bar_scene",
      "helvete_neseblod_records",
      "last_train_oslo",
      "rock_in_oslo",
      "hulen_bergen"
    ]
  },
  {
    "id": "kringkasting",
    "label": "Kringkastingssamler",
    "icon": "📡",
    "group": "kultur",
    "description": "Registrerte radio- og TV-hus, kringkastingsarkiver og historiske radiomiljøer. Ingen adgang til arbeidslokaler kreves.",
    "ids": [
      "nrk_huset_marienlyst",
      "lisbon_rtp",
      "lisbon_antena_1_rdp",
      "lisbon_arquivo_rtp"
    ]
  },
  {
    "id": "funksjonalisme",
    "label": "Funksjonalismesamler",
    "icon": "📐",
    "group": "kultur",
    "description": "Kuraterte bygninger med dokumentert funksjonalistisk arkitektur.",
    "ids": [
      "villa_stenersen",
      "saga_kino",
      "ekebergrestauranten"
    ]
  },
  {
    "id": "kirker_1600_1700",
    "label": "1600- og 1700-tallets kirkesamler",
    "icon": "⛪",
    "group": "historie",
    "description": "Kuraterte kirkebygg med registrert bygge- eller innvielsesår 1600–1799. Eldre kirkesteder kan ha nyere bygg.",
    "ids": [
      "oslo_domkirke",
      "drobak_kirke",
      "kongsberg_kirke",
      "lesja_kirke",
      "dovre_kirke",
      "faaberg_kirke",
      "fluberg_kirke",
      "biri_kirke",
      "brandval_kirke",
      "aurdal_kirke",
      "snertingdal_kirke",
      "asnes_kirke",
      "bruflat_kirke_etnedal",
      "vinger_kirke_kongsvinger",
      "furnes_kirke_ringsaker",
      "kvikne_kirke",
      "oyer_kirke",
      "tretten_kirke",
      "larvik_kirke",
      "holmestrand_kirke",
      "drangedal_kirke",
      "sogne_gamle_kirke_kristiansand",
      "gamlebyen_kirke",
      "akershus_slottskirke"
    ]
  },
  {
    "id": "kirker_1900",
    "label": "1900-tallets kirkesamler",
    "icon": "⛪",
    "group": "historie",
    "description": "Kuraterte kirker og kapeller med registrert bygge- eller innvielsesår på 1900-tallet.",
    "ids": [
      "st_hallvard_kirke_kloster",
      "heidal_kirke",
      "fjaera_kapell",
      "fagerborg_kirke",
      "frogner_kirke",
      "valerenga_kirke",
      "holmenkollen_kapell",
      "frette_kapell"
    ]
  },
  {
    "id": "bygdetun",
    "label": "Bygdetun- og folkemuseumsamler",
    "icon": "🏚️",
    "group": "kultur",
    "description": "Registrerte bygdetun og folkemuseer med kulturhistoriske bygningsmiljøer.",
    "ids": [
      "raelingen_bygdetun",
      "aurskog_holand_bygdetun",
      "lier_bygdetun",
      "hadeland_folkemuseum",
      "valdres_folkemuseum_fagernes",
      "gausdal_bygdetun",
      "trysil_bygdetun",
      "tylldalen_bygdetun",
      "nord_odal_bygdetun_sand",
      "etnedal_bygdetun_bruflat",
      "norsk_folkemuseum",
      "vest_agder_museet_kongsgard"
    ]
  },
  {
    "id": "sjofart_kystkultur",
    "label": "Sjøfarts- og kystkultursamler",
    "icon": "⛵",
    "group": "historie",
    "description": "Registrerte maritime museer, sjøfartsbygninger og kystkulturmiljøer.",
    "ids": [
      "hvalfangstmuseet_sandefjord",
      "bragdoya_kystkultursenter",
      "lillesand_by_og_sjofartsmuseum",
      "justoy_kystkultur_lillesand",
      "arendal_sjofartsmuseum",
      "skjernoy_kystkultur_lindesnes",
      "sjofartsbygningen",
      "norsk_maritimt_museum"
    ]
  },
  {
    "id": "markeder",
    "label": "Markeds- og markedshallsamler",
    "icon": "🧺",
    "group": "by_natur",
    "description": "Registrerte markedsplasser, basarer og markedshaller. Historiske steder kan ha endret bruk.",
    "ids": [
      "momarken_markedsplass",
      "vippetangen_fisketorg",
      "lisbon_mercado_da_ribeira",
      "lisbon_mercado_de_campo_de_ourique",
      "kirkeristen_basarene_brannvakten"
    ]
  },
  {
    "id": "villaarkitektur",
    "label": "Historisk villasamler",
    "icon": "🏠",
    "group": "kultur",
    "description": "Registrerte villaer med dokumentert arkitektur- eller kulturhistorie. Private boliger besøkes kun fra offentlig sted.",
    "ids": [
      "villa_grande",
      "villa_stenersen",
      "villa_furulund",
      "villa_romsli",
      "trosterudvillaen"
    ]
  },
  {
    "id": "palasser",
    "label": "Palassamler",
    "icon": "🏛️",
    "group": "historie",
    "description": "Kuraterte palassbygninger og historiske residensmiljøer, også når de brukes av andre institusjoner.",
    "ids": [
      "lisbon_palacio_fronteira",
      "lisbon_museu_de_lisboa",
      "lisbon_palacio_ajuda",
      "lisbon_tribunal_constitucional",
      "lisbon_palacio_de_belem"
    ]
  },
  {
    "id": "arkiver",
    "label": "Arkivsamler",
    "icon": "🗃️",
    "group": "kultur",
    "description": "Registrerte arkivinstitusjoner og formidlingssteder med dokumenterte arkivsamlinger.",
    "ids": [
      "kuben_aust_agder_museum",
      "lisbon_arquivo_rtp",
      "lisbon_torre_do_tombo"
    ]
  },
  {
    "id": "treforedling",
    "label": "Treforedlingssamler",
    "icon": "🌲",
    "group": "historie",
    "description": "Registrerte papir-, cellulose- og tresliperimiljøer. Bruk bare offentlig tilgjengelige besøksområder.",
    "ids": [
      "tistedalen_saugbrugsforeningen",
      "union_papirfabrikk_drammen",
      "klevfos_cellulose",
      "kistefos_traesliperi",
      "skotfoss_bruk_skien",
      "tinfos_industrimiljo_notodden",
      "klosteroya_union_skien",
      "hunsfos_fabrikker_vennesla"
    ]
  },
  {
    "id": "matindustri",
    "label": "Matindustrihistorisk samler",
    "icon": "🏭",
    "group": "historie",
    "description": "Registrerte historiske mat- og drikkevareproduksjonsmiljøer. Ingen kjøp eller konsum kreves.",
    "ids": [
      "atlungstad_brenneri",
      "kapp_melkefabrikk",
      "loiten_braenderi",
      "skanevik_hermetikkfabrikk",
      "freia_fabrikken"
    ]
  },
  {
    "id": "brannhistorie",
    "label": "Brannhistoriesamler",
    "icon": "🚒",
    "group": "historie",
    "description": "Registrerte brannstasjoner og brannhistoriske museer. Besøk fra offentlig sted uten å hindre beredskap.",
    "ids": [
      "etne_brannstasjon",
      "skanevik_brannstasjon",
      "kirkeristen_basarene_brannvakten",
      "brannmuseet_oslo"
    ]
  },
  {
    "id": "fjorder",
    "label": "Fjordsamler",
    "icon": "🌊",
    "group": "by_natur",
    "description": "Registrerte fjorder som geografiske besøksmål. Bruk lovlig tilgjengelige strand- og utsiktsområder.",
    "ids": [
      "hafrsfjord",
      "akrafjorden",
      "vindafjorden"
    ]
  },
  {
    "id": "ibsenhistorie",
    "label": "Ibsensamler",
    "icon": "✒️",
    "group": "kultur",
    "description": "Registrerte steder direkte knyttet til Henrik Ibsens liv, forfatterskap eller litterære minne.",
    "ids": [
      "ibsen_venstop_skien",
      "ibsen_museet_grimstad",
      "ibsen_quotes",
      "ibsen_museum_teater"
    ]
  },
  {
    "id": "kongsgarder",
    "label": "Kongsgårdssamler",
    "icon": "👑",
    "group": "historie",
    "description": "Registrerte historiske kongsgårder. Respekter avgrensninger og privatliv.",
    "ids": [
      "avaldsnes_kongsgard",
      "jelling_kongsgard",
      "bygdoy_kongsgard"
    ]
  },
  {
    "id": "handelsgater",
    "label": "Handelsgatesamler",
    "icon": "🛍️",
    "group": "by_natur",
    "description": "Registrerte gater med dokumentert handelshistorie, butikker og byliv.",
    "ids": [
      "torggata",
      "bogstadveien",
      "markveien",
      "storgata",
      "grensen_kjopesenter"
    ]
  }
];
  const COLLECTOR_GROUPS = [{id:"all",label:"Alle"},{id:"historie",label:"Historie"},{id:"kultur",label:"Kultur"},{id:"by_natur",label:"By og natur"},{id:"idrett",label:"Idrett"}];
  function collectorRows(def, places, visited, groundVisits) {
  const seen = new Set();
  const members = new Set([...(def.ids || []), ...(def.pendingEntries || []).map(entry=>entry.id)]);
  return places.filter(p => {
    if (!p?.id || seen.has(p.id) || !(def.groundhopper ? p.groundhopper === true : members.has(p.id))) return false;
    seen.add(p.id);
    return true;
  }).map(p => ({place:p,visited:visited.has(p.id) || (def.groundhopper === true && groundVisits.has(p.id))}))
    .sort((a,b)=> Number(b.visited)-Number(a.visited) || String(a.place.name || a.place.id).localeCompare(String(b.place.name || b.place.id),"nb"));
}
  const collectorRendered = new WeakMap();
  let collectorMap = null;
  let collectorLoading = null;
  let collectorPlaces = null;
  let collectorDialog = null;
  function collectorState() {
    const visited = new Set(progressRows("visited_places").map(row => row.id));
    const stats = readJson("hg_groundhopper_stats_v1", {});
    const groundVisits = new Set(list(stats?.visited_groundhopper_places).map(row =>
      s(typeof row === "object" ? row?.placeId || row?.place_id || row?.id : row)).filter(Boolean));
    const places = dataRows("PLACES");
    return {places: places.length ? places : collectorPlaces || [], visited, groundVisits};
  }
  const COLLECTOR_FAVORITES_KEY = "hg_collector_favorites_v1";
  function collectorFavorites() {
    const raw=readJson(COLLECTOR_FAVORITES_KEY,[]);
    const valid=new Set(COLLECTORS.map(def=>def.id));
    return new Set((Array.isArray(raw)?raw:[]).filter(id=>typeof id==="string"&&valid.has(id)));
  }
  function toggleCollectorFavorite(id) {
    if(!COLLECTORS.some(def=>def.id===id))return false;
    const favorites=collectorFavorites();
    if(favorites.has(id))favorites.delete(id);else favorites.add(id);
    try {global.localStorage?.setItem(COLLECTOR_FAVORITES_KEY,JSON.stringify([...favorites]));return true;} catch {return false;}
  }
  function collectorProgress(rows) {
    return rows.reduce((n,row)=>n+Number(row.visited),0);
  }
  function collectorTarget(def, rows) { return Math.max(def.target || 0, rows.length); }
  function collectorCoverage(def, rows) {
    return def.target ? rows.length+" av "+def.target+" steder tilgjengelig i History Go" : "Pilotregister · "+rows.length+" steder";
  }
  function collectorCards(state, personal = false) {
    const favorites=collectorFavorites();
    return COLLECTORS.map(def => {
      const rows = collectorRows(def,state.places,state.visited,state.groundVisits);
      const done = collectorProgress(rows);
      const target = collectorTarget(def, rows);
      if (personal && !done) return "";
      const displayRows=personal?rows.filter(row=>row.visited):rows;
      const cover=displayRows.map(({place})=>s(place.cardImage||place.frontImage||place.image)).find(Boolean);
      const names=displayRows.slice(0,3).map(row=>row.place.name||row.place.id).join(" · ");
      const preview=names+(displayRows.length>3?" · +"+(displayRows.length-3):"");
      return `<button type="button" class="hg-collector-card" data-collector-id="${esc(def.id)}" data-collector-group="${esc(def.group)}" data-collector-done="${done}" data-collector-target="${target}" data-collector-favorite="${favorites.has(def.id)}"><span class="hg-collector-cover"><span class="hg-collector-icon" aria-hidden="true">${esc(def.icon)}</span>${cover?`<img src="${esc(cover)}" alt="" loading="lazy" decoding="async">`:""}</span><strong>${esc(def.label)}${favorites.has(def.id)?" ★":""}</strong><span>${personal ? done+" samlet" : done+" av "+target+" besøkt"}</span><small>${personal ? esc(preview) : esc(def.description)}</small>${personal ? "" : `<progress max="${target || 1}" value="${done}" aria-label="${esc(def.label)}: ${done} av ${target}"></progress><small>${esc(collectorCoverage(def,rows))}</small>`}</button>`;
    }).join("");
  }
  function removeCollectorMap() {
    if (collectorMap) { collectorMap.remove(); collectorMap = null; }
  }
  function drawCollectorMap(container, rows) {
    removeCollectorMap();
    const valid = rows.filter(({place:p})=>p.lat!=null && p.lon!=null && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lon)) && Math.abs(Number(p.lat))<=90 && Math.abs(Number(p.lon))<=180);
    if (!global.L || !valid.length) { container.hidden = true; return; }
    container.hidden = false;
    try {
      collectorMap = global.L.map(container,{scrollWheelZoom:false});
      global.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{attribution:"&copy; OpenStreetMap contributors",maxZoom:19}).addTo(collectorMap);
      valid.forEach(({place:p,visited})=>{
        const link=document.createElement("a");
        link.textContent=p.name || p.id;
        link.href="index.html?collectionPlace="+encodeURIComponent(p.id);
        global.L.circleMarker([Number(p.lat),Number(p.lon)],{radius:7,color:visited?"#21824e":"#666",fillOpacity:visited?0.9:0.45}).addTo(collectorMap).bindPopup(link);
      });
      collectorMap.fitBounds(valid.map(({place:p})=>[Number(p.lat),Number(p.lon)]),{padding:[24,24],maxZoom:12});
      collectorMap.invalidateSize();
    } catch { removeCollectorMap(); container.hidden=true; }
  }
  function favoriteMissingPlaces(state, favorites) {
    const byId=new Map();
    for(const def of COLLECTORS){
      if(!favorites.has(def.id))continue;
      const members=collectorRows(def,state.places,state.visited,state.groundVisits);
      const goal=collectorTarget(def,members);
      const completes=goal>0&&members.length===goal&&collectorProgress(members)===goal-1;
      for(const row of members){
        if(row.visited)continue;
        const id=row.place.id;
        if(!byId.has(id))byId.set(id,{place:row.place,visited:false,collections:[],collectionIds:[],completionIds:[]});
        const item=byId.get(id);
        item.collections.push(def.label);
        item.collectionIds.push(def.id);
        if(completes) item.completionIds.push(def.id);
      }
    }
    return [...byId.values()].sort((a,b)=>s(a.place.name||a.place.id).localeCompare(s(b.place.name||b.place.id),"nb"));
  }
  function validCoordinates(p){
    return p?.lat!=null&&p?.lon!=null&&s(p.lat)!==""&&s(p.lon)!==""&&Number.isFinite(Number(p.lat))&&Number.isFinite(Number(p.lon))&&Math.abs(Number(p.lat))<=90&&Math.abs(Number(p.lon))<=180;
  }
  function distanceKm(a,b){
    if(!validCoordinates(a)||!validCoordinates(b))return null;
    const rad=x=>Number(x)*Math.PI/180;
    const dLat=rad(b.lat)-rad(a.lat),dLon=rad(b.lon)-rad(a.lon);
    const h=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;
    return 6371*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
  }
  function ensureCollectorDialog(){
    if(!collectorDialog){
      collectorDialog=document.createElement("dialog");
      collectorDialog.className="hg-collector-dialog";
      collectorDialog.setAttribute("aria-labelledby","hgCollectorTitle");
      collectorDialog.addEventListener("close",removeCollectorMap);
      collectorDialog.addEventListener("click",navigateExplorePlace);
      document.body.append(collectorDialog);
    }
    return collectorDialog;
  }
  const EXPEDITION_KEY="hg_collector_expedition_v1";
  const EXPEDITION_LIMIT=12;
  function expeditionImpact(state, selected){
    const ids=new Set(selected);
    const affected=[];
    for(const def of COLLECTORS){
      const rows=collectorRows(def,state.places,state.visited,state.groundVisits);
      const gain=rows.filter(row=>!row.visited&&ids.has(row.place.id)).length;
      if(!gain)continue;
      const done=collectorProgress(rows),target=collectorTarget(def,rows);
      affected.push({id:def.id,label:def.label,done,gain,target,complete:target>0&&rows.length===target&&done+gain===target});
    }
    return affected.sort((a,b)=>Number(b.complete)-Number(a.complete)||b.gain-a.gain||a.label.localeCompare(b.label,"nb"));
  }
  function suggestExpedition(candidates, anchorId, radius, limit, selected, strategy){
    const anchor=candidates.find(row=>row.place.id===anchorId);
    if(!anchor||!validCoordinates(anchor.place)||!Number.isFinite(radius)||radius<=0||!Number.isInteger(limit)||limit<=0)return [];
    const blocked=new Set(selected);
    const available=candidates.filter(row=>!blocked.has(row.place.id)&&validCoordinates(row.place)).map(row=>({...row,distance:distanceKm(anchor.place,row.place)})).filter(row=>row.distance!==null&&row.distance<=radius);
    const result=[];
    const covered=new Set(candidates.filter(row=>blocked.has(row.place.id)).flatMap(row=>row.collectionIds));
    const take=row=>{result.push(row);blocked.add(row.place.id);row.collectionIds.forEach(id=>covered.add(id));};
    const start=available.find(row=>row.place.id===anchorId);
    if(start)take(start);
    const marginal=row=>row.collectionIds.filter(id=>!covered.has(id)).length;
    const compare=(a,b)=>{
      const alpha=()=>s(a.place.id).localeCompare(s(b.place.id),"nb");
      if(strategy==="distance")return a.distance-b.distance||b.collectionIds.length-a.collectionIds.length||alpha();
      if(strategy==="diversity")return marginal(b)-marginal(a)||b.collectionIds.length-a.collectionIds.length||a.distance-b.distance||alpha();
      return b.collectionIds.length-a.collectionIds.length||marginal(b)-marginal(a)||a.distance-b.distance||alpha();
    };
    while(result.length<limit){
      const remaining=available.filter(row=>!blocked.has(row.place.id)).sort(compare);
      if(!remaining.length)break;
      take(remaining[0]);
    }
    return result;
  }
  const ACTIVE_EXPEDITION_KEY="hg_active_collector_expedition_v1";
  const EXPEDITION_HISTORY_KEY="hg_collector_expedition_history_v1";
  function expeditionHistory(){
    const raw=readJson(EXPEDITION_HISTORY_KEY,[]);
    return Array.isArray(raw)?raw.filter(row=>row&&typeof row.id==="string"&&Array.isArray(row.stops)&&Array.isArray(row.affected)):[];
  }
  function archiveExpedition(session){
    if(!session?.finished)return true;
    const id=session.id||"legacy:"+session.startedAt+":"+session.ids.join(",");
    const history=expeditionHistory();
    if(history.some(row=>row.id===id))return true;
    const report={id,startedAt:session.startedAt,finishedAt:session.finishedAt,stops:session.finished.stops.map(row=>({id:row.id,name:s(row.place?.name||row.id),visited:Boolean(row.visited)})),affected:session.finished.affected.map(row=>({id:row.id,label:row.label,gain:row.gain,complete:Boolean(row.complete)}))};
    try{global.localStorage.setItem(EXPEDITION_HISTORY_KEY,JSON.stringify([...history,report]));return true;}catch{return false;}
  }
  const COLLECTOR_CAREER_LEVELS=[
    {label:"Nysgjerrig",min:0},{label:"Oppdager",min:1},{label:"Stedsutforsker",min:10},{label:"Samler",min:25},{label:"Erfaren samler",min:50},{label:"Stedskjenner",min:100},{label:"Mestersamler",min:250},{label:"Samlerlegende",min:500}
  ];
  const COLLECTOR_CAREER_MILESTONES=[
    {id:"first_place",label:"Første oppdagelse",icon:"🧭",metric:"places",target:1,unit:"unike besøkssteder"},
    {id:"ten_places",label:"Ti oppdagelser",icon:"🗺️",metric:"places",target:10,unit:"unike besøkssteder"},
    {id:"hundred_places",label:"Hundre oppdagelser",icon:"🌍",metric:"places",target:100,unit:"unike besøkssteder"},
    {id:"first_collection",label:"Første fullførte samling",icon:"🏆",metric:"collections",target:1,unit:"fullførte samlinger"},
    {id:"five_collections",label:"Fem samlinger",icon:"🏅",metric:"collections",target:5,unit:"fullførte samlinger"},
    {id:"ten_collections",label:"Ti samlinger",icon:"👑",metric:"collections",target:10,unit:"fullførte samlinger"},
    {id:"first_expedition",label:"Første gjennomførte ekspedisjon",icon:"🥾",metric:"fullTrips",target:1,unit:"helt gjennomførte ekspedisjoner"},
    {id:"five_expeditions",label:"Ekspedisjonsveteran",icon:"⛰️",metric:"fullTrips",target:5,unit:"helt gjennomførte ekspedisjoner"},
    {id:"ten_expedition_places",label:"På oppdagelsesreise",icon:"🎒",metric:"expeditionPlaces",target:10,unit:"unike besøkssteder i ekspedisjoner"}
  ];
  function collectorCareer(state,history){
    const uniquePlaces=new Set();
    let memberships=0,collections=0,started=0;
    for(const def of COLLECTORS){
      const rows=collectorRows(def,state.places,state.visited,state.groundVisits);
      const done=collectorProgress(rows),target=collectorTarget(def,rows);
      rows.filter(row=>row.visited).forEach(row=>uniquePlaces.add(row.place.id));
      memberships+=done;
      if(target>0&&done===target&&rows.length===target)collections++;
      else if(done>0)started++;
    }
    const distinctHistory=new Map(history.map(row=>[row.id,row]));
    const trips=[...distinctHistory.values()];
    const expeditionPlaces=new Set(trips.flatMap(row=>row.stops.filter(stop=>stop?.visited&&typeof stop.id==="string").map(stop=>stop.id)));
    const metrics={places:uniquePlaces.size,memberships,collections,started,fullTrips:trips.filter(row=>row.stops.length>0&&row.stops.every(stop=>stop?.visited)).length,expeditionPlaces:expeditionPlaces.size};
    const index=COLLECTOR_CAREER_LEVELS.reduce((n,level,i)=>metrics.places>=level.min?i:n,0);
    const milestones=COLLECTOR_CAREER_MILESTONES.map(def=>({...def,done:metrics[def.metric],earned:metrics[def.metric]>=def.target}));
    return {metrics,index,level:COLLECTOR_CAREER_LEVELS[index],next:COLLECTOR_CAREER_LEVELS[index+1]||null,milestones};
  }
  function openCollectorCareer(){
    const dialog=ensureCollectorDialog();
    removeCollectorMap();
    const state=collectorState();
    const archived=archiveExpedition(readActiveExpedition());
    const career=collectorCareer(state,expeditionHistory());
    const {metrics,level,next,index,milestones}=career;
    dialog.innerHTML=`<header class="hg-collector-heading"><div><h2 id="hgCollectorTitle">Min samlerkarriere</h2><p>Nivåer og milepæler utledet fra registrerte besøk, samlinger og ekspedisjonsdagboken. Dette er ikke nye merker i kortregisteret.</p></div><button type="button" class="collection-action" data-close-collector>Lukk ✕</button></header>${!archived?'<p role="status">Siste ekspedisjon er ikke arkivert ennå.</p>':""}${!state.places.length?'<p role="status">Stedsregisteret er ikke tilgjengelig. Besøksnivåer og samlingsmilepæler kan ikke beregnes.</p>':`<section data-career-level data-level="${index}" data-places="${metrics.places}"><h3>Nivå ${index} · ${esc(level.label)}</h3><p>${metrics.places} unike besøkssteder i samleruniverset</p>${next?`<progress value="${metrics.places-level.min}" max="${next.min-level.min}" aria-label="Fremdrift til neste samlernivå"></progress><p>${next.min-metrics.places} steder til ${esc(next.label)}</p>`:"<p>Høyeste samlernivå nådd.</p>"}</section>`}<p data-career-totals data-memberships="${metrics.memberships}" data-collections="${metrics.collections}" data-full-trips="${metrics.fullTrips}" data-expedition-places="${metrics.expeditionPlaces}">${state.places.length?`${metrics.memberships} besøkte medlemskap · ${metrics.collections} fullførte samlinger · `:""}${metrics.fullTrips} helt gjennomførte ekspedisjoner</p><h3>Karrieremilepæler</h3><div class="hg-collector-list">${milestones.filter(row=>state.places.length||["fullTrips","expeditionPlaces"].includes(row.metric)).map(row=>`<article class="hg-collector-place" data-career-milestone="${esc(row.id)}" data-earned="${row.earned}"><strong>${esc(row.icon)} ${esc(row.label)}</strong><span>${row.earned?"✓ Oppnådd":"Gjenstår"} · ${Math.min(row.done,row.target)} av ${row.target} ${esc(row.unit)}</span><progress value="${Math.min(row.done,row.target)}" max="${row.target}" aria-label="${esc(row.label)}"></progress></article>`).join("")}</div>`;
    dialog.querySelector("[data-close-collector]").addEventListener("click",()=>dialog.close());
    if(!dialog.open)dialog.showModal();
  }
  function openExpeditionHistory(){
    const dialog=ensureCollectorDialog();
    removeCollectorMap();
    const archived=archiveExpedition(readActiveExpedition());
    const history=expeditionHistory().slice().reverse();
    const visited=history.flatMap(row=>row.stops.filter(stop=>stop.visited));
    const uniquePlaces=new Set(visited.map(stop=>stop.id));
    const gain=row=>row.affected.reduce((n,item)=>n+Number(item.gain||0),0);
    const completions=row=>row.affected.filter(item=>item.complete).length;
    const totalGains=history.reduce((n,row)=>n+gain(row),0);
    const totalCompleted=history.reduce((n,row)=>n+completions(row),0);
    const record=Math.max(0,...history.map(row=>row.stops.filter(stop=>stop.visited).length));
    const recordGain=Math.max(0,...history.map(gain));
    const fullTrips=history.filter(row=>row.stops.length>0&&row.stops.every(stop=>stop.visited)).length;
    const date=value=>{const parsed=new Date(value);return Number.isFinite(parsed.getTime())?parsed.toLocaleString("nb-NO"):"Ukjent dato";};
    dialog.innerHTML=`<header class="hg-collector-heading"><div><h2 id="hgCollectorTitle">Ekspedisjonsdagbok</h2><p>Avsluttede turer og oppnådde resultater på denne enheten.</p></div><button type="button" class="collection-action" data-close-collector>Lukk ✕</button></header>${!archived?'<p role="status">Siste resultat er ikke arkivert. Frigjør lokal lagringsplass og prøv igjen.</p>':""}<section aria-label="Ekspedisjonsstatistikk"><p data-diary-totals data-trips="${history.length}" data-visited="${visited.length}" data-unique="${uniquePlaces.size}" data-gains="${totalGains}" data-completed="${totalCompleted}" data-full-trips="${fullTrips}">${history.length} avsluttede ekspedisjoner · ${fullTrips} med alle mål besøkt · ${uniquePlaces.size} unike besøkssteder · ${totalGains} medlemsgevinster · ${totalCompleted} registrerte samlingsfullføringer</p><p data-diary-record data-stops="${record}" data-gains="${recordGain}"><strong>Personlige rekorder:</strong> ${record} besøksmål og ${recordGain} medlemsgevinster på én tur</p></section><div class="hg-collector-list">${history.map((row,index)=>`<details class="hg-collector-place" data-diary-entry="${esc(row.id)}"><summary><strong>${esc(date(row.finishedAt))}</strong> · ${row.stops.filter(stop=>stop.visited).length} av ${row.stops.length} besøkt</summary><p>${gain(row)} medlemsgevinster · ${completions(row)} fullføringer</p><p>Start: ${esc(date(row.startedAt))}</p><h4>Besøksmål</h4>${row.stops.map(stop=>`<p>${stop.visited?"✓":"○"} ${esc(stop.name||stop.id)}</p>`).join("")}<h4>Samlingsresultater</h4>${row.affected.map(item=>`<p>${esc(item.label)} · +${item.gain}${item.complete?" · Fullført":""}</p>`).join("")}</details>`).join("")||"<p>Ingen avsluttede ekspedisjoner ennå.</p>"}</div>`;
    dialog.querySelector("[data-close-collector]").addEventListener("click",()=>dialog.close());
    if(!dialog.open)dialog.showModal();
  }
  function readActiveExpedition(){
    const raw=readJson(ACTIVE_EXPEDITION_KEY,null);
    if(!raw||!Array.isArray(raw.ids)||!Array.isArray(raw.baseline)||!raw.ids.length||raw.ids.length>EXPEDITION_LIMIT||raw.ids.some(id=>typeof id!=="string")||new Set(raw.ids).size!==raw.ids.length)return null;
    return raw;
  }
  function saveActiveExpedition(session){
    try{global.localStorage.setItem(ACTIVE_EXPEDITION_KEY,JSON.stringify(session));return true;}catch{return false;}
  }
  function beginExpedition(selected){
    const previous=readActiveExpedition();
    if(previous&&!previous.finished)return false;
    if(previous?.finished&&!archiveExpedition(previous))return false;
    const state=collectorState();
    const candidates=favoriteMissingPlaces(state,new Set(COLLECTORS.map(def=>def.id)));
    const available=new Set(candidates.map(row=>row.place.id));
    const ids=[...new Set(selected)].filter(id=>available.has(id)).slice(0,EXPEDITION_LIMIT);
    if(!ids.length)return false;
    const baseline=[];
    for(const def of COLLECTORS){
      const rows=collectorRows(def,state.places,state.visited,state.groundVisits);
      const missing=rows.filter(row=>!row.visited&&ids.includes(row.place.id)).map(row=>row.place.id);
      if(missing.length)baseline.push({id:def.id,done:collectorProgress(rows),target:collectorTarget(def,rows),available:rows.length,missing});
    }
    return saveActiveExpedition({id:global.crypto?.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2),ids,baseline,startedAt:new Date().toISOString()});
  }
  function activeExpeditionProgress(session,state){
    const visited=new Set();
    const affected=[];
    const places=new Map(state.places.map(place=>[place.id,place]));
    for(const base of session.baseline){
      if(!base||!Array.isArray(base.missing))continue;
      const def=COLLECTORS.find(item=>item.id===base.id);
      if(!def)continue;
      const rows=collectorRows(def,state.places,state.visited,state.groundVisits);
      const actual=new Set(rows.filter(row=>row.visited).map(row=>row.place.id));
      const earned=[...new Set(base.missing)].filter(id=>session.ids.includes(id)&&actual.has(id));
      earned.forEach(id=>visited.add(id));
      if(earned.length)affected.push({id:def.id,label:def.label,gain:earned.length,complete:base.target>0&&base.available===base.target&&base.done+earned.length===base.target&&collectorTarget(def,rows)===base.target&&collectorProgress(rows)===base.target});
    }
    const stops=session.ids.map(id=>({id,place:places.get(id),visited:visited.has(id)}));
    return {stops,affected,gains:affected.reduce((n,row)=>n+row.gain,0),completed:affected.filter(row=>row.complete).length};
  }
  function openActiveExpedition(){
    const dialog=ensureCollectorDialog();
    removeCollectorMap();
    dialog.innerHTML='<header class="hg-collector-heading"><div><h2 id="hgCollectorTitle">Aktiv samlerekspedisjon</h2><p>Fremdriften hentes fra de faktiske besøksregistrene. Å åpne et sted registrerer ikke et besøk.</p></div><button type="button" class="collection-action" data-close-collector>Lukk ✕</button></header><p data-active-message role="status"></p><section data-active-summary aria-live="polite"></section><div class="hg-collector-map" aria-label="Ekspedisjonskart"></div><div data-active-stops class="hg-collector-list"></div><button type="button" class="collection-action" data-active-refresh>Oppdater fremdrift</button><button type="button" class="collection-action" data-active-finish>Avslutt ekspedisjon</button><button type="button" class="collection-action" data-active-new>Til ekspedisjonsplanleggeren</button>';
    const summary=dialog.querySelector("[data-active-summary]"),stopList=dialog.querySelector("[data-active-stops]"),message=dialog.querySelector("[data-active-message]"),map=dialog.querySelector(".hg-collector-map"),finish=dialog.querySelector("[data-active-finish]"),refresh=dialog.querySelector("[data-active-refresh]");
    function render(){
      const session=readActiveExpedition();
      if(!session){summary.textContent="Ingen aktiv ekspedisjon. Velg besøksmål i planleggeren og start en tur.";stopList.innerHTML="";map.hidden=true;finish.disabled=true;refresh.disabled=true;return;}
      const state=collectorState();
      if(!state.places.length&&!session.finished){summary.textContent="Stedsregisteret er ikke tilgjengelig. Prøv å oppdatere.";finish.disabled=true;return;}
      const result=session.finished||activeExpeditionProgress(session,state);
      const done=result.stops.filter(row=>row.visited).length;
      const next=result.stops.find(row=>!row.visited&&row.place);
      summary.innerHTML=`<p><strong>${session.finished?"Avsluttet ekspedisjon":"Ekspedisjonsfremdrift"}</strong></p><p data-active-totals data-done="${done}" data-total="${result.stops.length}" data-gains="${result.gains}" data-completed="${result.completed}">${done} av ${result.stops.length} besøkt · ${result.affected.length} berørte samlinger · ${result.gains} medlemsgevinster · ${result.completed} fullførte samlinger</p><progress value="${done}" max="${result.stops.length}" aria-label="Ekspedisjonsfremdrift"></progress>${!session.finished&&next?`<p>Neste planlagte mål: <a data-active-next href="index.html?collectionPlace=${encodeURIComponent(next.id)}">${esc(next.place.name||next.id)}</a></p>`:""}${result.affected.map(row=>`<p data-active-impact="${esc(row.id)}" data-gain="${row.gain}" data-complete="${row.complete}">${esc(row.label)} · +${row.gain}${row.complete?" · Fullført":""}</p>`).join("")}`;
      stopList.innerHTML=result.stops.map(row=>`<div class="hg-collector-place" data-active-stop="${esc(row.id)}" data-visited="${row.visited}">${row.place?`<a href="index.html?collectionPlace=${encodeURIComponent(row.id)}"><strong>${esc(row.place.name||row.id)}</strong></a>`:`<strong>${esc(row.id)}</strong>`}<span>${row.visited?"✓ Besøkt":row.place?"Gjenstår":"Sted utilgjengelig"}</span></div>`).join("");
      drawCollectorMap(map,result.stops.filter(row=>row.place&&validCoordinates(row.place)));
      finish.disabled=Boolean(session.finished);
      refresh.disabled=Boolean(session.finished);
      finish.textContent=done===result.stops.length?"Avslutt og lagre resultat":"Avslutt med registrert fremdrift";
    }
    refresh.addEventListener("click",render);
    finish.addEventListener("click",()=>{
      const session=readActiveExpedition();
      if(!session||session.finished)return;
      const state=collectorState();
      if(!state.places.length)return;
      const result=activeExpeditionProgress(session,state);
      const finished={...session,finished:result,finishedAt:new Date().toISOString()};
      if(!saveActiveExpedition(finished)){message.textContent="Kunne ikke lagre resultatet.";return;}
      if(!archiveExpedition(finished))message.textContent="Resultatet er lagret, men dagboken kunne ikke oppdateres. Prøv å åpne dagboken igjen.";
      render();
    });
    dialog.querySelector("[data-active-new]").addEventListener("click",openExpedition);
    dialog.querySelector("[data-close-collector]").addEventListener("click",()=>dialog.close());
    if(!dialog.open)dialog.showModal();
    render();
  }
  function openExpedition(){
    const state=collectorState();
    const candidates=favoriteMissingPlaces(state,new Set(COLLECTORS.map(def=>def.id)));
    const byId=new Map(candidates.map(row=>[row.place.id,row]));
    const raw=readJson(EXPEDITION_KEY,[]);
    let selected=[...new Set(Array.isArray(raw)?raw.filter(id=>typeof id==="string"&&byId.has(id)):[])].slice(0,EXPEDITION_LIMIT);
    const dialog=ensureCollectorDialog();
    removeCollectorMap();
    dialog.innerHTML='<header class="hg-collector-heading"><div><h2 id="hgCollectorTitle">Samlerekspedisjon</h2><p>Planlegg opptil 12 gjenstående besøksmål og se forventet samlingsgevinst. Ingen besøk registreres ved planlegging.</p></div><button type="button" class="collection-action" data-close-collector aria-label="Lukk ekspedisjon">Lukk ✕</button></header><p data-expedition-save-status role="status"></p><section data-expedition-summary aria-live="polite"></section><div class="hg-collector-map" aria-label="Kart over valgte ekspedisjonsmål"></div><p class="muted">Kartet viser valgte steder, ikke en beregnet rute.</p><h3>Valgte besøksmål</h3><div data-expedition-selected class="hg-collector-list"></div><button type="button" class="collection-action" data-expedition-clear>Tøm ekspedisjon</button><button type="button" class="collection-action" data-expedition-start>Start ekspedisjon</button><button type="button" class="collection-action" data-expedition-resume>Åpne aktiv ekspedisjon eller siste resultat</button><h3>Automatisk ekspedisjonsforslag</h3><p>Velg et utgangspunkt. Forslagene ligger innenfor en radius i luftlinje, ikke en beregnet gangrute.</p><label class="hg-collection-search">Utgangspunkt<select data-expedition-anchor><option value="">Velg et sted</option></select></label><label class="hg-collection-search">Radius<select data-expedition-radius><option value="0.5">500 m</option><option value="1" selected>1 km</option><option value="3">3 km</option><option value="10">10 km</option></select></label><label class="hg-collection-search">Maks nye mål<select data-expedition-limit><option value="3">3</option><option value="5" selected>5</option><option value="8">8</option><option value="12">12</option></select></label><label class="hg-collection-search">Prioriter<select data-expedition-strategy><option value="gain">Flest medlemsgevinster</option><option value="diversity">Flest ulike samlinger</option><option value="distance">Nærmest utgangspunktet</option></select></label><button type="button" class="collection-action" data-expedition-suggest>Lag forslag</button><section data-expedition-preview aria-live="polite"></section><button type="button" class="collection-action" data-expedition-accept disabled>Legg til forslag</button><h3>Legg til besøksmål</h3><label class="hg-collection-search">Søk etter sted eller samling<input type="search" data-expedition-search placeholder="Finn besøksmål …"></label><p data-expedition-candidate-count aria-live="polite"></p><div data-expedition-candidates class="hg-collector-list"></div><button type="button" class="collection-action" data-expedition-more>Vis flere</button>';
    const search=dialog.querySelector("[data-expedition-search]");
    const candidateList=dialog.querySelector("[data-expedition-candidates]");
    const selectedList=dialog.querySelector("[data-expedition-selected]");
    const summary=dialog.querySelector("[data-expedition-summary]");
    const saveStatus=dialog.querySelector("[data-expedition-save-status]");
    const clear=dialog.querySelector("[data-expedition-clear]");
    const start=dialog.querySelector("[data-expedition-start]");
    const resume=dialog.querySelector("[data-expedition-resume]");
    start.addEventListener("click",()=>{
      if(beginExpedition(selected)){openActiveExpedition();return;}
      saveStatus.textContent="Kunne ikke starte. Kontroller gjenstående mål, aktiv ekspedisjon og ledig lokal lagringsplass.";
    });
    resume.addEventListener("click",openActiveExpedition);
    const more=dialog.querySelector("[data-expedition-more]");
    const map=dialog.querySelector(".hg-collector-map");
    let pageSize=30;
    const anchorSelect=dialog.querySelector("[data-expedition-anchor]");
    const radiusSelect=dialog.querySelector("[data-expedition-radius]");
    const limitSelect=dialog.querySelector("[data-expedition-limit]");
    const strategySelect=dialog.querySelector("[data-expedition-strategy]");
    const preview=dialog.querySelector("[data-expedition-preview]");
    const accept=dialog.querySelector("[data-expedition-accept]");
    let proposal=[];
    anchorSelect.insertAdjacentHTML("beforeend",candidates.filter(row=>validCoordinates(row.place)).map(row=>`<option value="${esc(row.place.id)}">${esc(row.place.name||row.place.id)}</option>`).join(""));
    function resetProposal(){
      proposal=[];
      preview.innerHTML="";
      accept.disabled=true;
    }
    for(const control of [anchorSelect,radiusSelect,limitSelect,strategySelect])control.addEventListener("change",resetProposal);
    dialog.querySelector("[data-expedition-suggest]").addEventListener("click",()=>{
      resetProposal();
      if(!anchorSelect.value){preview.textContent="Velg et utgangspunkt først.";return;}
      const capacity=EXPEDITION_LIMIT-selected.length;
      if(capacity<=0){preview.textContent="Ekspedisjonen har allerede 12 besøksmål.";return;}
      proposal=suggestExpedition(candidates,anchorSelect.value,Number(radiusSelect.value),Math.min(capacity,Number(limitSelect.value)),selected,strategySelect.value);
      if(!proposal.length){preview.textContent="Ingen nye besøksmål innenfor valgt radius.";return;}
      const combined=[...selected,...proposal.map(row=>row.place.id)];
      const affected=expeditionImpact(state,combined);
      const gains=affected.reduce((n,row)=>n+row.gain,0);
      preview.innerHTML=`<p><strong>Forslag: ${proposal.length} nye mål</strong> · samlet ekspedisjon: ${affected.length} samlinger, ${gains} medlemsgevinster, ${affected.filter(row=>row.complete).length} mulige fullføringer.</p>${proposal.map(row=>`<p data-expedition-proposal="${esc(row.place.id)}" data-distance-km="${row.distance}" data-memberships="${row.collectionIds.length}">${esc(row.place.name||row.place.id)} · ${row.distance.toLocaleString("nb",{maximumFractionDigits:2})} km fra utgangspunktet · ${row.collectionIds.length} samlinger</p>`).join("")}`;
      accept.disabled=false;
    });
    accept.addEventListener("click",()=>{
      if(!proposal.length)return;
      selected=[...new Set([...selected,...proposal.map(row=>row.place.id)])].slice(0,EXPEDITION_LIMIT);
      resetProposal();persist();render();
    });
    const normalize=value=>s(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("nb");
    function persist(){
      try{global.localStorage.setItem(EXPEDITION_KEY,JSON.stringify(selected));saveStatus.textContent="Ekspedisjonen er lagret på denne enheten.";}
      catch{saveStatus.textContent="Ekspedisjonen kunne ikke lagres. Den kan fortsatt redigeres her.";}
    }
    function renderCandidates(){
      const query=normalize(search.value);
      const rows=candidates.filter(row=>!selected.includes(row.place.id)&&(!query||normalize([row.place.name,row.place.id,...row.collections].join(" ")).includes(query))).sort((a,b)=>b.collectionIds.length-a.collectionIds.length||s(a.place.name||a.place.id).localeCompare(s(b.place.name||b.place.id),"nb"));
      candidateList.innerHTML=rows.slice(0,pageSize).map(row=>`<div class="hg-collector-place"><a href="index.html?collectionPlace=${encodeURIComponent(row.place.id)}"><strong>${esc(row.place.name||row.place.id)}</strong></a><span>${row.collectionIds.length} samlinger · ${esc(row.collections.join(" · "))}</span><button type="button" class="collection-action" data-expedition-add="${esc(row.place.id)}" ${selected.length>=EXPEDITION_LIMIT?"disabled":""}>Legg til</button></div>`).join("")||"<p>Ingen flere steder i dette utvalget.</p>";
      dialog.querySelector("[data-expedition-candidate-count]").textContent=Math.min(pageSize,rows.length)+" av "+rows.length+" tilgjengelige besøksmål";
      more.hidden=rows.length<=pageSize;
    }
    function render(){
      const affected=expeditionImpact(state,selected);
      const gains=affected.reduce((n,row)=>n+row.gain,0),completed=affected.filter(row=>row.complete).length;
      summary.innerHTML=`<p><strong>Forventet samlingsgevinst</strong></p><p data-expedition-totals data-stops="${selected.length}" data-affected="${affected.length}" data-gains="${gains}" data-completed="${completed}">${selected.length} besøksmål · ${affected.length} berørte samlinger · ${gains} samlingsmedlemskap · ${completed} mulige fullføringer</p>${affected.map(row=>`<p data-expedition-impact="${esc(row.id)}" data-gain="${row.gain}" data-complete="${row.complete}">${esc(row.label)}: ${row.done} → ${row.done+row.gain} av ${row.target}${row.complete?" · Kan fullføres":""}</p>`).join("")}`;
      selectedList.innerHTML=selected.map((id,index)=>{const row=byId.get(id);return `<div class="hg-collector-place" data-expedition-stop="${esc(id)}"><a href="index.html?collectionPlace=${encodeURIComponent(id)}"><strong>${index+1}. ${esc(row.place.name||id)}</strong></a><button type="button" class="collection-action" data-expedition-remove="${esc(id)}">Fjern</button></div>`;}).join("")||"<p>Ingen valgte besøksmål ennå.</p>";
      clear.disabled=!selected.length;
      const active=readActiveExpedition();
      start.disabled=!selected.length||Boolean(active&&!active.finished);
      resume.disabled=!active;
      drawCollectorMap(map,selected.map(id=>byId.get(id)).filter(row=>validCoordinates(row.place)));
      renderCandidates();
    }
    search.addEventListener("input",()=>{pageSize=30;renderCandidates();});
    more.addEventListener("click",()=>{pageSize+=30;renderCandidates();});
    candidateList.addEventListener("click",event=>{
      const button=event.target instanceof Element?event.target.closest("[data-expedition-add]"):null;
      const id=button?.dataset.expeditionAdd;
      if(!id||!byId.has(id)||selected.includes(id)||selected.length>=EXPEDITION_LIMIT)return;
      selected.push(id);resetProposal();persist();render();
    });
    selectedList.addEventListener("click",event=>{
      const button=event.target instanceof Element?event.target.closest("[data-expedition-remove]"):null;
      if(!button)return;
      selected=selected.filter(id=>id!==button.dataset.expeditionRemove);resetProposal();persist();render();
    });
    clear.addEventListener("click",()=>{selected=[];resetProposal();persist();render();});
    dialog.querySelector("[data-close-collector]").addEventListener("click",()=>dialog.close());
    if(!dialog.open)dialog.showModal();
    render();
  }
  function openFavoriteMap(allCollections=false){
    const state=collectorState();
    const favorites=allCollections?new Set(COLLECTORS.map(def=>def.id)):collectorFavorites();
    const rows=favoriteMissingPlaces(state,favorites);
    const mapped=rows.filter(row=>validCoordinates(row.place));
    const dialog=ensureCollectorDialog();
    removeCollectorMap();
    dialog.innerHTML=`<header class="hg-collector-heading"><div><h2 id="hgCollectorTitle">${allCollections?"Samlerintelligens":"★ Favorittkart"}</h2><p data-favorite-result-count aria-live="polite"></p></div><button type="button" class="collection-action" data-close-collector aria-label="Lukk favorittkart">Lukk ✕</button></header><div class="hg-collector-map" aria-label="Kart over gjenstående favorittsteder"></div><p class="muted" data-favorite-map-count></p><label class="hg-collection-search">Prioriter besøksmål<select data-favorite-priority><option value="name">Navn (A–Å)</option><option value="impact">Flest samlinger per besøk</option><option value="completion">Flest mulige fullføringer</option><option value="distance">Kortest luftlinjeavstand</option></select></label><label><input type="checkbox" data-favorite-multiple ${allCollections?"checked":""}> Bare mål som gir fremdrift i flere samlinger</label><button type="button" class="collection-action" data-favorite-distance>Sorter etter avstand fra meg</button><p data-favorite-distance-status role="status"></p><div data-collector-list class="hg-collector-list"></div>`;
    const target=dialog.querySelector("[data-collector-list]");
    const distanceButton=dialog.querySelector("[data-favorite-distance]");
    const status=dialog.querySelector("[data-favorite-distance-status]");
    let origin=null;
    const priority=dialog.querySelector("[data-favorite-priority]");
    const multiple=dialog.querySelector("[data-favorite-multiple]");
    const map=dialog.querySelector(".hg-collector-map");
    priority.value=allCollections?"impact":"name";
    function render(redraw=false){
      const ranked=rows.filter(row=>!multiple.checked||row.collectionIds.length>1).map(row=>({...row,distance:origin?distanceKm(origin,row.place):null}));
      const alpha=(a,b)=>s(a.place.name||a.place.id).localeCompare(s(b.place.name||b.place.id),"nb")||s(a.place.id).localeCompare(s(b.place.id),"nb");
      const impact=(a,b)=>b.collectionIds.length-a.collectionIds.length;
      const completion=(a,b)=>b.completionIds.length-a.completionIds.length;
      ranked.sort((a,b)=>priority.value==="impact"?impact(a,b)||completion(a,b)||alpha(a,b):priority.value==="completion"?completion(a,b)||impact(a,b)||alpha(a,b):priority.value==="distance"&&origin?(a.distance??Infinity)-(b.distance??Infinity)||alpha(a,b):alpha(a,b));
      const visibleMapped=ranked.filter(row=>validCoordinates(row.place));
      dialog.querySelector("[data-favorite-result-count]").textContent=ranked.length+" besøksmål · "+favorites.size+" "+(allCollections?"samlinger":"favorittsamlinger");
      dialog.querySelector("[data-favorite-map-count]").textContent=visibleMapped.length+" steder på kartet";
      if(redraw)drawCollectorMap(map,visibleMapped);
      target.innerHTML=ranked.map(row=>`<a class="hg-collector-place" data-favorite-place="${esc(row.place.id)}" data-collection-impact="${row.collectionIds.length}" data-collection-completions="${row.completionIds.length}" href="index.html?collectionPlace=${encodeURIComponent(row.place.id)}"><strong>${esc(row.place.name||row.place.id)}</strong><span>${esc(row.collections.join(" · "))}</span><span>${row.collectionIds.length} ${row.collectionIds.length===1?"samling":"samlinger"} får fremdrift${row.completionIds.length?" · "+row.completionIds.length+" kan fullføres":""}</span>${row.distance!==null?`<span data-favorite-distance-km="${row.distance}">${row.distance.toLocaleString("nb",{maximumFractionDigits:1})} km i luftlinje</span>`:origin?"<span>Avstand ukjent</span>":""}</a>`).join("")||"<p>Ingen gjenstående registrerte steder i dette utvalget.</p>";
    }
    priority.addEventListener("change",()=>{if(priority.value==="distance"&&!origin){status.textContent="Velg avstand fra meg for å hente posisjon."; }render();});
    multiple.addEventListener("change",()=>render(true));
    distanceButton.disabled=!mapped.length;
    distanceButton.addEventListener("click",()=>{
      if(!global.navigator?.geolocation){status.textContent="Posisjon er ikke tilgjengelig i denne nettleseren.";return;}
      distanceButton.disabled=true;
      status.textContent="Henter posisjon …";
      const active=()=>dialog.open&&dialog.contains(distanceButton);
      const fail=()=>{if(active()){distanceButton.disabled=false;status.textContent="Kunne ikke hente posisjon. Kartet og listen kan fortsatt brukes.";}};
      try{
        global.navigator.geolocation.getCurrentPosition(position=>{
          if(!active())return;
          const point={lat:position.coords.latitude,lon:position.coords.longitude};
          if(!validCoordinates(point)){fail();return;}
          origin=point;
          priority.value="distance";
          render();
          distanceButton.disabled=false;
          status.textContent="Sortert etter luftlinjeavstand, ikke reisevei. Posisjonen lagres ikke.";
        },fail,{enableHighAccuracy:false,timeout:10000,maximumAge:0});
      }catch{fail();}
    });
    dialog.querySelector("[data-close-collector]").addEventListener("click",()=>dialog.close());
    if(!dialog.open)dialog.showModal();
    render(true);
  }
  function collectorSnlLink(id) {
    const href=global.HGPlaceSnlLinks?.get(id);
    return href ? `<a class="hg-collector-snl" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Les på Store norske leksikon ↗</a>` : "";
  }
  function collectorPlaceHtml(p, visited) {
    const snl=collectorSnlLink(p.id);
    const content=`<strong>${esc(p.name||p.id)}</strong><span>${visited?"✓ Besøkt":"Ikke besøkt"} · Åpne sted →</span>`;
    const href=`index.html?collectionPlace=${encodeURIComponent(p.id)}`;
    return snl
      ? `<div class="hg-collector-place"><a class="hg-collector-place-main" href="${href}">${content}</a>${snl}</div>`
      : `<a class="hg-collector-place" href="${href}">${content}</a>`;
  }
  function openCollector(def, personal = false) {
    const state=collectorState();
    const rows=collectorRows(def,state.places,state.visited,state.groundVisits);
    const done=collectorProgress(rows);
    const goal=collectorTarget(def,rows);
    const available = new Set(rows.map(row=>row.place.id));
    const pending=personal ? [] : (def.pendingEntries || []).filter(entry=>!available.has(entry.id));
    ensureCollectorDialog();
    removeCollectorMap();
    collectorDialog.innerHTML=`<header class="hg-collector-heading"><div><h2 id="hgCollectorTitle">${esc(def.icon)} ${esc(def.label)}</h2><p>${personal ? done+(done===1?" sted i din samling":" steder i din samling") : esc(def.description)+" · "+done+" av "+goal+" steder besøkt · "+esc(collectorCoverage(def,rows))}</p></div><button type="button" class="collection-action" data-close-collector aria-label="Lukk samling">Lukk ✕</button></header><button type="button" class="collection-action" data-toggle-collector-favorite aria-pressed="false"></button><p data-collector-favorite-status role="status"></p><progress value="${done}" max="${goal||1}" aria-label="Besøksfremdrift"></progress><div class="hg-collector-map" aria-label="Samlingskart"></div><p class="muted">Grønt: besøkt · Grått: ikke besøkt. Listen viser alle registrerte medlemmer.</p><div class="hg-collector-filters" role="group" aria-label="Filtrer steder"><button type="button" data-collector-filter="all" aria-pressed="true">Alle (${goal})</button><button type="button" data-collector-filter="visited" aria-pressed="false">Besøkte (${done})</button><button type="button" data-collector-filter="missing" aria-pressed="false">Gjenstår (${goal-done})</button></div><div data-collector-list class="hg-collector-list"></div>`;
    if(personal){
      collectorDialog.querySelector("progress")?.remove();
      collectorDialog.querySelector(".hg-collector-filters")?.remove();
      const legend=collectorDialog.querySelector(".muted");
      if(legend) legend.textContent="Kart og liste viser bare dine besøkte steder.";
    }
    const favoriteButton=collectorDialog.querySelector("[data-toggle-collector-favorite]");
    const favoriteStatus=collectorDialog.querySelector("[data-collector-favorite-status]");
    function updateFavoriteButton(){
      const selected=collectorFavorites().has(def.id);
      favoriteButton.setAttribute("aria-pressed",String(selected));
      favoriteButton.textContent=selected?"★ Fjern favoritt":"☆ Legg til favoritt";
    }
    updateFavoriteButton();
    favoriteButton.addEventListener("click",()=>{
      if(!toggleCollectorFavorite(def.id)){favoriteStatus.textContent="Favoritten kunne ikke lagres.";return;}
      updateFavoriteButton();
      favoriteStatus.textContent=collectorFavorites().has(def.id)?"Samlingen er lagt til i favorittene.":"Samlingen er fjernet fra favorittene.";
      renderExploreDirectory();
      renderThemedCollectors();
    });
    const target=collectorDialog.querySelector("[data-collector-list]");
    const map=collectorDialog.querySelector(".hg-collector-map");
    function filter(mode) {
      const visible=rows.filter(row=>mode==="all" || (mode==="visited" ? row.visited : !row.visited));
      const unavailable=mode==="visited" ? [] : pending;
      target.innerHTML=visible.map(({place:p,visited})=>collectorPlaceHtml(p,visited)).join("") + unavailable.map(entry=>`<article class="hg-collector-place"><strong>${esc(entry.name)}</strong><span>${esc(entry.municipality)} · ${esc(entry.county)}</span><span>Ikke lagt inn i History Go ennå</span>${collectorSnlLink(entry.id) || `<a href="${esc(entry.source)}" target="_blank" rel="noopener noreferrer">Les fagkilden ↗</a>`}</article>`).join("");
      if(!target.innerHTML) target.innerHTML="<p>Ingen steder i dette utvalget.</p>";
      collectorDialog.querySelectorAll("[data-collector-filter]").forEach(btn=>btn.setAttribute("aria-pressed",String(btn.dataset.collectorFilter===mode)));
      drawCollectorMap(map,visible);
    }
    if (!personal && def.source) { const link=document.createElement("a"); link.href=def.source; link.textContent="Kilde til samlingsmålet: Riksantikvaren"; link.target="_blank"; link.rel="noopener noreferrer"; collectorDialog.append(link); }
    collectorDialog.querySelector("[data-close-collector]").addEventListener("click",()=>collectorDialog.close());
    collectorDialog.querySelectorAll("[data-collector-filter]").forEach(btn=>btn.addEventListener("click",()=>filter(btn.dataset.collectorFilter)));
    if (!collectorDialog.open) collectorDialog.showModal();
    filter(personal ? "visited" : "all");
  }
  function renderThemedCollectors() {
    const state=collectorState();
    const ready=state.places.length>0;
    for (const panelId of ["oversikt","samling"]) {
      const panel=document.querySelector('[data-panel="'+panelId+'"]');
      if (!panel) continue;
      let section=panel.querySelector("[data-themed-collectors]");
      if (!section) {
        section=document.createElement("section");
        section.className="profile-section hg-themed-collectors";
        section.setAttribute("data-themed-collectors","1");
        section.innerHTML='<div class="section-head"><h2>Mine stedssamlinger</h2><a class="link-small" href="index.html?exploreCollections=1">Utforsk alle samlinger →</a></div><div class="hg-collector-grid" data-collector-grid></div>';
        const anchor=panel.querySelector(panelId==="oversikt"?"[data-personal-collection-hero]":"[data-collection-overview]");
        if(anchor) anchor.after(section); else panel.prepend(section);
        section.addEventListener("error",hideBrokenCollectorCover,true);
        section.addEventListener("click",event=>{
          const button=event.target instanceof Element ? event.target.closest("[data-collector-id]") : null;
          const def=COLLECTORS.find(item=>item.id===button?.getAttribute("data-collector-id"));
          if(def) openCollector(def,true);
        });
      }
      const grid=section.querySelector("[data-collector-grid]");
      const html=ready?(collectorCards(state,true)||'<p class="muted">Ingen samlede steder ennå. Finn din første samling i Utforsk.</p>'):'<p class="muted">'+(collectorPlaces===null?"Henter registrerte steder …":"Stedsregisteret er ikke tilgjengelig akkurat nå.")+'</p>';
      if(grid && collectorRendered.get(grid)!==html){grid.innerHTML=html;collectorRendered.set(grid,html);}
    }
    if(!ready && !collectorLoading && collectorPlaces===null && global.DataHub?.loadPlacesBase){
      collectorLoading=Promise.resolve().then(()=>global.DataHub.loadPlacesBase()).then(rows=>{collectorPlaces=Array.isArray(rows)?rows:[];},()=>{collectorPlaces=[];}).finally(()=>{renderThemedCollectors();renderProfileCollectorActions();});
    }
  }

  let directory = null;
  let directoryGroup = "all";

  // Editorial reading collection: deliberately separate from physical visit collectors.
  const PARADISAVISA_BASE = "https://paradispartiet.github.io/Paradisavisa/";
  const PARADISAVISA_FALLBACK = [
  {
    "title": "Tap av persepsjoner",
    "url": "artikler/2026-12-31-tap-av-persepsjoner.html"
  },
  {
    "title": "Monopoliserte sosiale rom",
    "url": "artikler/2026-12-31-monopoliserte-sosiale-rom.html"
  },
  {
    "title": "Kjedsomhetens forsvinning",
    "url": "artikler/2026-12-30-kjedsomhetens-forsvinning.html"
  },
  {
    "title": "Musikk som følelsesmessig stabilisator",
    "url": "artikler/2026-12-30-musikk-som-folelsesmessig-stabilisator.html"
  },
  {
    "title": "Monokultur og amerikanisering",
    "url": "artikler/2026-12-30-monokultur-og-amerikanisering.html"
  },
  {
    "title": "Meritokratiets dom",
    "url": "artikler/2026-12-30-meritokratiets-dom.html"
  },
  {
    "title": "Det historieløse individet",
    "url": "artikler/2026-12-28-det-historielose-individet.html"
  },
  {
    "title": "Tingenes sosiale kapasitet",
    "url": "artikler/2026-12-28-tingenes-sosiale-kapasitet.html"
  },
  {
    "title": "Kapitalismen og familien",
    "url": "artikler/2026-12-28-kapitalismen-og-familien.html"
  },
  {
    "title": "Tvunget inn i konsumerismen",
    "url": "artikler/2026-12-27-tvunget-inn-i-konsumerismen.html"
  },
  {
    "title": "Hva skjer med kroppen når kjøttet forsvinner?",
    "url": "artikler/2026-12-27-hva-skjer-med-kroppen-nar-kjottet-forsvinner.html"
  },
  {
    "title": "Det standardiserte livet",
    "url": "artikler/2026-12-27-det-standardiserte-livet.html"
  },
  {
    "title": "Når kunnskapen blir underholdning",
    "url": "artikler/2026-12-26-nar-kunnskapen-blir-underholdning.html"
  },
  {
    "title": "Hvem bestemmer rytmen i livet ditt?",
    "url": "artikler/2026-12-26-hvem-bestemmer-rytmen-i-livet-ditt.html"
  },
  {
    "title": "Overflodens fattigdom",
    "url": "artikler/2026-12-22-overflodens-fattigdom.html"
  },
  {
    "title": "Byen under tak",
    "url": "artikler/2026-12-27-byen-under-tak.html"
  },
  {
    "title": "Byen som butikk",
    "url": "artikler/2026-12-28-byen-som-butikk.html"
  },
  {
    "title": "Da natten forsvant",
    "url": "artikler/2026-12-28-da-natten-forsvant.html"
  }
];
  function mergeParadisavisaArticles(feed, fallback = PARADISAVISA_FALLBACK) {
    const items = new Map();
    for (const row of [...(Array.isArray(feed) ? feed : []), ...fallback]) {
      const title = s(row?.title), path = s(row?.url);
      if (!title || !/^artikler\/[a-zA-Z0-9_-]+\.html$/.test(path) || items.has(path)) continue;
      items.set(path, { title, url: PARADISAVISA_BASE + path });
    }
    return [...items.values()];
  }
  let readingArticles = mergeParadisavisaArticles([]);
  let readingRefresh = null;
  function refreshParadisavisaArticles() {
    if (readingRefresh || typeof global.fetch !== "function") return;
    readingRefresh = global.fetch(PARADISAVISA_BASE + "Forskningshjul.json", {credentials:"omit", cache:"no-cache"})
      .then(response => { if (!response.ok) throw new Error("Article feed unavailable"); return response.json(); })
      .then(feed => { if (Array.isArray(feed)) readingArticles = mergeParadisavisaArticles(feed); })
      .catch(() => { /* Keep last verified article links if the publisher is unavailable. */ })
      .finally(() => { readingRefresh = null; renderExploreDirectory(); });
  }
  function renderParadisavisaCollection(query, status, favoritesOnly) {
    const section = directory?.querySelector("[data-paradisavisa-collection]");
    if (!section) return;
    const normalize = value => s(value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("nb");
    const matching = readingArticles.filter(row => !query || normalize("Paradisavisa Lesesamling "+row.title).includes(query));
    section.hidden = (directoryGroup !== "all" && directoryGroup !== "kultur") || status !== "all" || favoritesOnly || !matching.length;
    const summary=section.querySelector("summary");
    const list=section.querySelector("[data-paradisavisa-articles]");
    summary.textContent = "Paradisavisa – lesesamling · " + matching.length + " artikler";
    const html=matching.map(row => '<li><a href="'+esc(row.url)+'" target="_blank" rel="noopener noreferrer">'+esc(row.title)+'</a></li>').join("");
    if (collectorRendered.get(list)!==html) { list.innerHTML=html; collectorRendered.set(list,html); }
  }

  function hideBrokenCollectorCover(event) {
    if(event.target instanceof HTMLImageElement && event.target.closest(".hg-collector-cover"))event.target.remove();
  }
  function navigateExplorePlace(event) {
    if(!directory?.open || !global.HGAppRouter?.navigate || !(event.target instanceof Element))return;
    const link=event.target.closest('a[href^="index.html?collectionPlace="]');
    if(!link)return;
    const id=new URLSearchParams(link.getAttribute("href")?.split("?")[1]||"").get("collectionPlace");
    if(!id)return;
    event.preventDefault();
    collectorDialog?.close();
    directory.close();
    const toggle=document.getElementById("nearbyExploreToggle");
    if(toggle?.getAttribute("aria-expanded")==="true")toggle.click();
    global.HGAppRouter.navigate("#/place/"+encodeURIComponent(id));
  }
  function renderExploreDirectory() {
    if (!directory?.open) return;
    const grid=directory.querySelector("[data-explore-collector-grid]");
    if (!grid) return;
    const state=collectorState();
    const html=state.places.length?collectorCards(state):collectorPlaces===null?'<p role="status">Henter samlinger og steder …</p>':'<p role="status">Stedsregisteret er ikke tilgjengelig akkurat nå. <button type="button" data-retry-collections>Prøv igjen</button></p>';
    if(collectorRendered.get(grid)!==html){grid.innerHTML=html;collectorRendered.set(grid,html);}
    const search=directory.querySelector("input");
    const query=s(search?.value).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("nb");
    const status=directory.querySelector("[data-directory-progress]")?.value || "all";
    const sort=directory.querySelector("[data-directory-sort]")?.value || "default";
    const favoritesOnly=Boolean(directory.querySelector("[data-directory-favorites]")?.checked);
    renderParadisavisaCollection(query, status, favoritesOnly);
    let count=0;
    const cards=Array.from(grid.querySelectorAll("[data-collector-id]")).filter(node=>node instanceof HTMLElement);
    const favorites=collectorFavorites();
    const personal=directory.querySelector("[data-directory-personal]");
    if(personal){
      const records=cards.map(node=>{
        const def=COLLECTORS.find(item=>item.id===node.dataset.collectorId);
        const done=Number(node.dataset.collectorDone),target=Number(node.dataset.collectorTarget);
        return {def,done,target,remaining:target-done};
      }).filter(row=>row.def);
      const started=records.filter(row=>row.done>0&&row.remaining>0);
      const complete=records.filter(row=>row.target>0&&row.remaining<=0);
      const next=started.filter(row=>collectorRows(row.def,state.places,state.visited,state.groundVisits).length===row.target).sort((a,b)=>a.remaining-b.remaining || b.done/b.target-a.done/a.target || a.def.label.localeCompare(b.def.label,"nb")).slice(0,3);
      const summary=state.places.length? `<p><strong>Din samlingsoversikt</strong> · ${favorites.size} favoritter · ${started.length} påbegynte · ${complete.length} fullførte</p><p><strong>Nærmest fullføring</strong></p>${next.length?next.map(row=>`<button type="button" class="collection-action" data-recommend-collector="${esc(row.def.id)}">${esc(row.def.label)} · ${row.remaining} gjenstår</button>`).join(" "):'<p>Ingen påbegynte samlinger med alle mål tilgjengelige ennå.</p>'}`:"";
      if(collectorRendered.get(personal)!==summary){personal.innerHTML=summary;collectorRendered.set(personal,summary);}
    }
    const order=new Map(COLLECTORS.map((def,index)=>[def.id,index]));
    const ratio=node=>Number(node.dataset.collectorTarget)>0?Number(node.dataset.collectorDone)/Number(node.dataset.collectorTarget):0;
    for(const node of cards){
      const content=s(node.textContent).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("nb");
      const done=Number(node.dataset.collectorDone);
      const target=Number(node.dataset.collectorTarget);
      const complete=target>0 && done>=target;
      const statusMatch=status==="all" || (status==="started" && done>0 && !complete) || (status==="unstarted" && done===0) || (status==="complete" && complete);
      node.hidden=(directoryGroup!=="all" && node.dataset.collectorGroup!==directoryGroup)||(Boolean(query)&&!content.includes(query))||!statusMatch||(favoritesOnly&&!favorites.has(node.dataset.collectorId));
      if(!node.hidden) count++;
    }
    const alphabetical=(a,b)=>s(a.querySelector("strong")?.textContent).localeCompare(s(b.querySelector("strong")?.textContent),"nb");
    const original=(a,b)=>(order.get(a.dataset.collectorId)??0)-(order.get(b.dataset.collectorId)??0);
    cards.sort((a,b)=>sort==="name"?alphabetical(a,b)||original(a,b):sort==="progress"?ratio(b)-ratio(a)||alphabetical(a,b)||original(a,b):sort==="size"?Number(b.dataset.collectorTarget)-Number(a.dataset.collectorTarget)||alphabetical(a,b)||original(a,b):original(a,b));
    if(cards.some((node,index)=>grid.children[index]!==node)) for(const node of cards) grid.append(node);
    const result=directory.querySelector("[data-explore-collector-count]");
    if(result)result.textContent=state.places.length?(count?count+" av "+COLLECTORS.length+" samlinger":"Ingen samlinger i dette utvalget"):"";
    directory.querySelectorAll("[data-directory-group]").forEach(button=>button.setAttribute("aria-pressed",String(button.getAttribute("data-directory-group")===directoryGroup)));
  }
  function openExploreDirectory() {
    if(!directory){
      directory=document.createElement("dialog");
      directory.className="hg-collector-dialog hg-explore-directory";
      directory.setAttribute("aria-labelledby","hgExploreCollectionsTitle");
      directory.innerHTML='<header class="hg-collector-heading"><div><span class="hg-collection-eyebrow">Utforsk History Go</span><h2 id="hgExploreCollectionsTitle">Samlinger</h2><p>Oppdag steder med et felles tema. Velg en samling og finn ditt neste mål.</p></div><button type="button" class="hg-collection-close" data-close-directory aria-label="Lukk samlingsbiblioteket">Lukk ✕</button></header><label class="hg-collection-search">Finn en samling<input type="search" placeholder="Stavkirker, stadioner, museer …"></label><div class="hg-directory-groups" role="group" aria-label="Filtrer samlinger etter tema"></div><label class="hg-collection-search">Besøksprogresjon<select data-directory-progress><option value="all">Alle samlinger</option><option value="started">Påbegynt</option><option value="unstarted">Ikke påbegynt</option><option value="complete">Fullført</option></select></label><label class="hg-collection-search">Sorter etter<select data-directory-sort><option value="default">Opprinnelig rekkefølge</option><option value="name">Navn (A–Å)</option><option value="progress">Mest fullført</option><option value="size">Flest steder</option></select></label><label><input type="checkbox" data-directory-favorites> Bare favoritter</label><section data-directory-personal aria-label="Din samlingsoversikt"></section><button type="button" class="collection-action" data-open-favorite-map>★ Favorittkart – gjenstående steder</button><button type="button" class="collection-action" data-open-collector-intelligence>Samlerintelligens – ett besøk, flere samlinger</button><button type="button" class="collection-action" data-open-expedition>Samlerekspedisjon – planlegg flere besøksmål</button><button type="button" class="collection-action" data-open-active-expedition>Aktiv ekspedisjon – følg fremdriften</button><button type="button" class="collection-action" data-open-expedition-history>Ekspedisjonsdagbok – historikk og rekorder</button><button type="button" class="collection-action" data-open-collector-career>Min samlerkarriere – nivåer og milepæler</button><details class="hg-collector-card" data-paradisavisa-collection><summary></summary><p>Artikler og essay fra Paradisavisa. Lesesamlingen teller ikke som stedsbesøk.</p><ul data-paradisavisa-articles></ul></details><p data-explore-collector-count aria-live="polite"></p><div class="hg-collector-grid" data-explore-collector-grid></div>';
      const groups=directory.querySelector(".hg-directory-groups");
      if(groups)groups.innerHTML=COLLECTOR_GROUPS.map(group=>`<button type="button" data-directory-group="${esc(group.id)}" aria-pressed="${group.id==="all"}">${esc(group.label)}</button>`).join("");
      directory.addEventListener("input",renderExploreDirectory);
      directory.addEventListener("change",renderExploreDirectory);
      directory.addEventListener("error",hideBrokenCollectorCover,true);
      directory.addEventListener("click",event=>{
        const button=event.target instanceof Element ? event.target.closest("[data-collector-id], [data-close-directory], [data-retry-collections], [data-directory-group], [data-recommend-collector], [data-open-favorite-map], [data-open-collector-intelligence], [data-open-expedition], [data-open-active-expedition], [data-open-expedition-history], [data-open-collector-career]") : null;
        if(!button)return;
        if(button.hasAttribute("data-open-favorite-map")){openFavoriteMap();return;}
        if(button.hasAttribute("data-open-collector-intelligence")){openFavoriteMap(true);return;}
        if(button.hasAttribute("data-open-expedition")){openExpedition();return;}
        if(button.hasAttribute("data-open-active-expedition")){openActiveExpedition();return;}
        if(button.hasAttribute("data-open-expedition-history")){openExpeditionHistory();return;}
        if(button.hasAttribute("data-open-collector-career")){openCollectorCareer();return;}
        if(button.hasAttribute("data-directory-group")){directoryGroup=button.getAttribute("data-directory-group")||"all";renderExploreDirectory();return;}
        if(button.hasAttribute("data-close-directory")){directory.close();return;}
        if(button.hasAttribute("data-retry-collections")){collectorPlaces=null;openExploreDirectory();return;}
        const def=COLLECTORS.find(item=>item.id===(button.getAttribute("data-collector-id")||button.getAttribute("data-recommend-collector")));
        if(def) openCollector(def,false);
      });
      document.body.append(directory);
    }
    if(!directory.open) directory.showModal();
    renderExploreDirectory();
    refreshParadisavisaArticles();
    if(!collectorState().places.length && !collectorLoading && global.DataHub?.loadPlacesBase){
      collectorLoading=Promise.resolve().then(()=>global.DataHub.loadPlacesBase()).then(rows=>{collectorPlaces=Array.isArray(rows)?rows:[];},()=>{collectorPlaces=[];}).finally(()=>{collectorLoading=null;renderExploreDirectory();});
    }
  }
  function installExploreEntry() {
    const button=document.querySelector("[data-open-explore-collections]");
    if(!button || button.hasAttribute("data-collections-bound"))return;
    button.setAttribute("data-collections-bound","1");
    button.addEventListener("click",openExploreDirectory);
    if(new URLSearchParams(global.location.search).get("exploreCollections")==="1"){
      openExploreDirectory();
      try {
        const url=new URL(global.location.href);
        url.searchParams.delete("exploreCollections");
        global.history.replaceState(global.history.state,"",url.pathname+url.search+url.hash);
      } catch {}
    }
  }

  function renderProfileCollectorActions() {
    const hero=document.querySelector("[data-personal-collection-hero] .collection-home-copy");
    const state=collectorState();
    if(hero){
      let summary=hero.querySelector("[data-profile-career]");
      if(!summary){
        summary=document.createElement("div");
        summary.setAttribute("data-profile-career","1");
        const button=document.createElement("button");
        button.type="button";
        button.className="collection-action";
        button.setAttribute("data-profile-career-open","1");
        button.addEventListener("click",openCollectorCareer);
        summary.appendChild(button);
        hero.querySelector(".collection-home-actions")?.before(summary);
      }
      const button=summary.querySelector("[data-profile-career-open]");
      if(button){
        const career=collectorCareer(state,expeditionHistory());
        button.textContent=state.places.length?"Nivå "+career.index+" · "+career.level.label+" ›":"Samlerkarriere ›";
      }
    }
    const collection=document.querySelector('[data-panel="samling"] [data-themed-collectors]');
    if(collection&&!collection.querySelector("[data-profile-collector-actions]")){
      const actions=document.createElement("div");
      actions.className="collection-home-actions";
      actions.setAttribute("data-profile-collector-actions","1");
      const links=[["Favoritter",()=>openFavoriteMap()],["Planlegg ekspedisjon",()=>openExpedition()],["Aktiv ekspedisjon",()=>openActiveExpedition()],["Ekspedisjonsdagbok",()=>openExpeditionHistory()]];
      for(const [label,open] of links){
        const button=document.createElement("button");
        button.type="button";button.className="collection-action";button.textContent=String(label);
        button.addEventListener("click",()=>{if(typeof open==="function")open();});
        actions.appendChild(button);
      }
      collection.querySelector("[data-collector-grid]")?.before(actions);
    }
  }

  function renderAll() {
    if (!document.body?.classList.contains("profile-page")) return;
    document.title = "Min samling | History Go";
    document.querySelector(".profile-tabs")?.setAttribute("aria-label", "Min samling");
    installMoreMenu();
    renderHomeHero();
    renderCollectionOverview();
    renderThemedCollectors();
    renderProfileCollectorActions();
    renderRecentlyCollected();
    renderRelationships();
    renderGeography();
    renderAhaCard();
    renderCanonicalNextUpStatus();
    installLibraryControls();
    refreshLibraryMeta();
    handleCollectionIntent();
  }

  function boot() {
    renderAll();
    installExploreEntry();
    global.setTimeout(renderAll, 300);
    global.setTimeout(renderAll, 1200);
  }

  global.HGPersonalCollectionV1 = { mergeParadisavisaArticles, collectionCounts, buildRelationshipPaths, renderAll, openAhaCollection, collectorRows, getCollectorDefinitions: () => COLLECTORS.map(def => ({...def, ids: def.ids?.slice(), pendingEntries: def.pendingEntries?.map(entry=>({...entry}))})) };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
  global.addEventListener?.("updateProfile", () => global.setTimeout(()=>{renderAll();renderExploreDirectory();}, 0));
  global.addEventListener?.("hg:places-ready", () => {renderAll();renderExploreDirectory();});
  global.addEventListener?.("storage", renderExploreDirectory);
})(window);
