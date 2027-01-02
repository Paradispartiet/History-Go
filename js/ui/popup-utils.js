// ============================================================
// HISTORY GO – POPUP-UTILS (ENDLIG VERISON)
// Bruker KUN filbaner fra JSON: image, imageCard, cardImage
// Ingen fallback, ingen automatikk, ingen _face-filnavn
//
// + OBSERVASJONER:
// - Leser fra hg_learning_log_v1 (type:"observation")
// - Viser siste 10 i person- og steds-popup
// - Trigger Observations fra placeCard via #pcObserve (hvis finnes)
//
// NB: STRICT: ingen normalisering utover trim.
// ============================================================

let currentPopup = null;

function tUI(key, fallback = "") {
  try {
    return window.HG_I18N?.t?.(key, fallback) || fallback;
  } catch {
    return fallback;
  }
}

function tfUI(key, fallback = "", vars = {}) {
  const template = tUI(key, fallback);
  return String(template).replace(/\{(\w+)\}/g, (_, name) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : `{${name}}`
  );
}


window.showPlaceCardRoundPopup = function ({
  title = "",
  subtitle = "",
  html = "",
  place = null,
  kind = ""
} = {}) {
  makePopup(
    `
      <article class="pc-round-popup pc-round-popup-${kind || "generic"} hg-modal">
        <header class="pc-round-popup-head hg-modal-header">
          <h2 class="pc-round-popup-title hg-modal-title">${hgEsc(title)}</h2>
          ${subtitle ? `<p class="pc-round-popup-sub hg-modal-meta">${hgEsc(subtitle)}</p>` : ``}
        </header>
        <div class="pc-round-popup-body hg-modal-body">
          ${html || `<p class="hg-muted">${tUI("ui.popup.noContentYet", "Ingen innhold ennå.")}</p>`}
        </div>
      </article>
    `,
    "placecard-round-popup"
  );

  if (!currentPopup) return;

  // A missing/unavailable portrait must not leave a broken image or reserve
  // an empty portrait column. Keep the canonical person button and all text.
  if (kind === "people") {
    currentPopup.querySelectorAll(".pc-person .pc-person-img").forEach(img => {
      if (!(img instanceof HTMLImageElement)) return;
      const row = img.closest(".pc-person");
      const unavailable = () => row?.classList.add("is-portrait-unavailable");
      img.addEventListener("error", unavailable, { once: true });
      if (img.complete && img.naturalWidth === 0) unavailable();
    });
  }

  currentPopup.querySelectorAll("[data-person]").forEach(btn => {
    btn.onclick = () => {
      const pid = String(btn.dataset.person || "").trim();
      const pr = (Array.isArray(window.PEOPLE) ? window.PEOPLE : []).find(x => String(x.id).trim() === pid);
      if (pr) {
        closePopup();
        window.showPersonPopup(pr);
      }
    };
  });

  currentPopup.querySelectorAll("[data-place]").forEach(btn => {
    btn.onclick = () => {
      const placeId = String(btn.dataset.place || "").trim();
      const pl = (Array.isArray(window.PLACES) ? window.PLACES : []).find(x => String(x.id).trim() === placeId);
      if (pl) {
        closePopup();
        window.showPlacePopup(pl);
      }
    };
  });

  currentPopup.querySelectorAll("[data-wk]").forEach(btn => {
    btn.onclick = () => {
      const id = String(btn.dataset.wk || "").trim();
      if (!id) return;

      if (window.Wonderkammer && typeof window.Wonderkammer.openEntry === "function") {
        closePopup();
        window.Wonderkammer.openEntry(id);
      } else if (typeof window.openWonderkammerEntry === "function") {
        closePopup();
        window.openWonderkammerEntry(id);
      } else {
        window.showToast?.(tUI("ui.wonderkammer.notLoaded", "Wonderkammer-handler ikke lastet"));
      }
    };
  });

  currentPopup.querySelectorAll("[data-civi-store]").forEach(btn => {
    btn.onclick = () => {
      const id = String(btn.dataset.civiStore || "").trim();
      if (!id) return;

      if (window.CivicationStore && typeof window.CivicationStore.openEntry === "function") {
        closePopup();
        window.CivicationStore.openEntry(id, place);
      } else if (typeof window.openCivicationStoreEntry === "function") {
        closePopup();
        window.openCivicationStoreEntry(id, place);
      } else {
        window.showToast?.("Civication Store-handler ikke lastet");
      }
    };
  });

  currentPopup.querySelectorAll("[data-route]").forEach(btn => {
    btn.onclick = () => {
      const id = String(btn.dataset.route || "").trim();
      if (!id) return;

      closePopup();

      if (typeof window.loadRoutes === "function" && typeof window.focusRouteOnMap === "function") {
        window.loadRoutes().then(() => window.focusRouteOnMap(id));
      } else {
        window.showToast?.(tUI("ui.routes.notLoaded", "Rute-funksjon ikke lastet"));
      }
    };
  });

  currentPopup.querySelectorAll("[data-flora]").forEach(btn => {
    btn.onclick = () => {
      const floraId = String(btn.dataset.flora || "").trim();
      const floraList = Array.isArray(window.FLORA) ? window.FLORA : [];
      const flora = floraList.find(x => String(x?.id || "").trim() === floraId);
      if (flora && typeof window.showFloraPopup === "function") {
        closePopup();
        window.showFloraPopup(flora);
      }
    };
  });

  currentPopup.querySelectorAll("[data-badge]").forEach(btn => {
    btn.onclick = () => {
      const badgeId = String(btn.dataset.badge || "").trim();
      if (!badgeId) return;

      if (typeof window.showBadgePopup === "function") {
        closePopup();
        window.showBadgePopup(badgeId);
      }
    };
  });

  currentPopup.querySelectorAll("[data-brand]").forEach(btn => {
    btn.onclick = () => {
      const brandId = String(btn.dataset.brand || "").trim();
      if (!brandId) return;

      if (typeof window.showBrandPopup === "function") {
        closePopup();
        window.showBrandPopup(brandId, place);
      } else {
        window.showToast?.("Brand-popup ikke lastet");
      }
    };
  });

  currentPopup.querySelectorAll("[data-social-action]").forEach(btn => {
    btn.onclick = (e) => {
      e.preventDefault();
      const action = String(btn.dataset.socialAction || "").trim();
      if (!action) return;
      const placeId = String(place?.id || "").trim();
      console.log(`[social] ${action}`, placeId);
    };
  });
};



// ============================================================
// 0b. RELATIONS → UI (TILKNYTNING) + RUNTIME INDEX
// Formelle relasjoner: jobb, rolle, virke, institusjon
// SOLID: bygger runtime-index (byPlace/byPerson) fra window.RELATIONS
// STRICT: kun trim. Ingen normalisering utover det.
// ============================================================

function _arr(x) { return Array.isArray(x) ? x : []; }
function _s(x) { return String(x ?? "").trim(); }

function getRelationsRaw() {
  return Array.isArray(window.RELATIONS) ? window.RELATIONS : [];
}

/**
 * Runtime index:
 * window.HG_REL_INDEX = {
 *   _srcRef, _srcLen,
 *   byPlace: { [placeId]: [rel, ...] },
 *   byPerson:{ [personId]: [rel, ...] }
 * }
 */
function ensureRelationsIndex() {
  const rels = getRelationsRaw();
  const idx = window.HG_REL_INDEX;

  // Hvis samme array-ref + samme lengde: anta uendret (billig).
  if (idx && idx._srcRef === rels && idx._srcLen === rels.length) return idx;

  const byPlace = Object.create(null);
  const byPerson = Object.create(null);

  // små hjelpere
  const push = (map, key, rel) => {
    if (!key) return;
    (map[key] || (map[key] = [])).push(rel);
  };

  const getPlaceIdFromRel = (r) => {
    const direct = _s(r?.placeId || r?.place_id || r?.place);
    if (direct) return direct;

    const fromT = _s(r?.fromType || r?.from_type);
    const toT   = _s(r?.toType   || r?.to_type);
    const fromI = _s(r?.fromId   || r?.from_id);
    const toI   = _s(r?.toId     || r?.to_id);

    if (fromT === "place" && fromI) return fromI;
    if (toT   === "place" && toI)   return toI;
    return "";
  };

  const getPersonIdFromRel = (r) => {
    const direct = _s(r?.personId || r?.person_id || r?.person);
    if (direct) return direct;

    const fromT = _s(r?.fromType || r?.from_type);
    const toT   = _s(r?.toType   || r?.to_type);
    const fromI = _s(r?.fromId   || r?.from_id);
    const toI   = _s(r?.toId     || r?.to_id);

    if (fromT === "person" && fromI) return fromI;
    if (toT   === "person" && toI)   return toI;
    return "";
  };

const getPersonIdsFromRel = (r) => {
  const out = [];

  // legacy / direkte felt
  const direct = _s(r?.personId || r?.person_id || r?.person);
  if (direct) out.push(direct);

  const fromT = _s(r?.fromType || r?.from_type);
  const toT   = _s(r?.toType   || r?.to_type);
  const fromI = _s(r?.fromId   || r?.from_id);
  const toI   = _s(r?.toId     || r?.to_id);

  if (fromT === "person" && fromI) out.push(fromI);
  if (toT   === "person" && toI)   out.push(toI);

  // uniq + fjern tom
  return [...new Set(out.filter(Boolean))];
};
  
  rels.forEach(r => {
  const pid = getPlaceIdFromRel(r);
  if (pid) push(byPlace, pid, r);

  // ✅ indexer relasjonen på ALLE personer den berører (person↔person støttes)
  const persons = getPersonIdsFromRel(r);
  persons.forEach(pe => push(byPerson, pe, r));
});

  const out = { _srcRef: rels, _srcLen: rels.length, byPlace, byPerson };
  window.HG_REL_INDEX = out;
  return out;
}

