// CivicationHistoryGoPlaceLayer.js
// Lett History Go place-lag oppå Civication-SVG-kartet.
// Viser bare miniatyrbygg/klosser, ikke stedsnavn på kartet.
(function () {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";
  const MAP_RETURN_KEY = "hg_civi_map_return_v1";
  const MAP_RETURN_ENTRY_KEY = "civicationMapReturnEntry";
  const MAP_RETURN_TAB_KEY = "hg_civi_map_return_tab_v1";
  const MAP_RETURN_MAX_AGE = 30 * 60 * 1000;
  const LAYER_ID = "civi-map-hg-places";

  const OSLO_BOUNDS = { minLat: 59.80, maxLat: 60.02, minLon: 10.55, maxLon: 10.90 };
  const OSLO_FILTER = { minLat: 59.75, maxLat: 60.10, minLon: 10.45, maxLon: 11.00 };

  // Mindre enn Claudes første versjon (30 / 120 / alle), for å unngå støy og iPad-krasj.
  const LOW_ZOOM_LIMIT = 18;
  const MID_ZOOM_LIMIT = 45;
  const HIGH_ZOOM_LIMIT = 80;

  let _places = null;
  let _loadStarted = false;
  let _renderQueued = false;
  let _zoomRenderTimer = null;
  let _lastRenderedBucket = null;
  let _placeMenu = null;
  let _activeMenuPlace = null;
  let _activeAppointmentId = "";
  let _menuReturnFocus = null;
  let _peopleRequestToken = 0;

  const node = (tag) => document.createElementNS(SVG_NS, tag);
  const num = (v) => {
    if (v == null || (typeof v === "string" && !v.trim()) || typeof v === "boolean") return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  };
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  function host() { return document.getElementById("civiMapWorld"); }
  function svgEl() {
    const h = host();
    return h ? h.querySelector("svg") : null;
  }

  function el(tag, attrs) {
    const n = node(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, String(v)));
    return n;
  }

  function ensureLayer(svg) {
    let layer = svg.querySelector("#" + LAYER_ID);
    if (layer) return layer;

    layer = node("g");
    layer.setAttribute("id", LAYER_ID);
    layer.setAttribute("class", "civi-hg-place-layer");

    const before = svg.querySelector("#civi-map-labels") || svg.querySelector("#civi-map-state");
    if (before) svg.insertBefore(layer, before);
    else svg.appendChild(layer);
    return layer;
  }

  function normalize(place) {
    return {
      id: place && place.id,
      name: place && (place.name || place.title || place.id),
      category: (place && place.category) || "unknown",
      lat: num(place && place.lat),
      lon: num(place && place.lon),
      civiMap: (place && place.civiMap) || null,
      raw: place || {}
    };
  }

  function inBox(place, box) {
    return place.lat != null && place.lon != null &&
      place.lat >= box.minLat && place.lat <= box.maxLat &&
      place.lon >= box.minLon && place.lon <= box.maxLon;
  }

  function isOslo(place) {
    if (inBox(place, OSLO_FILTER)) return true;
    const civiMap = place.civiMap || {};
    if (String(civiMap.region || "").toLowerCase() === "oslo") return true;
    if (String(place.raw.city || "").toLowerCase() === "oslo") return true;
    return false;
  }

  function projectOsloLatLonToCiviXY(place) {
    const civiMap = place.civiMap || {};
    if (typeof civiMap.x === "number" && typeof civiMap.y === "number" &&
        civiMap.x >= 0 && civiMap.x <= 1 && civiMap.y >= 0 && civiMap.y <= 1) {
      return { x: civiMap.x, y: civiMap.y, source: "manual" };
    }
    if (place.lat == null || place.lon == null) return null;

    const x = clamp((place.lon - OSLO_BOUNDS.minLon) / (OSLO_BOUNDS.maxLon - OSLO_BOUNDS.minLon), 0.04, 0.96);
    const rawY = 1 - ((place.lat - OSLO_BOUNDS.minLat) / (OSLO_BOUNDS.maxLat - OSLO_BOUNDS.minLat));
    const y = clamp(0.18 + rawY * 0.74, 0.08, 0.94);
    return { x, y, source: "projected" };
  }

  const ASSET_ALIASES = {
    opera: "theatre_miniature",
    barcode: "skyline_miniature",
    skyline: "skyline_miniature",
    museum: "museum_miniature",
    library: "library_miniature",
    parliament: "civic_miniature",
    storting: "civic_miniature",
    cityhall: "civic_miniature",
    radhus: "civic_miniature",
    rådhus: "civic_miniature",
    theatre: "theatre_miniature",
    theater: "theatre_miniature",
    club: "theatre_miniature",
    venue: "theatre_miniature",
    stadium: "stadium_miniature",
    tower: "tower_miniature",
    warehouse: "factory_miniature",
    port: "waterfront_miniature",
    harbor: "waterfront_miniature",
    harbour: "waterfront_miniature",
    rail: "station_miniature",
    skate: "skatepark_miniature",
    skatepark: "skatepark_miniature",
    park: "park_miniature",
    generic_kultur: "theatre_miniature",
    generic_butikk: "commerce_miniature",
    generic_industri: "factory_miniature",
    generic_bolig: "block_miniature"
  };

  function normalizeAssetType(value) {
    const key = String(value || "").trim().toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_").replace(/[\/]+/g, "_");
    if (!key) return null;
    return ASSET_ALIASES[key] || key;
  }

  function resolveAssetType(place) {
    const civiMap = place.civiMap || {};
    const explicit = normalizeAssetType(civiMap.assetType) || normalizeAssetType(place.raw.mapAssetType);
    if (explicit) return explicit;

    const hay = `${place.id || ""} ${place.name || ""}`.toLowerCase();
    if (/barcode|skyline/.test(hay)) return "skyline_miniature";
    if (/rådhus|radhus|storting|parlament|parliament/.test(hay)) return "civic_miniature";
    if (/stadion|arena/.test(hay)) return "stadium_miniature";
    if (/museum|galleri/.test(hay)) return "museum_miniature";
    if (/bibliotek/.test(hay)) return "library_miniature";
    if (/opera|teater|scene|konserthus|kino|klubb/.test(hay)) return "theatre_miniature";
    if (/stasjon|t-bane|jernbane|holdeplass/.test(hay)) return "station_miniature";
    if (/kirke|kapell|domkirke/.test(hay)) return "church_miniature";
    if (/festning|slott|borg|skanse/.test(hay)) return "fortress_miniature";
    if (/skate|rullebrett/.test(hay)) return "skatepark_miniature";
    if (/lekeplass/.test(hay)) return "playground_miniature";
    if (/park|hage|skog|mark|lund|ås/.test(hay)) return "park_miniature";
    if (/brygge|havn|kai|fjord|vann|dam|tjern/.test(hay)) return "waterfront_miniature";
    if (/butikk|handel|marked|magasin/.test(hay)) return "commerce_miniature";
    if (/fabrikk|verksted|lager|logistikk|industri/.test(hay)) return "factory_miniature";

    switch (String(place.category || "").toLowerCase()) {
      case "sport": return "sports_field_miniature";
      case "kunst": return "museum_miniature";
      case "litteratur": return "library_miniature";
      case "musikk":
      case "film":
      case "film_tv":
      case "popkultur": return "theatre_miniature";
      case "natur": return "park_miniature";
      case "politikk":
      case "media": return "civic_miniature";
      case "vitenskap":
      case "psykologi": return "school_miniature";
      case "subkultur": return "street_miniature";
      case "by": return "block_miniature";
      default: return "default_miniature";
    }
  }

  function getZoom() {
    try { return (window.CivicationMapZoom && window.CivicationMapZoom.getZoom()) || 1; }
    catch (e) { return 1; }
  }

  function zoomBucket(zoom) {
    if (zoom > 2.2) return "high";
    if (zoom > 1.4) return "mid";
    return "low";
  }

  function priorityOf(place) {
    const cm = place.civiMap || {};
    if (typeof cm.priority === "number") return cm.priority;

    const hay = `${place.id || ""} ${place.name || ""}`.toLowerCase();
    const asset = resolveAssetType(place);
    let score = 0;
    if (asset === "stadium_miniature" || asset === "skyline_miniature" || asset === "civic_miniature") score += 6;
    if (/sentrum|oslo_s|bjorvika|aker_brygge|akershus|bislett|national|storting|radhus|rådhus/.test(hay)) score += 4;
    if (place.raw.frontImage || place.raw.cardImage) score += 2;
    if (place.raw.quiz_profile) score += 1;
    return score;
  }

  function visibleSet(places, zoom) {
    const sorted = places.slice().sort((a, b) => priorityOf(b) - priorityOf(a));
    const bucket = zoomBucket(zoom);
    if (bucket === "high") return sorted.slice(0, Math.min(sorted.length, HIGH_ZOOM_LIMIT));
    if (bucket === "mid") return sorted.slice(0, Math.min(sorted.length, MID_ZOOM_LIMIT));
    return sorted.slice(0, Math.min(sorted.length, LOW_ZOOM_LIMIT));
  }

  function shape(g, assetType, category) {
    const color = categoryColor(category);
    const add = (child) => g.appendChild(child);

    add(el("ellipse", { cx: 0, cy: 4, rx: 8, ry: 3, class: "civi-hg-mini-shadow" }));

    if (assetType === "stadium_miniature") {
      add(el("ellipse", { cx: 0, cy: -1, rx: 12, ry: 7, class: "civi-hg-stone" }));
      add(el("ellipse", { cx: 0, cy: -1, rx: 8, ry: 4, class: "civi-hg-field" }));
      return;
    }

    if (assetType === "sports_field_miniature") {
      add(el("rect", { x: -10, y: -6, width: 20, height: 11, rx: 1.5, class: "civi-hg-field" }));
      return;
    }

    if (assetType === "park_miniature" || assetType === "playground_miniature") {
      add(el("ellipse", { cx: 0, cy: 0, rx: 10, ry: 5, class: assetType === "playground_miniature" ? "civi-hg-sand" : "civi-hg-green" }));
      add(el("circle", { cx: -3, cy: -6, r: 3, class: "civi-hg-tree" }));
      add(el("circle", { cx: 5, cy: -4, r: 2.4, class: "civi-hg-tree" }));
      return;
    }

    if (assetType === "waterfront_miniature") {
      add(el("rect", { x: -11, y: 0, width: 22, height: 5, class: "civi-hg-water" }));
      add(el("rect", { x: -9, y: -3, width: 18, height: 3, class: "civi-hg-quay" }));
      add(el("rect", { x: 3, y: -10, width: 7, height: 8, class: "civi-hg-base" }));
      return;
    }

    if (assetType === "skatepark_miniature" || assetType === "street_miniature") {
      add(el("rect", { x: -11, y: -3, width: 22, height: 7, rx: 1, class: "civi-hg-street" }));
      if (assetType === "skatepark_miniature") add(el("path", { d: "M -8 2 Q -4 -6 0 2 Q 4 -6 8 2", class: "civi-hg-fieldline-stroke" }));
      return;
    }

    if (assetType === "skyline_miniature") {
      [-7, -2, 3].forEach((x, i) => {
        const h = [17, 23, 14][i];
        add(el("rect", { x, y: -h, width: 4, height: h + 3, class: "civi-hg-base" }));
      });
      return;
    }

    if (assetType === "tower_miniature") {
      add(el("rect", { x: -3, y: -22, width: 6, height: 25, class: "civi-hg-base" }));
      return;
    }

    if (assetType === "fortress_miniature") {
      add(el("rect", { x: -10, y: -8, width: 20, height: 11, class: "civi-hg-stone" }));
      add(el("rect", { x: 5, y: -14, width: 6, height: 8, class: "civi-hg-stone" }));
      return;
    }

    // Standard lett bygning/kloss. Fargen settes som data-ring, men bygget er rolig og rent.
    add(el("rect", { x: -7, y: -10, width: 14, height: 13, rx: 1, class: "civi-hg-base" }));
    add(el("polygon", { points: "-8,-10 0,-15 8,-10", class: "civi-hg-roof" }));
    add(el("rect", { x: -4.5, y: -7, width: 2.2, height: 2.2, class: "civi-hg-window" }));
    add(el("rect", { x: 2.3, y: -7, width: 2.2, height: 2.2, class: "civi-hg-window" }));
    add(el("circle", { cx: 0, cy: 4.5, r: 1.8, fill: color, class: "civi-hg-mini-ring" }));
  }

  function categoryColor(category) {
    const colors = {
      by: "#dcbf97", sport: "#86be8f", kunst: "#c5a0e8", litteratur: "#9fb5ce",
      musikk: "#e8a0c0", historie: "#d8b27a", natur: "#7fc08a", subkultur: "#b48ed8",
      politikk: "#f1ce91", vitenskap: "#83aede", media: "#a0c8d8", film: "#d0a0e0",
      film_tv: "#d0a0e0", popkultur: "#e0b0d0", psykologi: "#a8c0d0"
    };
    return colors[category] || "#cfcfcf";
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function visitHistoryGoPlace(placeId) {
    if (placeId == null) return;
    // A map visit is a return trip, not a formal mission or a physical check-in.
    const place = _activeMenuPlace?.id === placeId ? _activeMenuPlace : placeFromInput(placeId);
    const minute = window.CivicationCalendar?.getClock?.()?.currentMinutes;
    const departureNotice = window.HGToastRuntime?.getActiveDepartureNotice?.();
    const pendingDeparture = !departureNotice && window.HGToastRuntime?.getPendingDepartureNotice?.();
    const entryToken = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    try {
      localStorage.setItem(MAP_RETURN_KEY, JSON.stringify({
        entry_token: entryToken,
        place_id: String(placeId), place_name: String(place?.name || placeId),
        category: place?.category,
        ...(_activeMenuPlace?.id === placeId && _activeAppointmentId ? { appointment_id: _activeAppointmentId } : {}),
        ...(Number.isInteger(minute) && minute >= 0 && minute < 1440 ? { clock_minute: minute } : {}),
        ...(pendingDeparture ? { pending_departure: pendingDeparture } : {}),
        ...(departureNotice ? { departure_notice: departureNotice } : {}),
        started_ts: Date.now()
      }));
      // Mark only the existing Civication history entry. No extra Back step
      // and no place, appointment, clock or location state in the URL.
      window.history.replaceState({ ...window.history.state, [MAP_RETURN_ENTRY_KEY]: entryToken }, "");
    } catch {}
    try { window.sessionStorage.setItem(MAP_RETURN_TAB_KEY, entryToken); } catch {}
    window.location.href = `index.html#/place/${encodeURIComponent(placeId)}`;
  }

  function getCatalogPlace(placeId) {
    const id = String(placeId);
    const loaded = (_places || []).find(place => String(place.id) === id);
    if (loaded) return loaded;
    const fallback = Array.isArray(window.PLACES) && window.PLACES.find(place => String(place?.id) === id);
    return fallback ? normalize(fallback) : null;
  }

  function placeFromInput(placeOrId) {
    if (placeOrId == null) return null;
    if (typeof placeOrId === "string" || typeof placeOrId === "number") {
      const id = String(placeOrId);
      return getCatalogPlace(id) || { id, name: id, category: "Sted", raw: {} };
    }

    const raw = placeOrId.raw && typeof placeOrId.raw === "object" ? placeOrId.raw : placeOrId;
    const normalized = normalize(raw);
    normalized.id = placeOrId.id || normalized.id;
    normalized.name = placeOrId.name || placeOrId.title || normalized.name;
    normalized.category = placeOrId.category || normalized.category;
    normalized.civiMap = placeOrId.civiMap || normalized.civiMap;
    ["availableActivities", "activities", "tasks", "actions"].forEach((key) => {
      if (placeOrId[key] != null) normalized[key] = placeOrId[key];
    });
    normalized.raw = raw;
    return normalized.id ? normalized : null;
  }

  // --- Civication kartidentitet (read-model) -------------------------------
  // Kobler stedmenyen til det curerte bykart-grunnlaget (window.CivicationCityMap).
  // Degraderer stille: er ikke read-modellen lastet/tilgjengelig, eller er stedet
  // ikke kartlagt, vises ingen rolleseksjon (get() gir null før load() fullfører).
  // Mapping codes describe the city model, not controls the player can use.
  // Only show labels we can explain in ordinary Norwegian.
  const PLACE_TYPES = {
    hill_park: "Park", large_public_square: "Torg", art_museum: "Kunstmuseum",
    public_library_landmark: "Bibliotek", ice_arena: "Ishall", stadium: "Stadion",
    stadium_neighborhood: "Idrett og byliv"
  };
  const PLACE_CATEGORIES = {
    by: "By og arkitektur", kunst: "Kunst", historie: "Historie", natur: "Natur",
    sport: "Idrett", vitenskap: "Vitenskap", musikk: "Musikk", litteratur: "Litteratur",
    naeringsliv: "Næringsliv", politikk: "Politikk", populaerkultur: "Populærkultur",
    subkultur: "Subkultur", film_tv: "Film og TV", media: "Medier", psykologi: "Psykologi"
  };
  const PLACE_INTROS = {
    park_as_social_infrastructure: "Stier opp mot utsikten, med plass til en pause underveis.",
    civic_event_square: "En åpen plass ved fjorden, brukt til festivaler og markeringer.",
    democratic_knowledge_meeting_house: "Et sted å lese, studere eller ta en rolig pause.",
    national_art_canon_institution: "Kunst fra flere epoker, samlet under samme tak.",
    monographic_waterfront_art_tower: "Edvard Munchs kunst i Bjørvika.",
    sport_identity_and_everyday_city_mix: "Idrett og store arrangementer midt i nabolaget.",
    athletics_record_stadium: "Friidrett og stevner på Bislett.",
    jordal_hockey_arena: "Ishockey og kampdager på Jordal."
  };
  const PLACE_TAGS = {
    walking: "Gåtur", rest: "Pause", training: "Trening", viewpoint: "Utsikt",
    public_reflection: "Et sted for ettertanke", family_life: "Familieliv",
    festival: "Festivaler", public_marking: "Markeringer", civic_identity: "Byliv",
    fjord_access: "Ved fjorden", crowd_gathering: "Folkeliv",
    knowledge: "Kunnskap", reading: "Lesing", public_rest: "Pause", study: "Studier",
    culture: "Kultur", art_observation: "Kunst", tourism: "Turisme", education: "Læring",
    city_symbol: "Landemerke", skyline_identity: "Landemerke", sport: "Idrett",
    event: "Arrangementer", student_life: "Studentliv", local_identity: "Nærmiljø",
    meeting_point: "Møtested", recreation: "Fritid", green_pause: "Grønn pause",
    park_life: "Parkliv", bathing: "Bading", street_life: "Gateliv", nightlife: "Uteliv",
    commerce: "Handel", local_commerce: "Lokal handel", work: "Arbeid",
    local_memory: "Lokalhistorie", worker_history: "Arbeiderhistorie",
    industrial_memory: "Industrihistorie", literary_memory: "Litteraturhistorie",
    historical_layer: "Historie", photo_point: "Fotomotiv"
  };
  function placeLabel(labels, value) {
    return Object.prototype.hasOwnProperty.call(labels, value) ? labels[value] : "";
  }

  function ensureCityMapLoaded() {
    const api = window.CivicationCityMap;
    if (!api || typeof api.load !== "function") return Promise.resolve(null);
    try {
      return Promise.resolve(api.load()).catch(() => null);
    } catch (error) {
      return Promise.resolve(null);
    }
  }

  function civicationCityMapEntry(place) {
    const api = window.CivicationCityMap;
    if (!api || typeof api.get !== "function") return null;
    const id = place && place.id != null ? String(place.id) : "";
    return id ? api.get(id) : null;
  }

  function buildCivicationRoleHtml(place) {
    const entry = civicationCityMapEntry(place);
    if (!entry) return "";
    const parts = [];
    const header = [];
    const intro = placeLabel(PLACE_INTROS, entry.mapRole);
    if (intro) {
      header.push('<span class="civi-hg-place-menu-role-name">' + escapeHtml(intro) + "</span>");
    }
    if (entry.groundhopperRelevant) {
      header.push('<span class="civi-hg-place-menu-badge" data-civi-groundhopper="true">Groundhopper</span>');
    }
    if (header.length) {
      parts.push('<p class="civi-hg-place-menu-role-header">' + header.join(" ") + "</p>");
    }
    const tags = Array.isArray(entry.socialFunctions)
      ? [...new Set(entry.socialFunctions.map(fn => placeLabel(PLACE_TAGS, fn)).filter(Boolean))].slice(0, 4)
      : [];
    if (tags.length) {
      parts.push('<ul class="civi-hg-place-menu-role-tags" aria-label="Stedets preg">' +
        tags.map(label => "<li>" + escapeHtml(label) + "</li>").join("") + "</ul>");
    }
    return parts.join("");
  }

  function applyRoleSection(place) {
    if (!_placeMenu || !_placeMenu.role) return;
    const html = buildCivicationRoleHtml(place);
    _placeMenu.role.innerHTML = html;
    _placeMenu.role.hidden = !html;
    _placeMenu.kicker.textContent = placeTypeLabel(place);
  }

  function placeTypeLabel(place) {
    const entry = civicationCityMapEntry(place);
    return placeLabel(PLACE_TYPES, entry?.visibleAs) ||
      placeLabel(PLACE_CATEGORIES, String(place?.category || entry?.category || "").toLowerCase()) ||
      placeLabel(PLACE_CATEGORIES, entry?.category) || "Sted";
  }

  function itemLabel(item) {
    if (item == null) return "";
    if (typeof item === "string" || typeof item === "number") return String(item);
    return item.label || item.name || item.title || item.description || item.id || "Aktivitet";
  }

  function activityItems(place) {
    const raw = (place && place.raw) || {};
    const candidates = [
      place && place.availableActivities, raw.availableActivities,
      place && place.activities, raw.activities,
      place && place.tasks, raw.tasks,
      place && place.actions, raw.actions
    ];
    const value = candidates.find((candidate) => Array.isArray(candidate) && candidate.length);
    if (value) return value;
    const objectValue = candidates.find((candidate) => candidate && typeof candidate === "object" && !Array.isArray(candidate));
    return objectValue ? Object.values(objectValue) : [];
  }

  function refreshActivityLink(place) {
    const menu = _placeMenu;
    const proposals = activityItems(place).length > 0;
    const afterShift = !menu.afterShift.hidden;
    const link = menu.activityAction;
    const controls = [afterShift && menu.afterShift.id, proposals && menu.activities.id].filter(Boolean);
    const wasFocused = document.activeElement === link;
    link.hidden = !controls.length;
    link.textContent = afterShift && !proposals ? "Etter vakta" : "Se aktiviteter";
    if (controls.length) link.setAttribute("aria-controls", controls.join(" "));
    else {
      link.removeAttribute("aria-controls");
      if (wasFocused) menu.dayAction.focus({ preventScroll: true });
    }
  }

  function showPlaceActivities(place) {
    const menu = _placeMenu;
    if (menu.activityAction.hidden) return;
    const items = activityItems(place);
    if (items.length) {
      menu.activities.innerHTML = '<h3 id="civiHgSuggestionsHeading">Aktivitetsforslag</h3><ul>' +
        items.map(item => "<li>" + escapeHtml(itemLabel(item)) + "</li>").join("") + "</ul>";
      menu.activities.hidden = false;
    }
    if (!menu.afterShift.hidden) {
      (menu.afterShift.querySelector("button:not([disabled])") || menu.afterShift).focus();
    } else if (items.length) {
      menu.activities.focus();
    }
  }

  // Social presence means the last shared phase snapshot, never live
  // location. Use the canonical encounter filter, not presence fallbacks.
  function socialContactsAtPlace(place, model, clock, arrival) {
    if (!place?.id || !Number.isInteger(clock?.dayIndex)
      || model?.dayIndex !== clock.dayIndex || model?.phase !== clock.phase
      || !model.snapshotPhase || !Number.isInteger(clock.currentMinutes)) return [];
    const engine = window.CivicationFriendsEngine;
    if (typeof engine?.getSocialEncountersForLocation !== "function") return [];
    const here = arrival?.status === "arrived" && arrival.dayIndex === clock.dayIndex
      && String(arrival.placeId) === String(place.id)
      && Number.isInteger(arrival.calendarMinute) && arrival.calendarMinute <= clock.currentMinutes;
    const rows = Array.isArray(model.friends) ? model.friends : [];
    const locations = (model.locations || []).filter(loc =>
      String(loc?.sourcePlaceId || "") === String(place.id)
      && (model.activeLocationIds || []).includes(String(loc.id)));
    const contacts = [];
    const seen = new Set();
    for (const loc of locations) {
      const encounters = engine.getSocialEncountersForLocation(model.snapshotPhase, loc.id, {
        friends: rows.map(row => row.friend), snapshots: model.snapshots,
        locations: model.locations, socialPlaces: model.socialPlaces, dayIndex: model.dayIndex
      });
      for (const encounter of encounters) {
        if (!encounter.friendId || seen.has(encounter.friendId)) continue;
        const row = rows.find(r => String(r.friend?.id) === String(encounter.friendId)
          && r.presence?.source === "snapshot" && String(r.presence.locationId) === String(loc.id));
        if (!row || row.presence.visibleOnMap !== true || !engine.isOpenToContact(row.presence)) continue;
        seen.add(encounter.friendId);
        contacts.push({ encounter, friend: row.friend, snapshot: row.presence, here });
      }
    }
    return contacts;
  }

  function pendingPlaceApproach(encounter) {
    const inbox = window.CivicationMailEngine?.getInbox?.();
    if (!Array.isArray(inbox)) return false;
    return inbox.some(row => {
      const ev = row?.event || row;
      const status = String(row?.status || ev?.status || "").toLowerCase();
      if (String(encounter.friendId).startsWith("hg-sim:")
          && ev?.id !== window.CivicationFriendMessages?.simulationApproachMailId?.(encounter.friendId, window.CivicationCalendar?.getClock?.()?.dayIndex)) return false;
      return ev?.source === "civication_social_encounter" && ev?.actionId === "approach"
        && String(ev.friendId) === String(encounter.friendId)
        && String(ev.locationId) === String(encounter.locationId)
        && String(ev.phase) === String(encounter.phase)
        && !["answered", "read", "closed", "archived", "ignored", "declined", "resolved"].includes(status)
        && !window.CivicationFriendMessages?.getSocialResponseRecord?.(ev.id);
    });
  }

  function walkProposalAtPlace(place, contact, kind="park_walk") {
    const definition=window.CivicationSpatialDayBridge?.socialActivityDefinition?.(kind);
    if (!definition || !contact?.here || String(contact.encounter.friendId).startsWith("hg-sim:") || contact.encounter.socialPlaceType !== definition.socialPlaceType) return null;
    const clock = window.CivicationCalendar?.getClock?.();
    const phaseEnd = window.CivicationCalendar?.getCurrentPhaseEndMinute?.();
    const bridge=window.CivicationSpatialDayBridge;
    if (!contact.friend?.socialActivityPreferences?.[kind]
      || !bridge?.socialActivityPlaceAllowed?.(kind,String(place.id)) || !Number.isFinite(phaseEnd)
      || !Number.isInteger(clock?.currentMinutes)) return null;
    if(definition.eventId){
      const q=bridge.cultureEventQuote?.(definition.eventId);
      if(!q)return null;
      const p={kind,placeId:String(place.id),placeName:String(place.name),dayIndex:clock.dayIndex,phase:clock.phase,
        eventId:q.id,startMinute:q.startMinute,endMinute:q.endMinute,amountMinor:q.priceMinor};
      return bridge.canScheduleSocialWalk?.(p)===true?p:null;
    }
    const startMinute = Math.ceil((clock.currentMinutes + 10) / 15) * 15;
    const endMinute = startMinute + definition.duration;
    if (endMinute >= Math.min(1440, phaseEnd)) return null;
    const proposal={kind,placeId:String(place.id),placeName:String(place.name),
      dayIndex:clock.dayIndex,phase:clock.phase,startMinute,endMinute};
    if(kind==="restaurant_visit"){
      const selection=window.CivicationMealPlan?.getDiningSelection?.(String(place.id));
      if(!selection?.quote?.affordable)return null;
      Object.assign(proposal,{diningRow:selection.row,restaurantId:selection.quote.restaurantId,
        dishName:selection.quote.dishName,amountMinor:selection.quote.amountMinor});
    }
    return bridge.canScheduleSocialWalk?.(proposal)===true?proposal:null;
  }

  function alreadyProposedFor(friendId, dayIndex) {
    return (window.CivicationMailEngine?.getInbox?.() || []).some(row => {
      const event = row?.event || row;
      return event?.friendId === friendId && event.activityProposal?.dayIndex === dayIndex &&
        !!window.CivicationSpatialDayBridge?.socialActivityDefinition?.(event.activityProposal?.kind);
    });
  }

  async function diningPlanContacts(place, clock) {
    const bridge = window.CivicationSpatialDayBridge;
    const engine = window.CivicationFriendsEngine;
    if (!clock || window.CivicationTravelState?.getActiveMapTrip?.() ||
      !bridge?.socialActivityPlaceAllowed?.("restaurant_visit", String(place.id))) return [];
    const results = [];
    const seen = new Set();
    for (const phase of ["lunch", "afternoon", "evening"]) {
      if (!bridge.socialAppointmentWindow("restaurant_visit", phase, clock)) continue;
      const model = await engine?.getCityModel?.({ diningPhase: phase });
      const latest = window.CivicationCalendar?.getClock?.();
      if (latest?.dayIndex !== clock.dayIndex || latest.phase !== clock.phase ||
        latest.currentMinutes !== clock.currentMinutes) return [];
      if (model?.phase !== phase) continue;
      const rows = socialContactsAtPlace(place, model, { ...clock, phase }, null);
      for (const contact of rows) {
        if (seen.has(contact.encounter.friendId) || alreadyProposedFor(contact.encounter.friendId,clock.dayIndex)) continue;
        const proposal = diningPlanProposal(place, contact, phase, clock);
        if (!proposal) continue;
        seen.add(contact.encounter.friendId);
        results.push({ contact, model, proposal });
      }
    }
    return results;
  }

  function diningPlanProposal(place, contact, phase, clock) {
    const bridge = window.CivicationSpatialDayBridge;
    const def = bridge.socialActivityDefinition("restaurant_visit");
    const windowForMeal = bridge.socialAppointmentWindow("restaurant_visit", phase, clock);
    const preference = contact.friend?.socialActivityPreferences?.restaurant_visit;
    if (!def || !windowForMeal || !preference ||
      contact.snapshot?.state !== preference.requiredState) return null;
    const selection = window.CivicationMealPlan?.getDiningSelection?.(String(place.id));
    const travel = window.CivicationTravelState?.estimateMapTravelMinutes?.(String(place.id));
    if (!selection?.quote?.affordable || !Number.isInteger(travel) || travel < 0) return null;
    const windows = (Array.isArray(preference.availabilityWindows) ? preference.availabilityWindows : [])
      .filter(w=>w?.phase===phase && Number.isInteger(w.fromMinute) && Number.isInteger(w.toMinute))
      .sort((a,b)=>a.fromMinute-b.fromMinute);
    for (const w of windows) {
      const startMinute = Math.ceil(Math.max(windowForMeal.start, clock.currentMinutes+1,
        clock.currentMinutes+travel,w.fromMinute)/15)*15;
      const endMinute = startMinute + def.duration;
      if (endMinute > w.toMinute || endMinute >= windowForMeal.end) continue;
      const {restaurantId,dishName,amountMinor} = selection.quote;
      const proposal = {kind:"restaurant_visit",placeId:String(place.id),placeName:String(place.name),
        dayIndex:clock.dayIndex,phase,startMinute,endMinute,diningRow:selection.row,
        restaurantId,dishName,amountMinor};
      if (bridge.canScheduleSocialWalk(proposal)) return proposal;
    }
    return null;
  }

  function diningPlanHtml(rows) {
    if (!rows.length) return "";
    return "<h4>Planlegg serveringsbesøk</h4><p>Send et forslag før du drar. Avtalen blir først bekreftet når vennen svarer ja.</p><ul>"
      + rows.map(({ contact, proposal }) => {
        const e = contact.encounter;
        return '<li><button type="button" data-place-approach-friend="'+escapeHtml(e.friendId)
          +'" data-place-approach-location="'+escapeHtml(e.locationId)
          +'" data-place-plan-phase="'+escapeHtml(proposal.phase)
          +'" data-place-walk-kind="restaurant_visit" data-place-walk-start="'+proposal.startMinute
          +'" data-place-amount="'+proposal.amountMinor+'" data-place-dish="'+escapeHtml(proposal.dishName)
          +'">Inviter '+escapeHtml(e.friendName)+' kl. '+escapeHtml(clockLabel(proposal.startMinute))
          +' · '+escapeHtml(proposal.dishName)+' ('+(proposal.amountMinor/100)+' kr for deg)</button></li>';
      }).join("")+"</ul>";
  }

  // Fixed culture times use the same revalidation as restaurant planning,
  // but never round the programme start to a quarter hour.
  async function culturePlanContacts(place,clock){
    const bridge=window.CivicationSpatialDayBridge,engine=window.CivicationFriendsEngine;
    if(!clock||window.CivicationTravelState?.getActiveMapTrip?.())return [];
    const result=[];
    for(const kind of ["cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal"]){
      const event=bridge?.fixedCultureEvent?.(kind),def=bridge?.socialActivityDefinition?.(kind);
      if(event?.placeId!==place.id)continue;
      const program=bridge.cultureProgramme?.()?.find(e=>e.id===event.id);
      if(!program)continue;
      const future=program.daysUntil>0,dayIndex=clock.dayIndex+program.daysUntil;
      if(!future&&(kind==="cinema_mongoland"||!bridge.socialAppointmentWindow(kind,def.phase,clock)))continue;
      const p={kind,eventId:event.id,placeId:place.id,placeName:place.name,dayIndex,phase:def.phase,
        startMinute:event.startMinute,endMinute:event.startMinute+event.duration,amountMinor:event.priceMinor};
      if(!bridge.canScheduleSocialWalk(p))continue;
      const model=await engine?.getCityModel?.({activityKind:kind,activityPhase:def.phase,...(future?{activityDayIndex:dayIndex}:{})});
      const latest=window.CivicationCalendar?.getClock?.();
      if(latest?.dayIndex!==clock.dayIndex||latest.phase!==clock.phase||latest.currentMinutes!==clock.currentMinutes)return [];
      for(const contact of socialContactsAtPlace(place,model,{...clock,dayIndex,phase:def.phase},null)){
        const pref=contact.friend?.socialActivityPreferences?.[kind];
        const dated=model.snapshots?.find(s=>s.friendId===contact.encounter.friendId)?.datedSnapshots?.[event.date]?.[model.snapshotPhase];
        if((future&&dated?.locationId!==contact.encounter.locationId)||!pref||pref.requiredState!==contact.snapshot?.state||alreadyProposedFor(contact.encounter.friendId,dayIndex))continue;
        if(!pref.availabilityWindows?.some(w=>w.phase===def.phase&&w.fromMinute<=p.startMinute&&w.toMinute>=p.endMinute))continue;
        result.push({contact,model,proposal:p});
      }
    }
    return result;
  }
  function culturePlanHtml(rows){
    if(!rows.length)return "";
    return "<h4>Planlegg kulturaktivitet</h4><p>Send et forslag før avreise. Hver betaler sin egen spillbillett.</p><ul>"+rows.map(({contact,proposal:p})=>{
      const e=contact.encounter,def=window.CivicationSpatialDayBridge.socialActivityDefinition(p.kind);
      return '<li><button type="button" data-place-approach-friend="'+escapeHtml(e.friendId)
        +'" data-place-approach-location="'+escapeHtml(e.locationId)+'" data-place-plan-phase="'+escapeHtml(p.phase)
        +'" data-place-walk-kind="'+escapeHtml(p.kind)+'" data-place-walk-start="'+p.startMinute
        +'" data-place-amount="'+p.amountMinor+'">Inviter '+escapeHtml(e.friendName)+' til '+escapeHtml(def.label)
        +' '+escapeHtml(window.CivicationCalendar.getGameDate(p.dayIndex))+' kl. '+escapeHtml(clockLabel(p.startMinute))+' ('+p.amountMinor/100+' kr for deg)</button></li>';
    }).join("")+"</ul>";
  }
  async function routineFigureAtPlaceHtml(place, model, clock) {
    const binding = window.CivicationFriendsEngine?.historyWalkBinding;
    if (!binding || place.id !== binding.placeId || !model || model.dayIndex !== clock?.dayIndex) return "";
    const figures = await window.CivicationHistoryFigures?.getFiguresForRender?.(model);
    const now = window.CivicationCalendar?.getClock?.();
    if (now?.dayIndex !== clock.dayIndex || now?.phase !== clock.phase || now?.currentMinutes !== clock.currentMinutes) return "";
    const row = figures?.find(item => item.actor?.person_ref?.person_id === binding.personId
      && item.presence?.state === "walking_in_city" && item.presence?.locationId === "place:" + place.id);
    if (!row) return "";
    return '<p data-civi-routine-presence><strong>' + escapeHtml(row.figure.name)
      + '</strong> er på sin faste tur her i Civication. <small>Simulert History Go-person.</small></p>';
  }

  async function buildPeopleForPlaceHtml(place) {
    try {
      const model = await window.CivicationFriendsEngine?.getCityModel?.();
      const clock = window.CivicationCalendar?.getClock?.();
      const arrival = window.CivicationTravelState?.getCurrentLocation?.();
      const contacts = socialContactsAtPlace(place, model, clock, arrival);
      const routine = await routineFigureAtPlaceHtml(place, model, clock);
      const note = '<p class="civi-hg-place-menu-empty">Siste delte fasevalg i simuleringen, ikke sanntidsposisjon.</p>' + routine;
      const here = arrival?.status === "arrived" && arrival.dayIndex === clock?.dayIndex && arrival.placeId === place.id;
      const plans = (await diningPlanContacts(place,clock)).filter(({proposal})=>!here || proposal.phase !== clock.phase);
      const curated = window.CivicationMealPlan?.hasCuratedDiningPlace?.(String(place.id));
      const culturePlans=(await culturePlanContacts(place,clock)).filter(({proposal})=>!here||proposal.dayIndex!==clock.dayIndex||proposal.phase!==clock.phase);
      const planning = culturePlanHtml(culturePlans)+(diningPlanHtml(plans) || (curated && !here
        ? "<p>For å planlegge et besøk må du ha valgt en servering i Kommers, ha råd og kunne rekke avtalen. Det må også være en venn med et delt tidsvindu.</p>" : ""));
      if (!contacts.length) return note
        + (routine ? '<p>Ingen åpne kontakter å henvende seg til her. En avtale du har takket ja til, finner du i Min dag.</p>'
          : '<p>Ingen kontaktvillige personer med registrert fasevalg her akkurat nå.</p>') + planning;
      return note + "<ul>" + contacts.map(contact => {
        const { encounter: e, here } = contact;
        const proposals = ["park_walk","park_training","park_art","restaurant_visit","library_shared_read","library_shared_study","cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal"].map(kind=>walkProposalAtPlace(place,contact,kind)).filter(Boolean);
        const alreadyProposed = (window.CivicationMailEngine?.getInbox?.() || []).some(row => {
          const ev = row?.event || row;
          return ["park_walk","park_training","park_art","restaurant_visit","library_shared_read","library_shared_study","cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal"].includes(ev?.activityProposal?.kind) && ev.friendId === e.friendId
            && ev.activityProposal.dayIndex === clock?.dayIndex;
        });
        const pending = pendingPlaceApproach(e);
        const alreadyMet = window.CivicationFriendMessages?.hasSimulationApproach?.(e.friendId, clock?.dayIndex);
        return "<li><strong>" + escapeHtml(e.friendName) + "</strong> – "
          + escapeHtml(e.lastSeenText || "Siste fasevalg")
          + (pending ? "<p>Henvendelse venter på svar.</p>" : alreadyMet ? "<p>Du har allerede henvendt deg i dag.</p>" : here
            && typeof window.CivicationFriendMessages?.handleCivicationFriendMessageAction === "function"
            ? '<button type="button" data-place-approach-friend="' + escapeHtml(e.friendId)
              + '" data-place-approach-location="' + escapeHtml(e.locationId) + '">Henvend deg</button>'
            : "<p>Reis til stedet i spillet for å henvende deg.</p>")
          + (!alreadyProposed && typeof window.CivicationFriendMessages?.registerWalkInvitation === "function"
            ? proposals.map(proposal=>'<button type="button" data-place-approach-friend="'+escapeHtml(e.friendId)
              +'" data-place-approach-location="'+escapeHtml(e.locationId)
              +'" data-place-walk-kind="'+escapeHtml(proposal.kind)+'" data-place-walk-start="'+proposal.startMinute
              +'" data-place-amount="'+escapeHtml(String(proposal.amountMinor??0))+'" data-place-dish="'+escapeHtml(proposal.dishName||"")
              +'">Foreslå '+escapeHtml(window.CivicationSpatialDayBridge.socialActivityDefinition(proposal.kind).label.toLowerCase())
              +' kl. '+escapeHtml(clockLabel(proposal.startMinute))+' ('+(proposal.endMinute-proposal.startMinute)+' min · '+escapeHtml(window.CivicationSpatialDayBridge?.fixedCultureEvent?.(proposal.kind)?(proposal.amountMinor/100)+" kr for egen billett":proposal.kind==="restaurant_visit"?proposal.dishName+" · "+(proposal.amountMinor/100)+" kr for deg":"0 kr")+')</button>').join("")
              +(proposals.length?'<small>Forslag, ikke bekreftet avtale.</small>':"")
            : alreadyProposed ? "<p>Du har allerede foreslått en aktivitet i dag.</p>" : "")
          + (here&&e.socialPlaceType==="hospitality_food"&&!alreadyProposed&&!proposals.length
            ?'<small>Velg en fersk, eksakt priset servering i Kommers før du foreslår besøket. Sjekk også saldo og ledig tid.</small>':"")
          + "</li>";
      }).join("") + "</ul>" + planning;
    } catch (error) {
      console.warn("[CivicationHistoryGoPlaceLayer] kunne ikke hente sosial kontekst:", error);
      return '<p class="civi-hg-place-menu-empty">Sosial kontekst er ikke tilgjengelig nå.</p>';
    }
  }

  let approachInFlight = false;
  async function approachAtPlace(place, friendId, locationId, walkStart = null, kind="park_walk", quotedAmount=0,quotedDish="",planPhase="") {
    if (approachInFlight || !place || !_placeMenu || _placeMenu.root.hidden) return false;
    approachInFlight = true;
    try {
      const engine = window.CivicationFriendsEngine;
      if (planPhase) {
        const isCulture=!!window.CivicationSpatialDayBridge?.fixedCultureEvent?.(kind);
        if ((kind !== "restaurant_visit"&&!isCulture) || walkStart === null) return false;
        const findPlans=isCulture?culturePlanContacts:diningPlanContacts;
        const found = (await findPlans(place,window.CivicationCalendar?.getClock?.())).find(row =>
          row.contact.encounter.friendId === friendId && row.contact.encounter.locationId === locationId &&
          row.proposal.phase === planPhase&&row.proposal.kind===kind);
        if (!found || _activeMenuPlace?.id !== place.id || _placeMenu.root.hidden ||
          found.proposal.startMinute !== walkStart || found.proposal.amountMinor !== quotedAmount ||
          (!isCulture&&found.proposal.dishName !== quotedDish)) return false;
        const { contact, model, proposal } = found;
        const action = engine.handleFriendAction("invite",friendId,
          {friend:contact.friend,snapshot:contact.snapshot,phase:model.snapshotPhase,locations:model.locations});
        return action?.ok === true && action.model?.locationId === locationId &&
          window.CivicationFriendMessages?.registerWalkInvitation?.(action,proposal)?.ok === true;
      }
      const model = await engine?.getCityModel?.();
      if (_activeMenuPlace?.id !== place.id || _placeMenu.root.hidden) return false;
      const contacts = socialContactsAtPlace(place, model, window.CivicationCalendar?.getClock?.(),
        window.CivicationTravelState?.getCurrentLocation?.());
      const contact = contacts.find(c => c.here && c.encounter.friendId === friendId
        && c.encounter.locationId === locationId);
      if (!contact) return false;
      const proposal = walkStart === null ? null : walkProposalAtPlace(place, contact,kind);
      if (walkStart !== null && (!proposal || proposal.startMinute !== walkStart)) return false;
      if(window.CivicationSpatialDayBridge?.fixedCultureEvent?.(kind)&&(!proposal||proposal.amountMinor!==quotedAmount))return false;
      if(kind==="restaurant_visit"&&(!proposal||proposal.amountMinor!==quotedAmount||proposal.dishName!==quotedDish))return false;
      if (!proposal && (pendingPlaceApproach(contact.encounter) ||
          window.CivicationFriendMessages?.hasSimulationApproach?.(friendId, model.dayIndex))) return false;
      const action = engine.handleFriendAction(proposal ? "invite" : "approach", friendId, {
        friend: contact.friend, snapshot: contact.snapshot, phase: model.snapshotPhase,
        locations: model.locations
      });
      if (!action?.ok || action.model?.locationId !== locationId) return false;
      if (proposal) return window.CivicationFriendMessages?.registerWalkInvitation?.(action, proposal)?.ok === true;
      const result = window.CivicationFriendMessages?.handleCivicationFriendMessageAction?.(action);
      if (!result?.registered) return false;
      return true;
    } catch { return false; }
    finally { approachInFlight = false; }
  }

  function travelMessage(reason) {
    return ({
      route_loading: "Henter gangruten …",
      phase: "Reisen får ikke plass før dagslutt.",
      phase_tasks: "Et valg i Min dag må tas før du kan gå videre.",
      other_trip: "Du har allerede en reise på vent. Åpne den fra Min dag.",
      in_flight: "Du er på vei.",
      already_here: "Du er allerede her i Civication.",
      stale: "Avreisestedet, reiseruten eller spilltiden har endret seg. Sjekk ny ankomsttid.",
      origin_coordinates: "Kan ikke beregne gangtid fra stedet der du er. Kartposisjonen mangler.",
      destination_coordinates: "Kan ikke beregne gangtid hit. Kartposisjonen mangler.",
      storage: "Reisen kunne ikke lagres."
    })[reason] || "Reise er ikke tilgjengelig akkurat nå.";
  }

  function clockLabel(minute) {
    return window.CivicationCalendar?.minutesToLabel?.(minute) || "—";
  }

  function blockedTravelAction(quote) {
    if (quote?.reason !== "phase_tasks") return null;
    const action = window.CivicationNextActionSelector?.getCurrent?.();
    if (action?.phase !== quote.phase) return null;
    if (action?.isStoryCheckpoint) return "story";
    if ((action?.isAnswerable || action?.isQueued || action?.isTaskGate) &&
      typeof window.CivicationNextActionUI?.open === "function") return "inbox";
    return null;
  }

  function refreshTravelChoice(place) {
    const menu = _placeMenu;
    const quote = window.CivicationTravelState?.previewMapTravel?.(place);
    const loading = !quote
      || (_places === null && ["origin_coordinates", "destination_coordinates"].includes(quote.reason));
    menu.travelQuote = quote;
    menu.travel.disabled = !quote?.ok;
    const hidePhaseAction = !blockedTravelAction(quote);
    if (hidePhaseAction && document.activeElement === menu.phaseAction) {
      (quote?.ok ? menu.travel : menu.dayAction).focus({ preventScroll: true });
    }
    menu.phaseAction.hidden = hidePhaseAction;
    const hasEstimate = Number.isInteger(quote?.durationMinutes);
    const verb = quote?.resume ? "Fortsett reisen" : "Gå dit";
    menu.travel.textContent = hasEstimate ? `${verb} · ca. ${quote.durationMinutes} min` : verb;
    const appointment = getMapAppointment(place);
    const activeAppointment = appointment && appointment.state !== "unavailable";
    const arrivesLate = activeAppointment && hasEstimate && quote.arrivalMinute > appointment.deadline;
    const lastDeparture = activeAppointment && hasEstimate
      ? appointment.deadline - quote.durationMinutes
      : null;
    const meters = quote?.distanceMeters;
    const distance = !hasEstimate ? "" : meters < 10 ? "under 10 m" : meters < 1000
      ? `ca. ${Math.round(meters / 10) * 10} m`
      : `ca. ${(meters / 1000).toLocaleString("nb-NO", { maximumFractionDigits: 1 })} km`;
    const from = quote?.fromId ? `Fra ${quote.fromName}` : "Fra spillets startpunkt på Sagene";
    menu.travelHint.textContent = hasEstimate
      ? (quote.resume ? `Ca. ${quote.durationMinutes} min igjen. ` : `${from} · ${distance} til fots (kartanslag). `)
        + (quote.ok ? `Ankomst kl. ${clockLabel(quote.arrivalMinute)} i Civication. Ikke et fysisk besøk i History Go.`
          : travelMessage(quote.loading ? "route_loading" : quote.reason))
        + (quote.ok && quote.crossesPhase ? " Reisen kan ta en pause hvis neste del av dagen krever et valg." : "")
        + (activeAppointment ? ` ${appointment.deadlineText} for møtet.` : "")
        + (arrivesLate ? " Til fots rekker du ikke møtet."
          : quote.ok && Number.isInteger(lastDeparture) && lastDeparture >= quote.departureMinute
            ? ` Dra senest kl. ${clockLabel(lastDeparture)}.` : "")
      : loading ? "Henter gangruten …" : travelMessage(quote?.reason);
    refreshAppointment(appointment);
    const section = menu.afterShift;
    const activity = window.CivicationSpatialDayBridge?.afterShiftActivityHtml?.(String(place.id)) || "";
    const html = activity ? '<h3 id="civiHgAfterShiftHeading">Etter vakta</h3>' + activity : "";
    // Other day events may refresh an unchanged card while the button has focus.
    const wasFocused = section.contains(document.activeElement);
    section.hidden = !activity;
    if (section.innerHTML !== html) {
      section.innerHTML = html;
      const target = activity ? section.querySelector("button:not([disabled])") || section : menu.dayAction;
      if (wasFocused) target.focus({ preventScroll: true });
    }
    refreshActivityLink(place);
  }

  function getMapAppointment(place) {
    const spatial = /** @type {any} */ (window).CivicationSpatialDayBridge;
    return spatial?.getMapAppointmentAt?.(place.id, _activeAppointmentId);
  }

  function canReviewWithoutTravel(appointment, quote) {
    return appointment?.isCurrent && appointment.state === "travel" &&
      Number.isInteger(quote?.arrivalMinute) && quote.arrivalMinute > appointment.deadline;
  }

  function refreshAppointment(appointment) {
    const menu = _placeMenu;
    if (!menu) return;
    const review = canReviewWithoutTravel(appointment, menu.travelQuote);
    menu.appointmentAction.hidden = !appointment?.available && !review;
    menu.appointmentAction.textContent = review ? "Se svar uten å dra"
      : appointment?.state === "late" ? "Åpne avtalen og gi beskjed" : "Åpne avtalen";
    menu.appointmentHint.hidden = !appointment || (Number.isInteger(menu.travelQuote?.arrivalMinute) && appointment.state === "travel");
    menu.appointmentHint.textContent = !appointment ? "" :
      appointment.deadlineText + "." + (appointment.message ? " " + appointment.message : "");
  }

  function handleTravelToPlace(place) {
    const menu = _placeMenu;
    if (!menu) return;
    const travel = window.CivicationTravelState;
    const quote = menu.travelQuote;
    const showResult = result => {
      if (_activeMenuPlace?.id !== place.id || menu.root.hidden) return;
      menu.feedback.textContent = result?.ok
        ? `Framme ved ${result.location.placeName} kl. ${clockLabel(result.arrivalMinute)}.`
        : (result?.paused ? "Reisen er satt på pause. " : "") + travelMessage(result?.reason);
      menu.feedback.hidden = false;
      refreshTravelChoice(_activeMenuPlace);
      if (result?.ok || result?.paused) {
        (result?.paused || menu.appointmentAction.hidden ? menu.dayAction : menu.appointmentAction).focus();
      }
    };
    if (quote?.crossesPhase || quote?.resume) {
      menu.travel.disabled = true;
      menu.feedback.textContent = "Du er på vei.";
      menu.feedback.hidden = false;
      travel.travelAcrossDayPhase(place, quote, _activeAppointmentId).then(showResult);
    } else {
      showResult(travel?.takeMapTravel?.(place, quote));
    }
  }

  function closePlaceMenu() {
    if (!_placeMenu || _placeMenu.root.hidden) return;
    _peopleRequestToken += 1;
    _placeMenu.root.hidden = true;
    _activeMenuPlace = null;
    _activeAppointmentId = "";
    if (_menuReturnFocus && typeof _menuReturnFocus.focus === "function") _menuReturnFocus.focus();
    _menuReturnFocus = null;
  }

  function ensurePlaceMenu() {
    if (_placeMenu) return _placeMenu;

    const root = document.createElement("div");
    root.className = "civi-hg-place-menu";
    root.hidden = true;
    root.innerHTML =
      '<div class="civi-hg-place-menu-backdrop" data-place-menu-close></div>' +
      '<section class="civi-hg-place-menu-card" role="dialog" aria-modal="true" aria-labelledby="civiHgPlaceMenuTitle">' +
        '<p class="civi-hg-place-menu-kicker"></p>' +
        '<h2 class="civi-hg-place-menu-title" id="civiHgPlaceMenuTitle" tabindex="-1"></h2>' +
        '<div class="civi-hg-place-menu-role" data-place-section="role" hidden></div>' +
        '<div class="civi-hg-place-menu-actions">' +
          '<button type="button" data-place-action="travel" aria-describedby="civiHgTravelHint">Gå dit</button>' +
          '<button type="button" data-place-action="visit" aria-describedby="civiHgVisitHint">Besøk i History Go</button>' +
          '<button type="button" data-place-action="people">Se hvem som er der</button>' +
          '<button type="button" data-place-action="activities" hidden>Se aktiviteter</button>' +
          '<button type="button" data-place-menu-close>Lukk</button>' +
        '</div>' +
        '<p id="civiHgTravelHint" data-place-travel-hint></p>' +
        '<button type="button" class="civi-btn primary" data-place-action="phase-choice" hidden>Åpne valget i Min dag</button>' +
        '<p id="civiHgVisitHint" class="muted">Se stedskortet i History Go uten å bruke spilltid.</p>' +
        '<div class="civi-hg-place-menu-feedback" role="status" hidden></div>' +
        '<p data-place-appointment-hint hidden></p>' +
        '<button type="button" class="civi-btn primary" data-place-action="appointment" hidden></button>' +
        '<button type="button" class="civi-btn" data-place-action="day">Til Min dag</button>' +
        '<div class="civi-hg-place-menu-section" data-place-section="people" hidden></div>' +
        '<div class="civi-hg-place-menu-section" id="civiHgAfterShift" data-place-section="after-shift" role="region" aria-labelledby="civiHgAfterShiftHeading" aria-live="polite" tabindex="-1" hidden></div>' +
        '<div class="civi-hg-place-menu-section" id="civiHgActivitySuggestions" data-place-section="activities" role="region" aria-labelledby="civiHgSuggestionsHeading" tabindex="-1" hidden></div>' +
      '</section>';
    document.body.appendChild(root);

    _placeMenu = {
      root,
      title: root.querySelector(".civi-hg-place-menu-title"),
      kicker: root.querySelector(".civi-hg-place-menu-kicker"),
      feedback: root.querySelector(".civi-hg-place-menu-feedback"),
      role: root.querySelector('[data-place-section="role"]'),
      people: root.querySelector('[data-place-section="people"]'),
      afterShift: root.querySelector('[data-place-section="after-shift"]'),
      activities: root.querySelector('[data-place-section="activities"]'),
      activityAction: root.querySelector('[data-place-action="activities"]'),
      firstAction: root.querySelector('[data-place-action="visit"]'),
      travel: root.querySelector('[data-place-action="travel"]'),
      travelHint: root.querySelector("[data-place-travel-hint]"),
      phaseAction: root.querySelector('[data-place-action="phase-choice"]'),
      appointmentAction: root.querySelector('[data-place-action="appointment"]'),
      appointmentHint: root.querySelector("[data-place-appointment-hint]"),
      dayAction: root.querySelector('[data-place-action="day"]'),
      travelQuote: null
    };

    root.querySelectorAll("[data-place-menu-close]").forEach((button) => button.addEventListener("click", closePlaceMenu));
    root.querySelector('[data-place-action="visit"]').addEventListener("click", () => {
      if (_activeMenuPlace) visitHistoryGoPlace(_activeMenuPlace.id);
    });
    root.querySelector('[data-place-action="travel"]').addEventListener("click", () => {
      if (_activeMenuPlace) handleTravelToPlace(_activeMenuPlace);
    });
    function returnToDay() {
      closePlaceMenu();
      const dayButton = /** @type {HTMLButtonElement | null} */ (
        document.querySelector('.civi-footer button[data-category="minDag"]')
      );
      dayButton?.click();
      document.getElementById("civiDayHeading")?.focus({ preventScroll: true });
    }
    _placeMenu.dayAction.addEventListener("click", returnToDay);
    _placeMenu.phaseAction.addEventListener("click", () => {
      if (!_activeMenuPlace || root.hidden) return;
      // The day may have changed while the menu was open. Never open a stale
      // answer or advance the clock on behalf of the player.
      const quote = window.CivicationTravelState?.previewMapTravel?.(_activeMenuPlace);
      const action = blockedTravelAction(quote);
      if (!action) {
        refreshTravelChoice(_activeMenuPlace);
        return;
      }
      returnToDay();
      if (action === "inbox") {
        window.CivicationNextActionUI?.open?.();
      } else {
        const heading = /** @type {HTMLElement|null} */ (document.querySelector("#civiLifestoryPanel h3"));
        if (heading) {
          heading.setAttribute("tabindex", "-1");
          heading.focus();
        }
      }
    });
    _placeMenu.appointmentAction.addEventListener("click", () => {
      const appointment = _activeMenuPlace && getMapAppointment(_activeMenuPlace);
      const quote = _activeMenuPlace && window.CivicationTravelState?.previewMapTravel?.(_activeMenuPlace);
      if (!appointment?.available && !canReviewWithoutTravel(appointment, quote)) {
        refreshAppointment(appointment);
        return;
      }
      returnToDay();
      window.CivicationNextActionUI?.open?.();
    });
    _placeMenu.activityAction.addEventListener("click", () => {
      if (_activeMenuPlace) showPlaceActivities(_activeMenuPlace);
    });
    root.querySelector('[data-place-action="people"]').addEventListener("click", async () => {
      if (!_activeMenuPlace) return;
      const place = _activeMenuPlace;
      const token = ++_peopleRequestToken;
      _placeMenu.people.innerHTML = '<h3>Hvem er her?</h3><p class="civi-hg-place-menu-empty">Henter personer …</p>';
      _placeMenu.people.hidden = false;
      const html = await buildPeopleForPlaceHtml(place);
      if (token === _peopleRequestToken && _activeMenuPlace && _activeMenuPlace.id === place.id) {
        _placeMenu.people.innerHTML = "<h3>Hvem er her?</h3>" + html;
      }
    });
    root.addEventListener("click", async event => {
      const button = event.target?.closest?.("[data-place-approach-friend]");
      if (!button || button.disabled || !_activeMenuPlace || approachInFlight) return;
      const place = _activeMenuPlace;
      const token = ++_peopleRequestToken;
      button.disabled = true;
      const walkStart = button.hasAttribute("data-place-walk-start") ? Number(button.getAttribute("data-place-walk-start")) : null;
      const ok = await approachAtPlace(place, button.getAttribute("data-place-approach-friend"),
        button.getAttribute("data-place-approach-location"), walkStart,button.getAttribute("data-place-walk-kind")||"park_walk",
        Number(button.getAttribute("data-place-amount")||0),button.getAttribute("data-place-dish")||"",
        button.getAttribute("data-place-plan-phase")||"");
      if (token !== _peopleRequestToken || _activeMenuPlace?.id !== place.id || root.hidden) return;
      _placeMenu.feedback.textContent = ok
        ? (walkStart === null ? "Henvendelsen er lagt i Personlige meldinger. Vent på svar."
          : "Aktiviteten er foreslått i Personlige meldinger. Ingen avtale er bekreftet.")
        : "Meldingen kunne ikke opprettes. Tid eller kontaktvilkår kan ha endret seg.";
      _placeMenu.feedback.hidden = false;
      const html = await buildPeopleForPlaceHtml(place);
      if (token === _peopleRequestToken && _activeMenuPlace?.id === place.id && !root.hidden)
        _placeMenu.people.innerHTML = "<h3>Hvem er her?</h3>" + html;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && _placeMenu && !_placeMenu.root.hidden) closePlaceMenu();
    });
    return _placeMenu;
  }

  function renderPlaceMenu(place) {
    const menu = ensurePlaceMenu();
    menu.title.textContent = place.name || place.id;
    const peopleAction = menu.root.querySelector('[data-place-action="people"]');
    if (peopleAction) peopleAction.textContent = window.CivicationMealPlan?.hasCuratedDiningPlace?.(String(place.id))
      ? "Planlegg besøk eller se hvem som er der" : "Se hvem som er der";
    applyRoleSection(place);
    menu.feedback.hidden = true;
    menu.feedback.textContent = "";
    refreshTravelChoice(place);
    menu.people.hidden = true;
    menu.people.innerHTML = "";
    menu.activities.hidden = true;
    menu.activities.innerHTML = "";
    menu.root.hidden = false;
    menu.firstAction.focus();
  }

  function openPlaceMenu(placeOrId, appointmentId = "") {
    const place = placeFromInput(placeOrId);
    if (!place) return;
    _menuReturnFocus = document.activeElement;
    _activeMenuPlace = place;
    _activeAppointmentId = typeof appointmentId === "string" ? appointmentId : "";
    _peopleRequestToken += 1;
    renderPlaceMenu(place);
    const reason = _placeMenu.travelQuote?.reason;
    if (place.lat == null || place.lon == null || reason === "origin_coordinates") ensureLoaded();
    // Read-modellen kan være ulastet ved første åpning; last den (memoisert) og
    // fyll inn rolleseksjonen når den er klar – kun hvis menyen fortsatt viser
    // samme sted.
    ensureCityMapLoaded().then(() => {
      if (_activeMenuPlace && String(_activeMenuPlace.id) === String(place.id) &&
          _placeMenu && !_placeMenu.root.hidden) {
        applyRoleSection(place);
      }
    });
  }

  function restoreMapReturn(event) {
    const host = document.getElementById("civiMapWorld");
    if (!host || !document.body?.classList.contains("civi-app")) return false;
    const historyState = window.history.state;
    const entryToken = historyState?.[MAP_RETURN_ENTRY_KEY];
    let url, saved;
    try {
      url = new URL(window.location.href);
      if (!entryToken && !url.searchParams.has("civiReturnPlace")) return false;
      saved = JSON.parse(localStorage.getItem(MAP_RETURN_KEY) || "null");
    } catch { return false; }
    const target = saved?.place_id;
    const age = Date.now() - Number(saved?.started_ts);
    if (typeof target !== "string" || !target || !Number.isFinite(age) ||
        age < 0 || age >= MAP_RETURN_MAX_AGE) return false;

    const explicit = url.searchParams.has("civiReturnPlace");
    if (explicit) {
      if (saved.returning !== true || url.searchParams.get("civiReturnPlace") !== target) return false;
      try {
        if (saved.entry_token && window.sessionStorage.getItem(MAP_RETURN_TAB_KEY) !== saved.entry_token) return false;
      } catch { return false; }
    } else {
      // pageshow.persisted is the signal for a preserved page. A reloaded
      // document instead gets a back_forward navigation timing entry.
      const navigation = window.performance?.getEntriesByType?.("navigation")?.[0];
      const historyTraversal = (event?.type === "pageshow" && event.persisted === true) ||
        (navigation != null && "type" in navigation && navigation.type === "back_forward");
      if (!historyTraversal || saved.returning === true ||
          typeof entryToken !== "string" || !entryToken || entryToken !== saved.entry_token) return false;
    }

    const alreadyOpen = !explicit && _activeMenuPlace?.id === target &&
      _activeAppointmentId === (saved.appointment_id || "") && _placeMenu && !_placeMenu.root.hidden;
    document.body.classList.add("civi-mapmode");
    window.CivicationSystemMap?.scheduleRender?.();
    if (alreadyOpen) {
      // BFCache kept the dialog and its focus; refresh only live day details.
      refreshTravelChoice(_activeMenuPlace);
    } else {
      const place = getCatalogPlace(target)
        || { id: target, name: String(saved.place_name || target), category: String(saved.category || "Sted") };
      document.getElementById("btnCiviMap")?.focus?.({ preventScroll: true });
      openPlaceMenu(place, saved.appointment_id);
      _placeMenu?.title.focus({ preventScroll: true });
    }

    try { localStorage.removeItem(MAP_RETURN_KEY); } catch {}
    try {
      if (window.sessionStorage.getItem(MAP_RETURN_TAB_KEY) === saved.entry_token) {
        window.sessionStorage.removeItem(MAP_RETURN_TAB_KEY);
      }
    } catch {}
    const nextHistoryState = entryToken ? { ...historyState } : historyState;
    if (entryToken) delete nextHistoryState[MAP_RETURN_ENTRY_KEY];
    try {
      if (explicit) {
        url.searchParams.delete("civiReturnPlace");
        window.history.replaceState(nextHistoryState, "", url.href);
      } else {
        window.history.replaceState(nextHistoryState, "");
      }
    } catch {}
    return true;
  }

  function buildMiniature(place, cx, cy, scale) {
    const assetType = resolveAssetType(place);
    const g = node("g");
    g.setAttribute("class", "civi-hg-place-miniature");
    g.setAttribute("data-place-id", place.id);
    g.setAttribute("data-category", place.category);
    g.setAttribute("data-asset-type", assetType);
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-label", place.name);
    g.setAttribute("transform", `translate(${cx.toFixed(1)},${cy.toFixed(1)}) scale(${scale.toFixed(3)})`);

    const title = node("title");
    title.textContent = place.name;
    g.appendChild(title);

    shape(g, assetType, place.category);

    g.addEventListener("click", (event) => {
      event.stopPropagation();
      openPlaceMenu(place);
    });
    g.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopPropagation();
        openPlaceMenu(place);
      }
    });
    return g;
  }

  function render() {
    // Canvas-kartet tegner places selv. Ikke bygg SVG-places når det er aktivt.
    if (window.CIVICATION_CANVAS_MAP_ENABLED === true) return;
    const svg = svgEl();
    if (!svg) return;
    if (!_places) {
      ensureLoaded();
      return;
    }

    const layer = ensureLayer(svg);
    while (layer.firstChild) layer.removeChild(layer.firstChild);

    const h = host();
    const w = (h && h.clientWidth) || 960;
    const height = (h && h.clientHeight) || 640;
    const zoom = getZoom();
    const bucket = zoomBucket(zoom);
    _lastRenderedBucket = bucket;
    layer.setAttribute("data-civi-zoom-level", bucket);

    const scale = clamp(0.86 / Math.sqrt(zoom), 0.38, 0.9);
    visibleSet(_places, zoom).forEach((place) => {
      const projected = projectOsloLatLonToCiviXY(place);
      if (!projected) return;
      layer.appendChild(buildMiniature(place, projected.x * w, projected.y * height, scale));
    });
  }

  function scheduleRender() {
    if (_renderQueued) return;
    _renderQueued = true;
    requestAnimationFrame(() => {
      _renderQueued = false;
      render();
    });
  }

  function scheduleZoomRender() {
    const bucket = zoomBucket(getZoom());
    if (bucket === _lastRenderedBucket) return;
    clearTimeout(_zoomRenderTimer);
    _zoomRenderTimer = setTimeout(scheduleRender, 120);
  }

  function setPlaces(list) {
    const seen = new Set();
    const out = [];
    (list || []).forEach((raw) => {
      const place = normalize(raw);
      if (!place.id || seen.has(place.id)) return;
      if (!isOslo(place)) return;
      seen.add(place.id);
      out.push(place);
    });
    _places = out;
    window.dispatchEvent(new Event("civi:placeCatalogLoaded"));
    if (_activeMenuPlace && _placeMenu && !_placeMenu.root.hidden) {
      _activeMenuPlace = getCatalogPlace(_activeMenuPlace.id) || _activeMenuPlace;
      refreshTravelChoice(_activeMenuPlace);
    }
    scheduleRender();
  }

  function ensureLoaded() {
    if (_loadStarted) return;
    _loadStarted = true;

    const dataHub = window.DataHub;
    if (dataHub && typeof dataHub.loadPlacesBase === "function") {
      dataHub.loadPlacesBase({ cache: "default" })
        .then(setPlaces)
        .catch((error) => {
          console.warn("[CivicationHistoryGoPlaceLayer] loadPlacesBase feilet:", error && error.message || error);
          if (Array.isArray(window.PLACES)) setPlaces(window.PLACES);
          else setPlaces([]);
        });
      return;
    }

    if (Array.isArray(window.PLACES)) {
      setPlaces(window.PLACES);
      return;
    }

    console.warn("[CivicationHistoryGoPlaceLayer] DataHub.loadPlacesBase mangler og window.PLACES finnes ikke – tegner tomt lag.");
    setPlaces([]);
  }

  function renderDayArrival() {
    const status = document.getElementById("civiDayArrival");
    if (!status) return;
    const travel = window.CivicationTravelState;
    const trip = travel?.getActiveMapTrip?.();
    if (trip) {
      if (trip.place.id === travel.getMapHome?.()?.id) {
        status.textContent = "Hjemturen er på vent. Se Hjemreise i Min dag.";
        status.hidden = false;
        return;
      }
      const guestTrip = /** @type {any} */ (window).CivicationSpatialDayBridge
        ?.acceptedHomeVisitTarget?.(trip.place.id);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "civi-btn";
      button.textContent = "Åpne reisen på kartet";
      button.addEventListener("click", () => {
        document.getElementById("btnCiviDayMap")?.click();
        openPlaceMenu(getCatalogPlace(trip.place.id) || trip.place, trip.appointmentId);
      });
      const refocus = status.contains(document.activeElement);
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "civi-btn";
      cancel.textContent = "Avbryt reisen";
      cancel.title = "Spilltid du har brukt, blir ikke lagt tilbake.";
      cancel.addEventListener("click", () => {
        if (travel.cancelMapTrip?.()) document.getElementById("btnCiviDayMap")?.focus();
      });
      if (guestTrip) status.replaceChildren("Besøksreisen er på vent. Se Felles aktiviteter i Min dag. ", cancel);
      else status.replaceChildren(`Reise til ${trip.place.name} på vent. `, button, " ", cancel);
      status.hidden = false;
      if (refocus) (guestTrip ? cancel : button).focus({ preventScroll: true });
      return;
    }
    const location = travel?.getCurrentLocation?.();
    const clock = window.CivicationCalendar?.getClock?.();
    status.hidden = !location || location.status !== "arrived" ||
      !Number.isInteger(location.calendarMinute) || location.dayIndex !== clock?.dayIndex;
    if (status.hidden) {
      status.textContent = "";
      return;
    }
    const home = location.origin === "simulated_home";
    const guest = location.origin === "simulated_friend_home";
    const position = home ? "Hjemme på Sagene"
      : guest && location.overnight ? "Du våknet hos Sara på Frogner"
      : `Sist ankommet: ${location.placeName} kl. ${clockLabel(location.calendarMinute)}`;
    const label = `${position} · Nå kl. ${clockLabel(clock.currentMinutes)}`;
    const bridge = /** @type {any} */ (window).CivicationSpatialDayBridge;
    if (home || guest || !location.placeId || typeof bridge?.openPlannedPlace !== "function") {
      status.textContent = label;
      return;
    }
    const refocus = status.contains(document.activeElement);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "civi-btn";
    button.dataset.civiArrivalPlace = location.placeId;
    button.textContent = "Vis stedet på kartet";
    button.addEventListener("click", () => {
      const current = travel.getCurrentLocation?.();
      const today = window.CivicationCalendar?.getClock?.()?.dayIndex;
      if (travel.getActiveMapTrip?.() || current?.status !== "arrived" || current.dayIndex !== today
          || current.placeId !== location.placeId || current.dayIndex !== location.dayIndex) return;
      bridge.openPlannedPlace({ place_id: current.placeId, label: current.placeName, purpose: "location" });
    });
    status.replaceChildren(label, " ", button);
    if (refocus) button.focus({ preventScroll: true });
  }

  document.addEventListener("DOMContentLoaded", scheduleRender);
  window.addEventListener("civi:dayCalendarReady", () => {
    if (_activeMenuPlace && _placeMenu && !_placeMenu.root.hidden) refreshTravelChoice(_activeMenuPlace);
    renderDayArrival();
  });
  ["civi:travelReady", "civi:dayReady", "civi:inboxChanged", "civi:dayPhaseChanged", "civi:lifestoryChanged", "civi:travelStateUpdated",
    "civi:leisureActivityChanged", "civi:playerMeetAgendaUpdated", "storage"].forEach(name =>
    window.addEventListener(name, () => {
      if (_activeMenuPlace && _placeMenu && !_placeMenu.root.hidden) refreshTravelChoice(_activeMenuPlace);
    }));
  ["civi:booted", "civi:travelStateUpdated", "civi:dayPhaseChanged", "pageshow", "storage"]
    .forEach(name => window.addEventListener(name, renderDayArrival));
  ["civi:dataReady", "civi:booted", "civi:mapRendered", "resize", "storage"]
    .forEach((eventName) => window.addEventListener(eventName, scheduleRender));
  window.addEventListener("civi:mapZoomChanged", scheduleZoomRender);
  window.addEventListener("civi:booted", restoreMapReturn);
  // History traversal/BFCache may expose a document without a shell boot event.
  window.addEventListener("pageshow", restoreMapReturn);
  if (document.readyState !== "loading") restoreMapReturn();

  window.CivicationHistoryGoPlaceLayer = {
    render: scheduleRender,
    getPlaces: () => _places,
    ensureLoaded,
    getCatalogPlace,
    openPlaceMenu,
    socialContactsAtPlace,
    closePlaceMenu,
    visitHistoryGoPlace,
    projectOsloLatLonToCiviXY,
    resolveAssetType
  };
})();