function getRelationsForPlace(placeId) {
  const pid = _s(placeId);
  if (!pid) return [];
  const idx = ensureRelationsIndex();
  return _arr(idx.byPlace[pid]);
}

function getRelationsForPerson(personId) {
  const pid = _s(personId);
  if (!pid) return [];
  const idx = ensureRelationsIndex();
  return _arr(idx.byPerson[pid]);
}

// ============================================================
// RELATIONS → lookup helpers (ID→obj)
// ============================================================

// People 2.8: reviewed, place-scoped display exceptions for existing curated
// groups. A missing portrait does not block a documented profile. Contextual
// groups explicitly describe thematic links, not a claim of direct presence.
// Preserve unrelated holds (including the three separate Torggata Bad proxies).
const PEOPLE_GROUP_VISIBILITY_EXCEPTIONS = new Map([
  ["torggata", new Set(["thoger_binneballe","ludvig_christian_jensen","adelsten_jensen","peter_marinius_jensen","karl_a_jensen","thorvald_jensen","nanna_broch","wulff_becker","martin_heinz_zilsel","alexander_claes","therese_hurwitz","jenny_hurwitz","fredrik_hurwitz","moritz_glott","don_martin","tommy_tee","christopher_nielsen","kjetil_rolness"])],
  ["youngstorget", new Set(["marcus_thrane","martin_tranmael","haakon_lie","reiulf_steen","einar_gerhardsen","trygve_bratteli","betzy_kjelsberg","fernanda_nissen","sverre_iversen","don_martin","tommy_tee","christopher_nielsen","kjetil_rolness"])]
]);

function getPeopleForPlace(placeId) {
  const pid = _s(placeId);
  if (!pid) return [];

  const rels = getRelationsForPlace(pid);
  const peopleArr = Array.isArray(window.PEOPLE)
    ? window.PEOPLE
    : (typeof PEOPLE !== "undefined" && Array.isArray(PEOPLE) ? PEOPLE : []);

  const personIdsFromRel = (r) => {
    const out = [];
    const direct = _s(r?.personId || r?.person_id || r?.person);
    if (direct) out.push(direct);

    const fromT = _s(r?.fromType || r?.from_type);
    const toT   = _s(r?.toType   || r?.to_type);
    const fromI = _s(r?.fromId   || r?.from_id);
    const toI   = _s(r?.toId     || r?.to_id);

    if (fromT === "person" && fromI) out.push(fromI);
    if (toT   === "person" && toI)   out.push(toI);

    return out;
  };

  const personPlaceIds = (person) => {
    const fields = [
      person?.placeId,
      person?.place_id,
      person?.place,
      person?.places,
      person?.placeIds,
      person?.place_ids,
      person?.source_place_id
    ];

    return fields.flatMap(value => Array.isArray(value) ? value : [value]).map(_s).filter(Boolean);
  };

  const peopleEntries = peopleArr
    .map(p => /** @type {readonly [any, any]} */ ([_s(p?.id), p]))
    .filter(([id]) => id);
  const peopleById = new Map(peopleEntries);

  const seen = new Set();
  const out = [];

  const addPerson = (person) => {
    const id = _s(person?.id);
    if (!id || seen.has(id)) return;
    const roundHoldbacks = _arr(person?.roundHoldbacks).map(_s).filter(Boolean);
    if (roundHoldbacks.includes(pid) && !PEOPLE_GROUP_VISIBILITY_EXCEPTIONS.get(pid)?.has(id)) return;
    seen.add(id);
    out.push(person);
  };

  // 1) Keep relation-index derived people first, in relation/index order.
  rels.flatMap(personIdsFromRel).forEach(id => addPerson(peopleById.get(_s(id))));

  // 2) Then add people whose own place-reference fields point here.
  peopleArr.forEach(person => {
    if (personPlaceIds(person).includes(pid)) addPerson(person);
  });

  return out;
}

function getPlacesForPerson(personId) {
  const pid = _s(personId);
  if (!pid) return [];

  const rels = getRelationsForPerson(pid);

  const ids = rels
    .map(r => {
      const direct = _s(r?.placeId || r?.place_id || r?.place);
      if (direct) return direct;

      const fromT = _s(r?.fromType || r?.from_type);
      const toT   = _s(r?.toType   || r?.to_type);
      const fromI = _s(r?.fromId   || r?.from_id);
      const toI   = _s(r?.toId     || r?.to_id);

      if (fromT === "place" && fromI) return fromI;
      if (toT   === "place" && toI)   return toI;
      return "";
    })
    .filter(Boolean);

  const uniq = [...new Set(ids)];
  const placesArr = Array.isArray(window.PLACES) ? window.PLACES : (Array.isArray(PLACES) ? PLACES : []);
  const out = uniq.map(id => placesArr.find(s => _s(s?.id) === id)).filter(Boolean);

  out.sort((a, b) => _s(a.name).localeCompare(_s(b.name), "no"));
  return out;
}

// ============================================================
// RELATIONS → render (TILKNYTNING)
// ============================================================

function findPersonById(id) {
  const pid = _s(id);
  if (!pid) return null;
  const arr = Array.isArray(window.PEOPLE) ? window.PEOPLE : [];
  return arr.find(p => _s(p.id) === pid) || null;
}

function getPersonIdFromSide(r, side /* "from" | "to" */) {
  const t = _s(r?.[side + "Type"] || r?.[side + "_type"]);
  const id = _s(r?.[side + "Id"] || r?.[side + "_id"]);
  return t === "person" ? id : "";
}

function renderRelationRow(r) {
  const view = window.HG_I18N?.personRelationDisplay?.(r);
  const type  = view?.typeLabel || _s(r?.type || r?.rel || r?.kind) || "kobling";
  const why   = view?.why || _s(r?.why || r?.reason || r?.desc || r?.note);
  const src   = _s(r?.source || r?.src);

  // 1) Støtt person↔person edges (slekt/mentor/etc)
  const fromPid = getPersonIdFromSide(r, "from");
  const toPid   = getPersonIdFromSide(r, "to");

  const fromP = fromPid ? findPersonById(fromPid) : null;
  const toP   = toPid ? findPersonById(toPid) : null;

  const mkPersonBtn = (p, fallbackId) => {
    const id = _s(p?.id || fallbackId);
    const name = _s(p?.name) || id;
    return id
      ? `<button class="hg-rel-link" data-person="${hgEscAttr(id)}"><strong>${hgEsc(name)}</strong></button>`
      : `<strong>${hgEsc(name)}</strong>`;
  };

  let head = "";

  // Edge-format hvis begge ender er personer
  if (fromPid && toPid) {
    const left  = mkPersonBtn(fromP, fromPid);
    const right = mkPersonBtn(toP, toPid);
    head = `${left} <span class="hg-muted">—</span> <strong>${hgEsc(type)}</strong> <span class="hg-muted">→</span> ${right}`;
  } else {
    // 2) Fallback: finn én person via personId / from/to
    const pid =
      _s(r?.personId || r?.person_id || r?.person) ||
      fromPid || toPid;

    const person = pid ? findPersonById(pid) : null;
    const label = person ? person.name : _s(r?.label || r?.title || r?.name);

    head = label
      ? `${hgEsc(type)}: ${
          person
            ? `<button class="hg-rel-link" data-person="${hgEscAttr(person.id)}"><strong>${hgEsc(label)}</strong></button>`
            : `<strong>${hgEsc(label)}</strong>`
        }`
      : `<strong>${hgEsc(type)}</strong>`;
  }

  const tail = [
    why ? `<div class="hg-muted" style="margin-top:4px;">${hgEsc(why)}</div>` : "",
    src ? `<div class="hg-muted" style="margin-top:4px;">Kilde: ${hgEsc(src)}</div>` : ""
  ].filter(Boolean).join("");

  return `<li style="margin:8px 0;">${head}${tail}</li>`;
}

function isAutoMigratedRel(r) {
  const id = _s(r?.id);
  if (id.startsWith("mig_")) return true;

  const type = _s(r?.type || r?.rel || r?.kind).toLowerCase();
  const why  = _s(r?.why || r?.reason || r?.desc || r?.note);
  const src  = _s(r?.source || r?.src);
  const label = _s(r?.label || r?.title || r?.name);

  // "tilknytning" uten ekstra info = bare kobling (dupliserer people.json)
  if (type === "tilknytning" && !why && !src && !label) return true;

  return false;
}

function filterCuratedRels(rels) {
  const list = _arr(rels);
  return list.filter(r => !isAutoMigratedRel(r));
}

function buildWonderChamberHtml({ title, rels }) {
  const list = _arr(rels);

  return `
  <div class="hg-section">
    ${title ? `<h3>${title}</h3>` : ``}
      ${
        list.length
          ? `<ul class="hg-rel-list" style="margin:0;padding-left:0;list-style:none;">${list.map(renderRelationRow).join("")}</ul>`
          : `<p class="hg-muted">Ingen relasjoner registrert ennå.</p>`
      }
    </div>
  `;
}

// ✅ behold disse navnene: de brukes allerede i UI (placeCard/personPopup)
function wonderChambersForPlace(place) {
  const rels = getRelationsForPlace(place?.id);

  // ✅ PlaceCard: vis bare "kuraterte" relasjoner (ikke migrert tilknytning)
  const curated = filterCuratedRels(rels);

  return buildWonderChamberHtml({ title: "", rels: curated });
}

function wonderChambersForPerson(person) {
  const rels = getRelationsForPerson(person?.id);
  const curated = filterCuratedRels(rels);
  return buildWonderChamberHtml({ title: "", rels: curated });
}



// ============================================================
// 1. LUKK POPUP
// ============================================================
function closePopup() {
  console.trace("[popup] closePopup");
  if (currentPopup) {
    currentPopup.remove();
    currentPopup = null;
  }
}

// ============================================================
// 2. GENERELL POPUP-GENERATOR
// ============================================================
function makePopup(html, extraClass = "", onClose = null) {
  closePopup();

  const el = document.createElement("div");
  el.className = `hg-popup ${extraClass}`;

  el.innerHTML = `
    <div class="hg-popup-inner hg-modal-card">
      <button class="hg-popup-close hg-modal-close" data-close-popup aria-label="${tUI("ui.popup.close", "Lukk popup")}">✕</button>
      ${html}
    </div>
  `;

  let _closed = false;

  // klikkbare personer fra Vunderkamre
  el.querySelectorAll("[data-person]").forEach((/** @type {HTMLElement} */ btn) => {
    btn.onclick = () => {
      const pid = String(btn.dataset.person || "").trim();
      const pr = (Array.isArray(window.PEOPLE) ? window.PEOPLE : []).find(x => String(x.id).trim() === pid);
      if (pr) {
        closePopup();
        window.showPersonPopup(pr);
      }
    };
  });

  // klikkbare steder (chips i stories-seksjon m.m.)
  el.querySelectorAll("[data-place]").forEach((/** @type {HTMLElement} */ btn) => {
    btn.onclick = () => {
      const plid = String(btn.dataset.place || "").trim();
      const pl = (Array.isArray(window.PLACES) ? window.PLACES : []).find(x => String(x.id).trim() === plid);
      if (pl) {
        closePopup();
        window.showPlacePopup(pl);
      }
    };
  });

  // klikkbare Wonderkammer-entries
el.querySelectorAll("[data-wk]").forEach((/** @type {HTMLElement} */ btn) => {
  btn.onclick = () => {
    const id = String(btn.dataset.wk || "").trim();
    if (!id) return;

    if (window.Wonderkammer && typeof window.Wonderkammer.openEntry === "function") {
      window.Wonderkammer.openEntry(id);
    } else if (typeof window.openWonderkammerEntry === "function") {
      window.openWonderkammerEntry(id);
    } else {
      console.warn("[WK] No open handler for entry", id);
    }
  };
});
  
  function finishClose() {
    if (_closed) return;
    _closed = true;

    // fjern popup (samme som closePopup, men lokalt)
    if (el && el.parentNode) el.parentNode.removeChild(el);
    if (currentPopup === el) currentPopup = null;

    // kjør callback ETTER at popup faktisk er borte
    if (typeof onClose === "function") {
      try { onClose(); } catch (e) { if (window.DEBUG) console.warn("[makePopup] onClose failed", e); }
    }
  }

  el.addEventListener("click", e => {
    if (/** @type {Element} */ (e.target).closest("[data-close-popup]")) finishClose();
  });

  el.addEventListener("click", e => {
    if (e.target === el) finishClose();
  });

  document.body.appendChild(el);
  currentPopup = el;
  requestAnimationFrame(() => el.classList.add("visible"));
}

// ------------------------------------------------------------
// 2b. HJELPERE FOR QUIZ / KUNNSKAP / TRIVIA
// ------------------------------------------------------------

// Sjekk om en quiz for person/sted er fullført
function matchesQuizTarget(historyItem, targetId) {
  const key = String(targetId ?? "").trim();
  if (!key) return false;

  const id = String(historyItem?.id ?? "").trim();
  const tid = String(historyItem?.targetId ?? "").trim();
  const parentTid = String(historyItem?.parentTargetId ?? "").trim();

  return (
    id === key ||
    tid === key ||
    parentTid === key ||
    id.startsWith(key + "::") ||
    tid.startsWith(key + "::")
  );
}

function hasCompletedQuiz(targetId) {
  try {
    const hist = window.HGLearningLog?.getQuizHistory?.() ?? [];
    return hist.some(h => matchesQuizTarget(h, targetId));
  } catch {
    return false;
  }
}

function getLastQuizCategoryId(targetId) {
  try {
    const hist = window.HGLearningLog?.getQuizHistory?.() ?? [];
    const last = [...hist].reverse().find(h => matchesQuizTarget(h, targetId));
    return last?.categoryId || null;
  } catch {
    return null;
  }
}

async function enhanceQuizButton(btn, targetId) {
  if (!btn || !targetId) return;

  const engine = window.QuizEngine;
  if (!engine || typeof engine.getTargetSummary !== "function") return;

  try {
    const info = await engine.getTargetSummary(targetId);
    if (!btn.isConnected || !info || !info.hasAny) return;

    if (info.mode === "sets") {
      if (info.isComplete) {
        btn.textContent = `Ta quiz igjen · ${info.totalSets}/${info.totalSets} sett`;
        btn.classList.add("quiz-done");
        btn.title = tfUI("ui.badge.allSetsCompletedTitle", "Alle {count} sett er fullført.", { count: info.totalSets });
      } else if (info.completedSets > 0) {
        btn.textContent = `Fortsett quiz · ${info.completedSets}/${info.totalSets} sett`;
        btn.title = tfUI("ui.badge.setsRemainingTitle", "{count} sett gjenstår.", { count: info.remainingSets });
      } else {
        btn.textContent = `Ta quiz · ${info.totalSets} sett`;
        btn.title = tfUI("ui.badge.totalSetsTitle", "{count} sett totalt.", { count: info.totalSets });
      }
      return;
    }

    if (info.mode === "legacy" && info.isComplete) {
      btn.textContent = tUI("ui.badge.quizRetakeTitle", "Ta quiz igjen");
      btn.classList.add("quiz-done");
      btn.title = tUI("ui.badge.quizCompletedTitle", "Quizen er allerede fullført, men kan tas igjen.");
    }
  } catch {}
}

// Hent kunnskapsblokker for en bestemt kategori + mål (person/sted)
function getInlineKnowledgeFor(categoryId, targetId) {
  if (!categoryId || !targetId) return null;
  const entries = window.HGKnowledgeV2?.getEntries?.() || [];
  const out = {};
  (Array.isArray(entries) ? entries : [])
    .filter((entry) => String(entry?.subject_id || entry?.fagkart_category_id || "").trim() === String(categoryId).trim())
    .filter((entry) => {
      const source = entry?.source || {};
      return [source.target_id, source.place_id, source.person_id].map((value) => String(value || "").trim()).includes(String(targetId).trim());
    })
    .forEach((entry) => {
      const dimension = String(entry?.dimension || "generelt").trim() || "generelt";
      out[dimension] ||= [];
      out[dimension].push({ id: entry.knowledge_unit_id || entry.id, topic: entry.topic, text: entry.text });
    });
  return Object.keys(out).length ? out : null;
}

// Hent trivia-liste for en bestemt kategori + mål (person/sted)
// Leser direkte fra localStorage: trivia_universe
function getInlineTriviaFor(categoryId, targetId) {
  if (!categoryId || !targetId) return [];

  let uni;
  try {
    uni = JSON.parse(localStorage.getItem("trivia_universe") || "{}");
  } catch {
    return [];
  }

  const cat = uni[categoryId];
  if (!cat || typeof cat !== "object") return [];

  const list = cat[targetId] || [];
  if (Array.isArray(list)) return list;
  if (typeof list === "string") return [list];
  return [];
}

// ============================================================
// HELPER: Unlock-gate (reell unlock innenfor radius)
// - TEST_MODE: bypass
// - Live: krever getPos() + distMeters()
// ============================================================
function getPlaceUnlockAnchors(place) {
  if (place?.physicalVisitDisabled === true) return [];
  const placeLat = Number(place?.lat);
  const placeLon = Number(place?.lon);
  const placeRadius = Number(place?.r || 150);
  const fallbackRadius = Number.isFinite(placeRadius) && placeRadius > 0 ? placeRadius : 150;

  const validAnchorTypes = new Set([
    "unlock_anchor",
    "route_point",
    "entrance",
    "viewpoint",
    "area_anchor",
    "midpoint"
  ]);

  const anchors = Array.isArray(place?.anchors) ? place.anchors : [];
  const normalized = anchors
    .map((anchor, idx) => {
      const lat = Number(anchor?.lat);
      const lon = Number(anchor?.lon);
      const r = Number(anchor?.r);
      const type = String(anchor?.type || "").trim();
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
      if (!Number.isFinite(r) || r <= 0) return null;
      if (!validAnchorTypes.has(type)) return null;
      return {
        id: String(anchor?.id || `anchor_${idx + 1}`),
        name: String(anchor?.name || place?.name || `Anchor ${idx + 1}`),
        lat,
        lon,
        r,
        type,
        note: String(anchor?.note || "")
      };
    })
    .filter(Boolean);

  if (normalized.length) return normalized;
  if (!Number.isFinite(placeLat) || !Number.isFinite(placeLon)) return [];

  return [{
    id: String(place?.id || "place"),
    name: String(place?.name || "Place"),
    lat: placeLat,
    lon: placeLon,
    r: fallbackRadius,
    type: "unlock_anchor",
    note: "fallback_from_place_lat_lon_r"
  }];
}

window.getPlaceUnlockAnchors = getPlaceUnlockAnchors;

function getPlaceDistanceTargets(place) {
  const targets = getPlaceUnlockAnchors(place);
  if (!Array.isArray(targets) || !targets.length) return [];
  return targets.map((target, idx) => ({
    id: String(target?.id || `target_${idx + 1}`),
    name: String(target?.name || place?.name || `Target ${idx + 1}`),
    lat: Number(target?.lat),
    lon: Number(target?.lon),
    r: Number(target?.r),
    type: String(target?.type || "unlock_anchor")
  })).filter(t => Number.isFinite(t.lat) && Number.isFinite(t.lon) && Number.isFinite(t.r) && t.r > 0);
}

window.getPlaceDistanceTargets = getPlaceDistanceTargets;

function canUnlockPlaceNow(place) {
  const r = Number(place?.r || 150);
  if (place?.physicalVisitDisabled === true) return { ok: false, d: null, r, reason: "no_anchor" };

  // Testmodus: alltid lov
  if (window.TEST_MODE) {
    return { ok: true, d: null, r };
  }

  const pos = (typeof window.getPos === "function") ? window.getPos() : null;
  if (!pos || typeof window.distMeters !== "function") {
    // Hvis vi ikke har pos/distanse-funksjon: ikke lås opp (reell)
    return { ok: false, d: null, r, reason: "no_pos" };
  }

  const targets = getPlaceDistanceTargets(place);
  if (!targets.length) return { ok: false, d: null, r, reason: "no_anchor" };

  let nearest = null;
  for (const target of targets) {
    const d = window.distMeters(pos, { lat: target.lat, lon: target.lon });
    if (!Number.isFinite(d)) continue;
    if (!nearest || d < nearest.d) nearest = { d, r: target.r };
    if (d <= target.r) return { ok: true, d, r: target.r };
  }

  if (!nearest) return { ok: false, d: null, r, reason: "no_anchor" };
  return { ok: false, d: nearest.d, r: nearest.r };
}

function fmtDist(m) {
  if (m == null || !isFinite(m)) return "";
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

// ------------------------------------------------------------
// 2c. OBSERVASJONER (hg_learning_log_v1)
// ------------------------------------------------------------
function getObservationsForTarget(targetId, targetType) {
  try {
    const log = JSON.parse(localStorage.getItem("hg_learning_log_v1") || "[]");
    if (!Array.isArray(log)) return [];
    const tid = String(targetId || "").trim();
    const ttype = String(targetType || "").trim();

    return log
      .filter(e =>
        e &&
        e.type === "observation" &&
        String(e.targetId || "").trim() === tid &&
        String(e.targetType || "").trim() === ttype
      )
      .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
  } catch {
    return [];
  }
}

function renderObsList(obs) {
  if (!obs || !obs.length) return `<p class="hg-muted">${tUI("ui.observations.noneYet", "Ingen observasjoner ennå.")}</p>`;

  return `
    <ul style="margin:0;padding-left:18px;">
      ${obs.slice(0, 10).map(o => {
        const lens = String(o.lens_id || "").trim() || "linse";
        const selected = Array.isArray(o.selected) ? o.selected : [];
        const note = String(o.note || "").trim();
        const when = o.ts ? new Date(o.ts).toLocaleString("no-NO") : "";
        return `
          <li style="margin:6px 0;">
            <strong>${lens}</strong>
            <div class="hg-muted" style="margin-top:2px;">
              ${selected.length ? selected.join(" · ") : "—"}
              ${when ? ` · ${when}` : ""}
            </div>
            ${note ? `<div style="margin-top:4px;">📝 ${note}</div>` : ""}
          </li>
        `;
      }).join("")}
    </ul>
  `;
}

// ============================================================
// 2c. FLORA-POPUP
// ============================================================
window.showFloraPopup = function (flora) {
  if (!flora) return;
  flora = window.HG_I18N?.localizeNature?.(flora) || flora;

  const img =
    flora.imageCard || flora.image || flora.img || "";

  const title = String(flora.title || flora.name || "").trim() || "Plante";
  const desc  = String(flora.desc || flora.description || "").trim();

  makePopup(
    `
      <div class="hg-flora-popup">
        ${img ? `<img src="${hgEscAttr(img)}" class="hg-flora-img" alt="${hgEscAttr(flora.imageAlt || "")}">` : ``}
        <h2 class="hg-popup-name">${hgEsc(title)}</h2>
        ${desc ? `<p class="hg-popup-desc">${hgEsc(desc)}</p>` : `<p class="hg-muted">${tUI("ui.popup.noDescriptionYet", "Ingen beskrivelse ennå.")}</p>`}
        <button class="reward-ok" data-close-popup>${hgEsc(tUI("ui.attr.close", "Lukk"))}</button>
      </div>
    `,
    "flora-popup"
  );
};

// ============================================================
// 2D. Brand-POPUP
// ============================================================

let brandPortuguesePromise = null;

function brandSourceEqual(a,b) {
  if (a===b) return true;
  if (!a || !b || typeof a!=="object" || typeof b!=="object") return false;
  if (Array.isArray(a)||Array.isArray(b)) return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>brandSourceEqual(v,b[i]));
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.prototype.hasOwnProperty.call(b,k)&&brandSourceEqual(a[k],b[k]));
}

async function localizedCriciumaBrand(brand,place) {
  const owner=String(place?.id||"").trim();
  const isPt=()=>/^pt(?:-|$)/i.test(String(window.HG_I18N?.getLang?.()||""));
  if (!isPt() || !/^criciuma_/.test(owner)) return brand;
  // The brand loader may normalize a catalog record while the canonical
  // owning Place payload keeps the exact original record and owner.
  const raw=window.HGPlaceOpen?.get?.(owner)?.brands?.find(item=>item.id===brand.id) || brand;
  if (!Array.isArray(raw.place_ids)||!raw.place_ids.includes(owner)) return brand;
  if (!brandPortuguesePromise) brandPortuguesePromise=(async()=>{
    try {
      const r=await fetch("data/i18n/content/brands/pt.json",{cache:"no-cache"});
      if (!r.ok) return null;
      const data=await r.json();
      return data?.version===1&&data.language==="pt"&&data.entries&&typeof data.entries==="object"?data.entries:null;
    } catch { return null; }
  })();
  const entries=await brandPortuguesePromise;
  if (!isPt()||!entries||!Object.prototype.hasOwnProperty.call(entries,brand.id)) return brand;
  const row=entries[brand.id],t=row?.translation;
  const currentOwner=document.getElementById("placeCard")?.dataset.currentPlaceId;
  if (currentOwner&&currentOwner!==owner) return brand;
  if (!t||row.owner!==owner||!brandSourceEqual(raw,row.source)) return brand;
  // Only normalize loader-added empty metadata. Every canonical field that
  // the display actually consumes must still equal the raw source.
  if (!Object.keys(row.source).filter(k=>k!=="place_ids").every(k=>brandSourceEqual(brand[k],row.source[k]))) return brand;
  const keys=["desc","popupdesc","temporalScope","transformation"];
  if (Object.keys(t).length!==keys.length||!keys.every(k=>typeof t[k]==="string"&&t[k].trim())) return brand;
  return {...brand,desc:t.desc,popupdesc:t.popupdesc,imageMeta:{...brand.imageMeta,temporalScope:t.temporalScope,transformation:t.transformation}};
}

function renderBrandAssetCredit(brand, pt = false) {
  const meta = brand?.imageMeta;
  if (!meta || !(brand.logo || brand.image)) return "";
  const safeUrl = value => {
    try {
      const url = new URL(String(value || ""));
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch { return ""; }
  };
  const source = safeUrl(meta.sourcePage || meta.sourceUrl);
  const licenseUrl = safeUrl(meta.licenseUrl);
  const license = String(meta.license || "").trim();
  const credit = String(meta.credit || meta.creator || "").trim();
  return `<section class="hg-section hg-brand-asset-credit" aria-label="${pt ? "Fonte e créditos da marca" : "Logoens kilde og kreditering"}">
    ${credit ? `<p>${pt ? "Marca: " : "Logo: "}${hgEsc(credit)}</p>` : ""}
    ${license ? `<p>${licenseUrl ? `<a class="hg-brand-license" href="${hgEscAttr(licenseUrl)}" target="_blank" rel="noopener noreferrer">${hgEsc(license)}</a>` : hgEsc(license)}</p>` : ""}
    ${source ? `<p><a class="hg-brand-asset-source" href="${hgEscAttr(source)}" target="_blank" rel="noopener noreferrer">${pt ? "Fonte da marca" : "Logoens kilde"}</a></p>` : ""}
    ${pt && meta.temporalScope ? `<p>${hgEsc(meta.temporalScope)}</p>` : ""}
    ${meta.transformation ? `<p>${hgEsc(meta.transformation)}</p>` : ""}
    ${meta.rightsNote ? `<p>${hgEsc(meta.rightsNote)}</p>` : ""}
    ${meta.noEndorsement === true ? (pt ? `<p>Exibida para identificação. Nenhuma afiliação ou aprovação da empresa é alegada.</p>` : `<p>Vist for identifikasjon. Ingen tilknytning eller godkjenning fra virksomheten er påstått.</p>`) : ""}
  </section>`;
}

window.showBrandPopup = async function (brandId, place = null) {
  const id = String(brandId || "").trim();
  if (!id) return;

  if (window.HGBrands?.init) {
    try {
      await window.HGBrands.init();
    } catch (e) {
      console.warn("[HGBrands.init]", e);
    }
  }

  const canonicalBrand = window.HGBrands?.getById?.(id);
  if (!canonicalBrand) {
    window.showToast?.("Fant ikke brand");
    return;
  }

  const brand = await localizedCriciumaBrand(canonicalBrand,place);
  const pt = brand !== canonicalBrand;
  const relatedPlaces = window.HGBrands?.getPlacesForBrand?.(id) || [];
  const desc = String(brand.popupdesc || brand.desc || "").trim();

  const state = String(brand.state || "").trim();
  const type = String(brand.brand_type || "").trim();
  const verification = String(brand.verification || "").trim();
  const logo = String(brand.logo || brand.image || "").trim();
  const aliases = Array.isArray(brand.aliases) ? brand.aliases.filter(Boolean) : [];
  const tags = Array.isArray(brand.tags) ? brand.tags.filter(Boolean) : [];

  const niceState =
    state === "catalog" ? (pt ? "Ativa no aplicativo" : "Aktiv i appen") :
    state === "strong" ? "Sterk kandidat" :
    state === "borderline" ? "Borderline" :
    state === "move_to_places" ? "Flytt til steder" :
    state || "Ukjent";

  const niceVerification =
    pt && verification === "verified_historical_manufacturer" ? "Fabricante histórico verificado" :
    verification === "verified" ? "Verifisert" :
    verification === "verified_legacy" ? "Verifisert historisk" :
    verification === "verified_landmark" ? "Verifisert landemerke" :
    verification === "manual_curated" ? "Manuelt kuratert" :
    verification === "verified_unmapped" ? "Verifisert, ikke mappet" :
    verification || "Ikke satt";

  const niceType = pt && type === "historic_company" ? "Empresa histórica" : type || "brand";

  const logoFallback = (() => {
    const src = logo;
    if (src) {
      return `<img src="${hgEscAttr(src)}" class="hg-brand-logo-img" alt="${hgEscAttr(brand.name)}">`;
    }

    const letters = String(brand.name || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(w => w.charAt(0))
      .join("")
      .toUpperCase() || "B";

    return `<div class="hg-brand-logo-fallback">${hgEsc(letters)}</div>`;
  })();

  const relatedBrands = (() => {
    const seen = new Set([id]);
    const out = [];

    relatedPlaces.forEach(pl => {
      const brandsHere = window.HGBrands?.getByPlace?.(pl.id) || [];
      brandsHere.forEach(b => {
        const bid = String(b?.id || "").trim();
        if (!bid || seen.has(bid)) return;
        seen.add(bid);
        out.push({
          id: bid,
          name: b.name || bid,
          placeId: pl.id,
          placeName: pl.name || pl.id
        });
      });
    });

    return out;
  })();

  const chipsHtml = `
    <div class="hg-brand-chips">
      ${type ? `<span class="hg-brand-chip hg-brand-chip-type">${hgEsc(niceType)}</span>` : ``}
      ${state ? `<span class="hg-brand-chip hg-brand-chip-state">${hgEsc(niceState)}</span>` : ``}
      ${verification ? `<span class="hg-brand-chip hg-brand-chip-verification">${hgEsc(niceVerification)}</span>` : ``}
    </div>
  `;

  const aliasesHtml = aliases.length
    ? `
      <div class="hg-section">
        <h3>${pt ? "Nomes alternativos" : "Alias"}</h3>
        <div class="hg-brand-inline-list">
          ${aliases.map(a => `<span class="hg-inline-pill">${hgEsc(a)}</span>`).join("")}
        </div>
      </div>
    `
    : "";

  const tagsHtml = tags.length
    ? `
      <div class="hg-section">
        <h3>${pt ? "Marcadores" : "Tags"}</h3>
        <div class="hg-brand-inline-list">
          ${tags.map(t => `<span class="hg-inline-pill">${hgEsc(t)}</span>`).join("")}
        </div>
      </div>
    `
    : "";

  const placesHtml = `
    <div class="hg-section">
      <h3>${pt ? "Locais associados" : "Tilknyttede steder"}</h3>
      ${
        relatedPlaces.length
          ? `<div class="hg-brand-place-list">
              ${relatedPlaces.map(pl => `
                <button class="hg-brand-place-row" data-place="${hgEscAttr(pl.id)}">
                  <span class="hg-brand-place-name">${hgEsc(pl.name || pl.id)}</span>
                  <span class="hg-brand-place-meta">${hgEsc(pl.id)}</span>
                </button>
              `).join("")}
            </div>`
          : `<p class="hg-muted">${tUI("ui.popup.noPlacesRegisteredYet", "Ingen steder registrert ennå.")}</p>`
      }
    </div>
  `;

  const relatedBrandsHtml = `
    <div class="hg-section">
      <h3>${hgEsc(tUI("ui.popup.relatedBrandsNearby", "Relaterte brands i samme område"))}</h3>
      ${
        relatedBrands.length
          ? `<div class="hg-brand-related-list">
              ${relatedBrands.map(item => `
                <button class="hg-brand-related-row" data-brand="${hgEscAttr(item.id)}">
                  <span class="hg-brand-related-name">${hgEsc(item.name)}</span>
                  <span class="hg-brand-related-meta">${hgEsc(item.placeName)}</span>
                </button>
              `).join("")}
            </div>`
          : `<p class="hg-muted">${tUI("ui.popup.noRelatedBrandsYet", "Ingen relaterte brands funnet ennå.")}</p>`
      }
    </div>
  `;

  const html = `
    <div class="hg-brand-popup">
      <div class="hg-brand-top">
        <div class="hg-brand-logo-wrap">
          ${logoFallback}
        </div>

        <div class="hg-brand-head">
          <h2 class="hg-popup-name">${hgEsc(brand.name)}</h2>
          ${chipsHtml}
          ${desc ? `<p class="hg-popup-desc">${hgEsc(desc)}</p>` : `<p class="hg-muted">${tUI("ui.popup.noDescriptionYet", "Ingen beskrivelse ennå.")}</p>`}
        </div>
      </div>

      ${renderBrandAssetCredit(brand,pt)}
      ${aliasesHtml}
      ${tagsHtml}
      ${placesHtml}
      ${relatedBrandsHtml}
    </div>
  `;

  makePopup(html, "brand-popup");

  if (!currentPopup) return;

  currentPopup.querySelectorAll("[data-place]").forEach(btn => {
    btn.onclick = () => {
      const placeId = String(btn.dataset.place || "").trim();
      const pl = (Array.isArray(window.PLACES) ? window.PLACES : []).find(
        x => String(x.id || "").trim() === placeId
      );
      if (pl) {
        closePopup();
        window.showPlacePopup?.(pl);
      }
    };
  });

  currentPopup.querySelectorAll("[data-brand]").forEach(btn => {
    btn.onclick = () => {
      const nextBrandId = String(btn.dataset.brand || "").trim();
      if (!nextBrandId) return;
      closePopup();
      window.showBrandPopup?.(nextBrandId, place);
    };
  });
};

// ============================================================
// EVENTS SECTION (kun steds-popup — events er sted-baserte)
// ============================================================
function renderEventsSection(events) {
  if (!Array.isArray(events) || !events.length) return "";

  // Sortér: ongoing først, så upcoming (nærmest i tid), så past (nyest først).
  const now = Date.now();
  const withMeta = events.map(evt => {
    const startMs = evt?.start ? Date.parse(evt.start) : NaN;
    const endMs = evt?.end ? Date.parse(evt.end) : NaN;
    let phase = "other";
    if (evt?.status === "ongoing") phase = "ongoing";
    else if (Number.isFinite(startMs) && startMs > now) phase = "upcoming";
    else if (Number.isFinite(endMs) && endMs < now) phase = "past";
    else if (Number.isFinite(startMs) && startMs <= now && (!Number.isFinite(endMs) || endMs >= now)) phase = "ongoing";
    return { evt, startMs, endMs, phase };
  });

  const order = { ongoing: 0, upcoming: 1, past: 2, other: 3 };
  withMeta.sort((a, b) => {
    if (order[a.phase] !== order[b.phase]) return order[a.phase] - order[b.phase];
    if (a.phase === "past") return (b.startMs || 0) - (a.startMs || 0);
    return (a.startMs || Infinity) - (b.startMs || Infinity);
  });

  const items = withMeta.slice(0, 6).map(({ evt, startMs, phase }) => {
    const title = wkEsc(String(evt.title || "Uten tittel"));
    const dateStr = Number.isFinite(startMs)
      ? new Date(startMs).toLocaleString("nb-NO", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
      : "";
    const organizer = evt.organizer ? wkEsc(String(evt.organizer)) : "";
    const category = evt.category ? wkEsc(String(evt.category)) : "";
    const description = evt.description ? wkEsc(String(evt.description)) : "";
    const sourceUrl = evt.source_url ? String(evt.source_url) : "";
    const phaseLabels = {
      ongoing: tUI("ui.events.phase.now", "Pågår nå"),
      upcoming: tUI("ui.events.phase.upcoming", "Kommer"),
      past: tUI("ui.events.phase.past", "Tidligere")
    };
    const phaseLabel = phaseLabels[phase] || "";

    return `
      <article class="pc-event is-${phase}">
        <div class="pc-event-top">
          <span class="pc-event-phase">${wkEsc(phaseLabel)}</span>
          ${dateStr ? `<span class="pc-event-date">${wkEsc(dateStr)}</span>` : ""}
        </div>
        <div class="pc-event-title">${title}</div>
        ${category || organizer ? `<div class="pc-event-meta">
          ${category ? `<span class="pc-event-category">${category}</span>` : ""}
          ${organizer ? `<span class="pc-event-organizer">${organizer}</span>` : ""}
        </div>` : ""}
        ${description ? `<div class="pc-event-desc">${description}</div>` : ""}
        ${sourceUrl ? `<a href="${wkEsc(sourceUrl)}" target="_blank" rel="noopener" class="pc-event-source">Les mer →</a>` : ""}
      </article>
    `;
  }).join("");

  const more = withMeta.length > 6 ? `<div class="pc-events-more">+${withMeta.length - 6} flere</div>` : "";

  return `
    <div class="hg-section hg-section-events">
      <h3>Det skjer her</h3>
      <div class="pc-events-list">${items}</div>
      ${more}
    </div>
  `;
}

// ============================================================
// STORIES SECTION — korte historier knyttet til steder og folk.
// Designintensjon: la historiene leses. Ingen quiz, ingen gaming.
// Full prosa, år i fokus, og klikkbare relasjonschips til andre
// popups. Små kule historier, rett på.
// ============================================================
function renderStoriesSection(stories) {
  if (!Array.isArray(stories) || !stories.length) return "";

  const PEOPLE = Array.isArray(window.PEOPLE) ? window.PEOPLE : [];
  const PLACES = Array.isArray(window.PLACES) ? window.PLACES : [];

  function peopleChip(pid) {
    const p = PEOPLE.find(x => String(x?.id || "").trim() === String(pid).trim());
    const label = p?.name || pid;
    return `<button type="button" class="pc-story-chip" data-person="${wkEsc(String(pid))}">${wkEsc(label)}</button>`;
  }

  function placeChip(plid) {
    const p = PLACES.find(x => String(x?.id || "").trim() === String(plid).trim());
    const label = p?.name || plid;
    return `<button type="button" class="pc-story-chip" data-place="${wkEsc(String(plid))}">${wkEsc(label)}</button>`;
  }

  const items = stories.map(st => {
    // Foretrekk full story-prosa. Bruk summary som intro-blurb kun når
    // den skiller seg fra story (ellers vil vi ikke dobbel-vise).
    const fullStory = String(st.story || "").trim();
    const summary = String(st.summary || "").trim();
    const hasBoth = fullStory && summary && summary !== fullStory;
    const bodyText = fullStory || summary;

    const dateLabel = String(st.dating?.label ?? st.year ?? "").trim();
    const year = dateLabel ? `<div class="pc-story-year-badge">${wkEsc(dateLabel)}</div>` : "";

    const related = [];
    const relPeople = Array.isArray(st.related_people) ? st.related_people : [];
    const relPlaces = Array.isArray(st.related_places) ? st.related_places : [];
    relPeople.forEach(pid => { if (pid) related.push(peopleChip(pid)); });
    relPlaces.forEach(plid => { if (plid) related.push(placeChip(plid)); });

    const tags = Array.isArray(st.tags) ? st.tags.filter(Boolean) : [];
    const tagsHtml = tags.length
      ? `<div class="pc-story-tags">${tags.map(t => `<span class="pc-story-tag">#${wkEsc(String(t))}</span>`).join("")}</div>`
      : "";

    const sources = Array.isArray(st.sources) ? st.sources : [];
    const sourceLinks = sources.slice(0, 3).map(src => {
      const url = src?.url || "";
      const title = src?.title || src?.author || url;
      return url
        ? `<a href="${wkEsc(url)}" target="_blank" rel="noopener" class="pc-story-source">${wkEsc(title)}</a>`
        : `<span class="pc-story-source">${wkEsc(title)}</span>`;
    }).join(" · ");

    return `
      <article class="pc-story" data-story-id="${wkEsc(String(st.id || ""))}">
        <header class="pc-story-header">
          ${year}
          <h4 class="pc-story-title">${wkEsc(String(st.title || ""))}</h4>
        </header>
        ${hasBoth ? `<p class="pc-story-lede">${wkEsc(summary)}</p>` : ""}
        <div class="pc-story-body">${wkEsc(bodyText)}</div>
        ${related.length ? `<div class="pc-story-related">${related.join("")}</div>` : ""}
        ${tagsHtml}
        ${sourceLinks ? `<footer class="pc-story-sources">${sourceLinks}</footer>` : ""}
      </article>
    `;
  }).join("");

  return `
    <div class="hg-section hg-section-stories">
      <h3>Fortellinger</h3>
      <div class="pc-stories-list">${items}</div>
    </div>
  `;
}

// ============================================================
// 3. PERSON-POPUP
// ============================================================
// Legacy popup and reward card have no adjacent-credit/full-image contract.
// The V2 profile supports the actual credited original after Continue.
function legacyPopupPortraitRequiresContext(person) {
  return person?.imageMeta?.adjacentCredit === true || person?.imageMeta?.preserveFullImage === true;
}

window.showPersonPopup = function(person) {
  if (!person) return;

  // History Go read-signal: åpning av personprofil teller som open_person/read_profile,
  // og personens fortellinger som read_story. Civication-broen leser hg_reads_v1.
  try {
    window.HGReads?.recordPerson?.({ personId: person.id });
    (window.HGStories?.getByPerson?.(person.id) || []).forEach(function (st) {
      window.HGReads?.recordStory?.({ storyId: st && st.id, personId: person.id, placeId: st && st.place_id });
    });
  } catch {}

  const face    = person.image;      // portrett
  const cardImg = person.imageCard;  // kortbilde
  const works   = person.works || [];
  const wiki    = person.wiki || "";
  const kind = String(person.kind || "").trim();
  const kindLabel =
  kind === "ikon" ? "Ikon" :
  kind === "institusjonsbærer" ? tUI("ui.person.kind.institutionBearer", "Institusjonsbærer") :
  kind === "kontekst" ? "Kontekst" : "";
  
  const categoryId =
    person.category ||
    (Array.isArray(person.tags) && person.tags.length ? person.tags[0] : null);

  const completed = hasCompletedQuiz(person.id);
  const knowledgeBlocks =
    completed && categoryId ? getInlineKnowledgeFor(categoryId, person.id) : null;
  const triviaList =
    completed && categoryId ? getInlineTriviaFor(categoryId, person.id) : [];

  // Finn steder knyttet til personen
  const placeMatches = getPlacesForPerson(person.id);

  // OBSERVASJONER (person)
  const observations = getObservationsForTarget(person.id, "person");
  const obsHtml = renderObsList(observations);

    // VUNDERKAMRE
  const chambersHtml = (typeof wonderChambersForPerson === "function")
    ? wonderChambersForPerson(person)
    : "";
  
  const html = `
    <article class="hg-modal">
      <header class="hg-modal-header">
        <h2 class="hg-popup-name hg-modal-title">${person.name}</h2>
        ${kindLabel ? `<p class="hg-popup-cat hg-modal-meta">${hgEsc(kindLabel)}</p>` : ``}
      </header>
      <div class="hg-modal-body">
        ${legacyPopupPortraitRequiresContext(person) ? "" : `<img src="${face}" class="hg-popup-face">
        <img src="${cardImg}" class="hg-popup-cardimg">`}

      <div class="hg-section">
        <h3>Verk</h3>
      ${
      works.length
        ? `<ul class="hg-works">${works.map(w => `<li>${w}</li>`).join("")}</ul>`
        : `<p class="hg-muted">${tUI("ui.popup.noRegisteredWorks", "Ingen registrerte verk.")}</p>`
        }
        <button class="hg-quiz-btn" data-quiz="${person.id}">Ta quiz</button>
        
    </div>


      <div class="hg-section">
        <h3>Om personen</h3>
        <p class="hg-wiki">${wiki}</p>
      </div>
  ${chambersHtml}
      <div class="hg-section">
        <h3>Steder</h3>
        ${
          placeMatches.length
            ? `<div class="hg-places">
                ${placeMatches
                  .map(pl => `<div class="hg-place" data-place="${pl.id}">📍 ${pl.name}</div>`)
                  .join("")}
              </div>`
            : `<p class="hg-muted">${tUI("ui.popup.noPlaceConnection", "Ingen stedstilknytning.")}</p>`
        }
      </div>

      <!-- Fortellinger -->
      ${renderStoriesSection(window.HGStories?.getByPerson?.(person.id) || [])}

      <!-- Samtale & notat -->
      <div class="hg-section">
        <h3>${hgEsc(tUI("ui.person.conversationNotes", "Samtale & notat"))}</h3>
        <div class="hg-actions-row">
          <button class="hg-ghost-btn" data-chat-person="${hgEscAttr(person.id)}">
            💬 ${hgEsc(tfUI("ui.person.talkWith", "Snakk med {name}", { name: person.name }))}
          </button>
          <button class="hg-ghost-btn" data-note-person="${hgEscAttr(person.id)}">
            📝 ${hgEsc(tUI("ui.person.note", "Notat"))}
          </button>
        </div>
      </div>

      <!-- Observasjoner -->
      <div class="hg-section">
        <h3>${tUI("ui.observations.title", "Observasjoner")}</h3>
        ${obsHtml}
      </div>

      ${
        completed && (knowledgeBlocks || triviaList.length)
          ? `
      <div class="hg-section">
        <h3>${tUI("ui.knowledge.knowledge", "Kunnskap")}</h3>
        ${
          knowledgeBlocks
            ? Object.entries(knowledgeBlocks)
                .map(([dim, items]) => `
                  <strong>${dim}</strong>
                  <ul>
                    ${items
                      .map(i => `<li><strong>${i.topic}:</strong> ${i.text || i.knowledge || ""}</li>`)
                      .join("")}
                  </ul>
                `)
                .join("")
            : `<p class="hg-muted">${tUI("ui.knowledge.noneRegisteredYet", "Ingen kunnskap registrert ennå.")}</p>`
        }
      </div>

      <div class="hg-section">
        <h3>Funfacts</h3>
        ${
          triviaList.length
            ? `<ul>${triviaList.map(t => `<li>${t}</li>`).join("")}</ul>`
            : `<p class="hg-muted">${tUI("ui.trivia.noneYet", "Ingen funfacts ennå.")}</p>`
        }
      </div>
          `
          : ""
      }
      </div>
    </article>
  `;

  makePopup(html, "person-popup");

  enhanceQuizButton(currentPopup.querySelector(`[data-quiz="${person.id}"]`), person.id);

  currentPopup.querySelectorAll("[data-place]").forEach(btn => {
    btn.onclick = () => {
      const place = PLACES.find(x => x.id === btn.dataset.place);
      closePopup();
      showPlacePopup(place);
    };
  });
};


// ============================================================
// 4. STEDS-POPUP
// ============================================================
function wkEsc(s){
  return String(s ?? "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function renderWonderkammerSection(chambers, title = "Wonderkammer") {
  const list = Array.isArray(chambers) ? chambers : [];
  if (!list.length) {
    return `
      <div class="hg-section">
        <h3>${wkEsc(title)}</h3>
        <p class="hg-muted">Ingen Wonderkammer-koblinger ennå.</p>
      </div>
    `;
  }

  // Støtter både string-id og obj-varianter
  const rows = list.map((c) => {
    const id = String(c?.id ?? c?.entry_id ?? c ?? "").trim();
    if (!id) return "";

    const label =
      String(c?.title ?? c?.label ?? c?.name ?? id).trim();

    return `
      <li style="margin:8px 0;">
        <button class="hg-rel-link" data-wk="${wkEsc(id)}">
          <strong>${wkEsc(label)}</strong>
        </button>
      </li>
    `;
  }).join("");

  return `
    <div class="hg-section">
      <h3>${wkEsc(title)}</h3>
      <ul class="hg-rel-list" style="margin:0;padding-left:0;list-style:none;">
        ${rows || `<li><p class="hg-muted">Ingen Wonderkammer-koblinger ennå.</p></li>`}
      </ul>
    </div>
  `;
}

function renderWonderkammerDossier(doc) {
  if (!doc || typeof doc !== "object") return "";

  const one = String(doc?.summary?.one_liner || "").trim();

  const facts = Array.isArray(doc?.facts) ? doc.facts : [];
  const factsTop = facts.slice(0, 4);

  const factHtml = factsTop.length
    ? `<ul class="hg-rel-list" style="margin:0;padding-left:0;list-style:none;">
        ${factsTop.map(f => {
          const label = String(f?.label || "").trim();
          const val = String(f?.value || "").trim();
          if (!label && !val) return "";
          return `<li style="margin:8px 0;"><strong>${wkEsc(label || tUI("ui.wonderkammer.facts", "Fakta"))}</strong>: ${wkEsc(val)}</li>`;
        }).join("")}
      </ul>`
    : `<p class="hg-muted">${wkEsc(tUI("ui.wonderkammer.noFactsYet", "Ingen fakta ennå."))}</p>`;

  return `
    <div class="hg-section">
      ${one ? `<p style="margin:0 0 10px;">${wkEsc(one)}</p>` : ""}
      ${factHtml}
    </div>
  `;
}

window.showPlacePopup = function(place) {
  if (!place) return;
  if (typeof window.HG_I18N?.localizePlace === "function") {
    place = window.HG_I18N.localizePlace(place);
  }

  // History Go read-signal: fortellingene som vises for stedet teller som read_story.
  // Civication-broen matcher hg_reads_v1.stories på placeId.
  try {
    (window.HGStories?.getByPlace?.(place.id) || []).forEach(function (st) {
      window.HGReads?.recordStory?.({ storyId: st && st.id, placeId: place.id });
    });
  } catch {}

  // RIKTIG: kun stedsbilde
  const img = place.image || "";

  const rels = window.REL_BY_PLACE?.[place.id] || [];

const peopleHere = (typeof getPeopleForPlace === "function")
  ? getPeopleForPlace(place.id)
  : [];
  
  const categoryId = place.category || null;
  const completed = hasCompletedQuiz(place.id);
  const knowledgeBlocks =
    completed && categoryId ? getInlineKnowledgeFor(categoryId, place.id) : null;
  const triviaList =
    completed && categoryId ? getInlineTriviaFor(categoryId, place.id) : [];

  // OBSERVASJONER (place)
  const observations = getObservationsForTarget(place.id, "place");
  const obsHtml = renderObsList(observations);
    // VUNDERKAMRE
  const chambersHtml = (typeof wonderChambersForPlace === "function")
    ? wonderChambersForPlace(place)
    : "";

  const wkChambers = window.WK_BY_PLACE?.[place.id] || [];
  const wkHtml = wkChambers.length
  ? renderWonderkammerSection(wkChambers, "Wonderkammer")
  : "";
  
  const html = `
    <article class="hg-modal">
      <header class="hg-modal-header">
      <h3 class="hg-popup-title hg-modal-title">${place.name}</h3>
      <p class="hg-popup-cat hg-modal-meta">${place.category || ""}</p>
      </header>
      <div class="hg-modal-body">
      <img src="${img}" class="hg-popup-img">
      <p class="hg-popup-desc">${place.desc || ""}</p>

      <button class="hg-quiz-btn" data-quiz="${place.id}">Ta quiz</button>

      ${wkHtml}
      ${chambersHtml}
    
      ${
        peopleHere.length
          ? `<div class="hg-popup-subtitle">Personer</div>
             <div class="hg-popup-people">
               ${peopleHere
                 .map(
                   pr => `
                 <div class="hg-popup-face" data-person="${pr.id}">
                   <img src="${pr.imageCard}">
                 </div>
               `
                 )
                 .join("")}
             </div>`
          : ""
      }

      ${
        completed && (knowledgeBlocks || triviaList.length)
          ? `
      <div class="hg-section">
        <h3>${tUI("ui.knowledge.knowledge", "Kunnskap")}</h3>
        ${
          knowledgeBlocks
            ? Object.entries(knowledgeBlocks)
                .map(
                  ([dim, items]) => `
                  <strong>${dim}</strong>
                  <ul>
                    ${items
                      .map(i => `<li><strong>${i.topic}:</strong> ${i.text}</li>`)
                      .join("")}
                  </ul>
                `
                )
                .join("")
            : `<p class="hg-muted">${tUI("ui.knowledge.noneRegisteredYet", "Ingen kunnskap registrert ennå.")}</p>`
        }
      </div>

      <div class="hg-section">
        <h3>Funfacts</h3>
        ${
          triviaList.length
            ? `<ul>${triviaList.map(t => `<li>${t}</li>`).join("")}</ul>`
            : `<p class="hg-muted">${tUI("ui.trivia.noneYet", "Ingen funfacts ennå.")}</p>`
        }
      </div>
          `
          : ""
      }

      <!-- Events -->
      ${renderEventsSection(window.HGEvents?.getByPlace?.(place.id) || [])}

      <!-- Fortellinger -->
      ${renderStoriesSection(window.HGStories?.getByPlace?.(place.id) || [])}

      <div class="hg-section">
        <h3>${tUI("ui.observations.title", "Observasjoner")}</h3>
        ${obsHtml}
      </div>
      </div>
    </article>
  `;
  makePopup(html, "place-popup");

  enhanceQuizButton(currentPopup.querySelector(`[data-quiz="${place.id}"]`), place.id);
};


// ============================================================
// HGNavigator (BY) — 3 dimensjoner: gå / historie / forstå
// Bruker: emner_by.json, emnekart_by.json, fagkart_by_oslo.json, quiz_by.json
// ============================================================
const HGNavigator = (() => {
  const cache = {
    by: {
      loaded: false,
      fagkart: null,
      emnekart: null,
      emner: [],
      quiz: [],
      stories: []   // optional
    }
  };

  async function loadJSON(path) {
    const r = await fetch(path, { cache: "no-store" });
    if (!r.ok) throw new Error(`${r.status} ${path}`);
    return await r.json();
  }

  async function ensureByLoaded() {
    if (cache.by.loaded) return;

    // tilpass paths til din struktur:
    cache.by.fagkart  = await loadJSON("data/fagkart_by_oslo.json");
    cache.by.emnekart = await loadJSON("data/emnekart_by.json");
    cache.by.emner    = await loadJSON("data/emner_by.json");
    cache.by.quiz     = await loadJSON("data/quiz_by.json");

    // optional: stories (hvis fil finnes)
    try {
      cache.by.stories = await loadJSON("data/stories_by.json");
    } catch {
      cache.by.stories = [];
    }

    cache.by.loaded = true;
  }

  function uniq(arr) { return [...new Set((arr || []).filter(Boolean).map(String))]; }

  // -------------------------
  // 🧭 Romlig neste (sted)
  // -------------------------
  function pickSpatialNext(place, ctx = {}) {
    // “romlig neste” er alltid sted.
    // Vi bruker: nearby (hvis du har) ellers null.
    const nearby = Array.isArray(ctx.nearbyPlaces) ? ctx.nearbyPlaces : [];
    const next = nearby.find(p => p && p.id && String(p.id) !== String(place.id)) || null;

    if (!next) return null;
    return {
      type: "spatial",
      place_id: next.id,
      label: next.name || next.id,
      why: tUI("ui.nextup.reason.nearby", "I nærheten")
    };
  }

  // -------------------------
  // 📖 Narrativ neste (story beat)
  // -------------------------
  function pickNarrativeNext(place, byData) {
    const stories = byData.stories || [];
    if (!stories.length) return null;

    const placeId = String(place.id);

    // Finn story-beat hvor place_id matcher, og ta next_place_id
    for (const st of stories) {
      const beats = Array.isArray(st.beats) ? st.beats : [];
      const beat = beats.find(b => String(b.place_id || "") === placeId);
      if (beat && beat.next_place_id) {
        return {
          type: "narrative",
          story_id: st.id,
          label: st.title || tUI("ui.nextup.reason.continueStory", "Fortsett historien"),
          next_place_id: String(beat.next_place_id),
          why: tUI("ui.nextup.reason.nextChapter", "Neste kapittel")
        };
      }
    }
    return null; // ingen story => ikke vis
  }

  // -------------------------
  // 🧠 Begrepsmessig neste (emne fra fagkart)
  // Logikk (uten gjetting):
  // - samle core_concepts fra relevante quiz-spørsmål (personer knyttet til stedet)
  // - match mot emner_by.core_concepts
  // -------------------------
  function pickConceptNext(place, personsHere, byData) {
    const emner = byData.emner || [];
    const quiz  = byData.quiz || [];

    // 1) finn quiz-items for personer her (quiz_by har personId + core_concepts + emne_id)  [oai_citation:5‡quiz_by.json](sediment://file_00000000b6d07243b2aa58bfca7023d1)
    const personIds = new Set((personsHere || []).map(p => String(p.id)));
    const relatedQuiz = quiz.filter(q => q && q.personId && personIds.has(String(q.personId)));

    // 2) samle concepts fra quiz (kurert i data)
    const concepts = uniq(relatedQuiz.flatMap(q => Array.isArray(q.core_concepts) ? q.core_concepts : []));

    if (!concepts.length) return null; // ingen concepts => ikke vis

    // 3) score emner_by på overlap i core_concepts  [oai_citation:6‡emner_by.json](sediment://file_00000000cf3c7243990459177610100e)
    let best = null;
    let bestScore = 0;

    for (const e of emner) {
      const eConcepts = Array.isArray(e.core_concepts) ? e.core_concepts.map(String) : [];
      let overlap = 0;
      for (const c of concepts) if (eConcepts.includes(c)) overlap++;
      if (overlap > bestScore) { bestScore = overlap; best = e; }
    }

    if (!best || bestScore < 2) return null; // terskel: “må faktisk bære resonnement”

    return {
      type: "concept",
      emne_id: best.emne_id,
      label: best.title || tUI("ui.nextup.reason.understandMore", "Forstå mer"),
      why: tfUI("ui.nextup.conceptsCount", "Begreper ×{count}", { count: bestScore })
    };
  }

  // -------------------------
  // Public API
  // -------------------------
  async function buildForPlace(place, ctx = {}) {
    await ensureByLoaded();

    const byData = cache.by;

    const spatial = pickSpatialNext(place, ctx);

    const narrative = pickNarrativeNext(place, byData);

    const concept = pickConceptNext(place, ctx.personsHere || [], byData);

    return { spatial, narrative, concept };
  }

  return { buildForPlace, ensureByLoaded };
})();





// ============================================================
// 7. REWARD-POPUPS + KONFETTI
// ============================================================
function launchConfetti() {
  const duration = 900;
  const end = Date.now() + duration;

  (function frame() {
    const timeLeft = end - Date.now();
    if (timeLeft <= 0) return;

    const count = 12;

    for (let i = 0; i < count; i++) {
      const particle = document.createElement("div");
      particle.className = "confetti-particle";

      const colors = ["#f6c800", "#ff66cc", "#ffb703", "#4caf50", "#c77dff"];
      particle.style.backgroundColor =
        colors[Math.floor(Math.random() * colors.length)];

      particle.style.left = Math.random() * 100 + "vw";
      particle.style.animationDuration =
        0.7 + Math.random() * 0.6 + "s";

      document.body.appendChild(particle);
      setTimeout(() => particle.remove(), 1000);
    }

    requestAnimationFrame(frame);
  })();
}

window.showRewardPlace = function(place) {
  if (!place) return;

  const BASE = document.querySelector("base")?.href || "";
  const card =
    place.cardImage || place.image || `${BASE}bilder/kort/places/${place.id}.PNG`;

  const categoryId = getLastQuizCategoryId(place.id);
  const knowledgeBlocks =
    categoryId ? getInlineKnowledgeFor(categoryId, place.id) : null;
  const triviaList =
    categoryId ? getInlineTriviaFor(categoryId, place.id) : [];

  makePopup(
    `
      <div class="reward-center">
        <h2 class="reward-title">🎉 Gratulerer!</h2>
        <p class="reward-sub">Du har samlet kortet</p>

        <img id="rewardCardImg" src="${card}" class="reward-card-img">

        ${
          knowledgeBlocks || triviaList.length
            ? `
        <div class="hg-section">
          <h3>${tUI("ui.knowledge.knowledge", "Kunnskap")}</h3>
          ${
            knowledgeBlocks
              ? Object.entries(knowledgeBlocks)
                  .map(([dim, items]) => `
                    <strong>${dim}</strong>
                    <ul>
                      ${items.map(i => `<li><strong>${i.topic}:</strong> ${i.text}</li>`).join("")}
                    </ul>
                  `).join("")
              : `<p class="hg-muted">${tUI("ui.knowledge.noneRegisteredYet", "Ingen kunnskap registrert ennå.")}</p>`
          }
        </div>

        <div class="hg-section">
          <h3>Funfacts</h3>
          ${
            triviaList.length
              ? `<ul>${triviaList.map(t => `<li>${t}</li>`).join("")}</ul>`
              : `<p class="hg-muted">${tUI("ui.trivia.noneYet", "Ingen funfacts ennå.")}</p>`
          }
        </div>
            `
            : ""
        }

        <button class="reward-ok" data-close-popup>${tUI("ui.popup.continue", "Fortsett")}</button>
      </div>
    `,
    "reward-popup",
    () => {
      // ÅPNE NESTE POPUP ETTER "FORTSETT"
      if (typeof window.showPlacePopup === "function") {
        window.showPlacePopup(place);
      }
    }
  );

  launchConfetti();

  requestAnimationFrame(() => {
    const img = document.getElementById("rewardCardImg");
    if (img) img.classList.add("visible");
  });
};

window.showRewardPerson = function(person) {
  if (!person) return;

  const BASE = document.querySelector("base")?.href || "";
  const card = legacyPopupPortraitRequiresContext(person) ? "" :
    person.cardImage || person.image || `${BASE}bilder/kort/people/${person.id}.PNG`;

  const categoryId = getLastQuizCategoryId(person.id);
  const knowledgeBlocks =
    categoryId ? getInlineKnowledgeFor(categoryId, person.id) : null;
  const triviaList =
    categoryId ? getInlineTriviaFor(categoryId, person.id) : [];

  makePopup(
    `
      <div class="reward-center">
        <h2 class="reward-title">🎉 Gratulerer!</h2>
        <p class="reward-sub">Du har samlet kortet</p>

        ${card ? `<img id="rewardCardImg" src="${card}" class="reward-card-img">` : `<p class="reward-sub">${hgEsc(person.name || person.id)}</p>`}

        ${
          knowledgeBlocks || triviaList.length
            ? `
        <div class="hg-section">
          <h3>${tUI("ui.knowledge.knowledge", "Kunnskap")}</h3>
          ${
            knowledgeBlocks
              ? Object.entries(knowledgeBlocks)
                  .map(([dim, items]) => `
                    <strong>${dim}</strong>
                    <ul>
                      ${items.map(i => `<li><strong>${i.topic}:</strong> ${i.text}</li>`).join("")}
                    </ul>
                  `).join("")
              : `<p class="hg-muted">${tUI("ui.knowledge.noneRegisteredYet", "Ingen kunnskap registrert ennå.")}</p>`
          }
        </div>

        <div class="hg-section">
          <h3>Funfacts</h3>
          ${
            triviaList.length
              ? `<ul>${triviaList.map(t => `<li>${t}</li>`).join("")}</ul>`
              : `<p class="hg-muted">${tUI("ui.trivia.noneYet", "Ingen funfacts ennå.")}</p>`
          }
        </div>
            `
            : ""
        }

        <button class="reward-ok" data-close-popup>${tUI("ui.popup.continue", "Fortsett")}</button>
      </div>
    `,
    "reward-popup",
    () => {
      // ÅPNE NESTE POPUP ETTER "FORTSETT"
      if (typeof window.showPersonPopup === "function") {
        window.showPersonPopup(person);
      }
    }
  );

  launchConfetti();

  requestAnimationFrame(() => {
    const img = document.getElementById("rewardCardImg");
    if (img) img.classList.add("visible");
  });
};

// ============================================================
// 8. ESC = LUKK
// ============================================================
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && currentPopup) closePopup();
});


function hgEsc(s){
  return String(s ?? "")
    .replaceAll("&","&amp;")
    .replaceAll("<","&lt;")
    .replaceAll(">","&gt;")
    .replaceAll('"',"&quot;")
    .replaceAll("'","&#039;");
}

function hgEscAttr(s){
  return hgEsc(s).replaceAll("\n", " ").trim();
}

