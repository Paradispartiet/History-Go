(() => {
  // js/map.ts
  (function() {
    "use strict";
    var _a;
    let MAP = null;
    let mapReady = false;
    let styleReady = false;
    let mapStyleMode = "standard";
    let pendingStyleMode = null;
    let queuedStyleMode = null;
    let isApplyingStyle = false;
    let START = { lat: 59.921, lon: 10.7522, zoom: 13.4 };
    let PLACES = [];
    let visited = {};
    let catColor = (_cat) => "#ffffff";
    let onPlaceClick = (_id) => {
    };
    let userMarker = null;
    const placeAreaMarkers = /* @__PURE__ */ new Map();
    let placeAreaMarkerZoomBound = false;
    const placeDetailMarkers = /* @__PURE__ */ new Map();
    let placeDetailMarkerEventsBound = false;
    let nativeLabelLayoutPending = false;
    let lastPlaceMarkerFeatures = [];
    let appliedPlaceSource = null;
    let appliedPlaceSourceData = "";
    const MAX_TOUCH_DETAIL_MARKERS = 240;
    const placeBadgeImages = /* @__PURE__ */ new Map();
    let r2MapPilotPromise = null;
    function loadMapBadgeImage(image, path) {
      image.src = path;
      const location = window.location;
      if (path !== "bilder/merker/musikk-brodert-v1.webp" || !location || !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname) || new URLSearchParams(location.search).get("r2pilot") !== "1") return;
      if (!r2MapPilotPromise) {
        r2MapPilotPromise = Promise.all([
          import(new URL("js/core/r2-media-pilot.mjs", document.baseURI).href),
          fetch(new URL("docs/R2_MEDIA_VERIFIED_PILOT.json", document.baseURI).href)
        ]).then(async ([pilot, response]) => {
          if (!response.ok) return null;
          return { pilot, manifest: await response.json() };
        }).catch(() => null);
      }
      void r2MapPilotPromise.then((result) => {
        if (!result || !image.isConnected || image.getAttribute("src") !== path) return;
        const plan = result.pilot.resolvePilotImage(path, result.manifest, { enabled: true });
        if (plan.fallback) result.pilot.loadPilotImage(image, plan);
      }).catch(() => {
      });
    }
    let mapIconTierPolicy = null;
    let mapIconTierPending = null;
    function ensureMapIconTierPolicy() {
      if (typeof URL !== "function" || !document.baseURI) return;
      if (!mapIconTierPending) mapIconTierPending = import(new URL("js/ui/place-map-icon-tiers.mjs?v=20261225-tier1", document.baseURI).href).then((module) => module.loadMapIconTiers()).then((policy) => {
        mapIconTierPolicy = policy;
        if (MAP) drawPlaceMarkers();
      }).catch(() => {
      });
    }
    const OSLO_CITY_BADGE_KEY = "city_oslo_by";
    const OSLO_CITY_BADGE_IMAGE = "bilder/merker/by/oslo-brodert-v1.webp";
    let placeBadgeLoadStarted = false;
    let markerMode = "dots";
    const MARKER_MODE_STORAGE_KEY = "hg_map_marker_mode_v2";
    const FAVORITE_ONLY_STORAGE_KEY = "hg_map_favorites_only_v1";
    const FAVORITE_STYLE_STORAGE_KEY = "hg_map_favorite_style_v1";
    const FAVORITE_PLACE_ICONS_KEY = "hg_map_favorite_place_icons_v1";
    const FAVORITE_SYMBOLS = Object.freeze({
      star: "\u2B50",
      heart: "\u2764\uFE0F",
      pin: "\u{1F4CD}",
      flag: "\u{1F6A9}",
      museum: "\u{1F3DB}\uFE0F",
      book: "\u{1F4DA}",
      music: "\u{1F3B5}",
      nature: "\u{1F333}"
    });
    let favoriteViewOnly = false;
    let favoriteMarkerStyle = "dots";
    let favoritePlaceIcons = {};
    function readFavoriteSettings() {
      try {
        favoriteViewOnly = localStorage.getItem(FAVORITE_ONLY_STORAGE_KEY) === "1";
        const storedStyle = localStorage.getItem(FAVORITE_STYLE_STORAGE_KEY) || "dots";
        favoriteMarkerStyle = FAVORITE_SYMBOLS[storedStyle] ? storedStyle : "dots";
        const parsed = JSON.parse(localStorage.getItem(FAVORITE_PLACE_ICONS_KEY) || "{}");
        favoritePlaceIcons = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? Object.fromEntries(Object.entries(parsed).filter(([id, icon]) => id && typeof icon === "string" && FAVORITE_SYMBOLS[icon])) : {};
      } catch {
        favoritePlaceIcons = {};
      }
    }
    function favoriteSymbolMode() {
      return favoriteViewOnly && favoriteMarkerStyle !== "dots";
    }
    function favoriteSymbolFor(id) {
      return FAVORITE_SYMBOLS[favoritePlaceIcons[String(id)] || favoriteMarkerStyle] || "\u2B50";
    }
    function setFavoriteViewOnly(value) {
      favoriteViewOnly = !!value;
      try {
        localStorage.setItem(FAVORITE_ONLY_STORAGE_KEY, favoriteViewOnly ? "1" : "0");
      } catch {
      }
      if (MAP) drawPlaceMarkers();
      return favoriteViewOnly;
    }
    function setFavoriteMarkerStyle(value) {
      favoriteMarkerStyle = FAVORITE_SYMBOLS[value] ? value : "dots";
      try {
        localStorage.setItem(FAVORITE_STYLE_STORAGE_KEY, favoriteMarkerStyle);
      } catch {
      }
      if (MAP) drawPlaceMarkers();
      return favoriteMarkerStyle;
    }
    function setFavoritePlaceIcon(placeId, icon) {
      const id = String(placeId || "").trim();
      if (!id) return;
      if (!icon || icon === "default") delete favoritePlaceIcons[id];
      else if (FAVORITE_SYMBOLS[icon]) favoritePlaceIcons[id] = icon;
      try {
        localStorage.setItem(FAVORITE_PLACE_ICONS_KEY, JSON.stringify(favoritePlaceIcons));
      } catch {
      }
      if (MAP && favoriteSymbolMode()) drawPlaceMarkers();
    }
    readFavoriteSettings();
    const STYLE_STORAGE_KEY = "hg_map_style_mode";
    const STYLE_MODE_STANDARD = "standard";
    const STYLE_MODE_SATELLITE = "satellite";
    const DEFAULT_MAP_PITCH = 18;
    const STYLE_URL_STANDARD = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
    const SRC = "hg-places";
    const L_GLOW = "hg-places-glow";
    const L_HIT = "hg-places-hit";
    const L_DOTS = "hg-places-dots";
    const L_OVERVIEW_DOTS = "hg-places-overview-dots";
    const L_LAB = "hg-places-label";
    const L_AREA_GLOW = "hg-place-areas-glow";
    const L_AREA_HIT = "hg-place-areas-hit";
    const L_AREA_DOTS = "hg-place-areas-dots";
    const L_AREA_LAB = "hg-place-areas-label";
    const PLACE_AREA_MARKER_CLASS = "hg-place-area-marker";
    const PLACE_AREA_LABEL_MIN_ZOOM = 15;
    const PLACE_DETAIL_MIN_ZOOM = 9.8;
    const PLACE_DETAIL_HIT_MIN_ZOOM = 9.8;
    const PLACE_DETAIL_LABEL_MIN_ZOOM = 15;
    const PLACE_DETAIL_BADGE_MIN_ZOOM = 15.8;
    const PLACE_MAP_LOGO_MIN_ZOOM = 11.5;
    const PLACE_DETAIL_FULL_ZOOM = 12.7;
    const PLACE_SCOPE_AREA = "area";
    const PLACE_MAP_LOD_OVERVIEW = "overview";
    const PLACE_MAP_LOD_AREA = "area";
    const PLACE_MAP_LOD_DETAIL = "detail";
    const PLACE_AREA_LOD_FILTER = ["in", ["get", "mapLod"], ["literal", [PLACE_MAP_LOD_OVERVIEW, PLACE_MAP_LOD_AREA]]];
    const PLACE_DETAIL_LOD_FILTER = ["==", ["get", "mapLod"], PLACE_MAP_LOD_DETAIL];
    const PLACE_HIT_LAYERS = [L_AREA_HIT, L_HIT, L_AREA_DOTS, L_DOTS, L_AREA_LAB, L_LAB, L_AREA_GLOW, L_GLOW, L_OVERVIEW_DOTS];
    const PLACE_HIT_PRIORITY = [L_AREA_HIT, L_HIT, L_AREA_DOTS, L_DOTS, L_AREA_LAB, L_LAB, L_AREA_GLOW, L_GLOW, L_OVERVIEW_DOTS];
    const REQUIRED_PLACE_LAYERS = [L_OVERVIEW_DOTS, L_GLOW, L_DOTS, L_LAB, L_AREA_LAB, L_HIT, L_AREA_HIT];
    const PLACE_TAP_TOLERANCE_PX = 22;
    const PLACE_POINTER_MOVE_TOLERANCE_PX = 7;
    const PLACE_GESTURE_COOLDOWN_MS = 180;
    function num(v) {
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    }
    const CONTRACT_VERIFIED_STATUSES = /* @__PURE__ */ new Set(["verified", "verified_geometry", "verified_historical_source"]);
    const CONTRACT_REVIEW_STATUSES = /* @__PURE__ */ new Set(["needs_manual_visual_qa", "needs_source", "legacy_unverified", "historical_approximation"]);
    const CONTRACT_LINEAR_TYPES = /* @__PURE__ */ new Set(["street", "linear_area", "route", "quay", "park", "natural_area"]);
    const CONTRACT_COORD_ROLES = /* @__PURE__ */ new Set(["display_marker", "unlock_point", "label_anchor", "entrance", "building_center", "site_center", "line_anchor", "area_anchor", "historical_anchor"]);
    const CONTRACT_ACCURACY = /* @__PURE__ */ new Set(["rooftop", "entrance", "building", "parcel", "interpolated", "geometric_center", "approximate", "historical_approximation", "semantic_anchor", "unknown"]);
    function hasCoordinateText(value) {
      return typeof value === "string" && value.trim().length > 0;
    }
    function hasStructuredCoordinateAddress(address) {
      return !!address && typeof address === "object" && ["street", "number", "postcode", "city", "country"].some((field) => hasCoordinateText(address[field]));
    }
    function hasCoordinateSourceIdentity(place) {
      return hasCoordinateText(place == null ? void 0 : place.sourceObjectId) || hasStructuredCoordinateAddress(place == null ? void 0 : place.address);
    }
    function coordinateDecimals(value) {
      var _a2;
      const raw = String(value);
      if (/e-/i.test(raw)) return Number(raw.split(/e-/i)[1]) || 0;
      return ((_a2 = raw.split(".")[1]) == null ? void 0 : _a2.length) || 0;
    }
    function hasCoordinateGeometryOrAnchor(place) {
      return !!(place == null ? void 0 : place.geometry) || Array.isArray(place == null ? void 0 : place.anchors) && place.anchors.length > 0 || (place == null ? void 0 : place.coordRole) === "line_anchor" || (place == null ? void 0 : place.coordRole) === "area_anchor";
    }
    function hasCompleteCoordinateContract(place) {
      const locatorType = String((place == null ? void 0 : place.locatorType) || "").trim();
      const sourceProvider = String((place == null ? void 0 : place.sourceProvider) || "").trim();
      const geocodeAccuracy = String((place == null ? void 0 : place.geocodeAccuracy) || "").trim();
      const coordRole = String((place == null ? void 0 : place.coordRole) || "").trim();
      if (!locatorType || !sourceProvider || sourceProvider === "legacy_unknown") return false;
      if (!hasCoordinateSourceIdentity(place)) return false;
      if (!CONTRACT_ACCURACY.has(geocodeAccuracy) || geocodeAccuracy === "approximate" || geocodeAccuracy === "unknown") return false;
      if (!CONTRACT_COORD_ROLES.has(coordRole)) return false;
      if (!hasCoordinateText(place == null ? void 0 : place.coordType) || !hasCoordinateText(place == null ? void 0 : place.coordNote)) return false;
      if (String((place == null ? void 0 : place.coordSource) || "").trim() === "manual_map_check" && !hasCoordinateSourceIdentity(place)) return false;
      if (geocodeAccuracy === "interpolated" && coordRole === "unlock_point") return false;
      if (CONTRACT_LINEAR_TYPES.has(locatorType) && !hasCoordinateGeometryOrAnchor(place)) return false;
      if (["historic_site", "archaeological_site"].includes(locatorType) && !["historical_map", "manual_research"].includes(sourceProvider)) return false;
      return true;
    }
    function getCoordinateTrust(place) {
      const lat = num(place == null ? void 0 : place.lat);
      const lon = num(place == null ? void 0 : place.lon);
      const r = num(place == null ? void 0 : place.r);
      if (lat == null || lon == null || r == null || lat < -90 || lat > 90 || lon < -180 || lon > 180 || r <= 0) return "invalid";
      const coordStatus = String((place == null ? void 0 : place.coordStatus) || "").trim();
      if (!coordStatus || !hasCoordinateText(place == null ? void 0 : place.locatorType) || !hasCoordinateText(place == null ? void 0 : place.sourceProvider)) return "unknown";
      if (coordStatus === "invalid") return "invalid";
      if (CONTRACT_REVIEW_STATUSES.has(coordStatus)) return "review";
      if (coordinateDecimals(lat) < 4 || coordinateDecimals(lon) < 4) return "review";
      if (CONTRACT_VERIFIED_STATUSES.has(coordStatus) && hasCompleteCoordinateContract(place)) return "verified";
      return "review";
    }
    function getDisplayCoordinate(place) {
      const fallback = { lat: num(place == null ? void 0 : place.lat), lon: num(place == null ? void 0 : place.lon), trust: getCoordinateTrust(place), displayOnly: false };
      const point = place == null ? void 0 : place.mapDisplayCoordinate;
      const placeId = String((place == null ? void 0 : place.id) || "");
      const permittedDisplayPlace = placeId.startsWith("lisbon_") || placeId === "lambertseter_gard" && (point == null ? void 0 : point.sourceProvider) === "osm" && (point == null ? void 0 : point.sourceObjectId) === "osm:way:159296981";
      if (!permittedDisplayPlace || !point || point.displayOnly !== true) return fallback;
      if (typeof point.lat !== "number" || typeof point.lon !== "number" || ["r", "anchors", "physicalVisitDisabled"].some((key) => Object.prototype.hasOwnProperty.call(point, key)) || !["current_place", "poi", "building", "street", "square", "park", "linear_area", "institutional_area"].includes(point.locatorType) || !["rooftop", "building", "parcel", "geometric_center", "semantic_anchor"].includes(point.geocodeAccuracy) || typeof point.sourceUrl !== "string" || !/^https:\/\/[^\s]+$/.test(point.sourceUrl) || !["display_marker", "label_anchor", "building_center", "line_anchor", "area_anchor"].includes(point.coordRole) || !["verified", "verified_geometry"].includes(point.coordStatus)) return fallback;
      const sourceIdentity = typeof point.sourceObjectId === "string" && (point.sourceProvider === "osm" && /^osm:(node|way|relation):[1-9]\d*$/.test(point.sourceObjectId) || point.sourceProvider === "municipality" && /^CML:[A-Za-z0-9_]+:[1-9]\d*$/.test(point.sourceObjectId));
      if (!sourceIdentity) return fallback;
      const trust = getCoordinateTrust({ ...point, r: place.r });
      if (trust !== "verified") return fallback;
      if (point.geocodeAccuracy === "semantic_anchor" && (point.coordStatus !== "verified_geometry" || !["line_anchor", "area_anchor"].includes(point.coordRole))) return fallback;
      return { lat: point.lat, lon: point.lon, trust, displayOnly: true };
    }
    function lighten(hex, amount = 0.25) {
      let c = String(hex || "#000000").trim();
      if (c.startsWith("#")) c = c.slice(1);
      if (c.length === 3) c = c.split("").map((ch) => ch + ch).join("");
      if (c.length !== 6) c = "000000";
      const n = parseInt(c, 16);
      if (Number.isNaN(n)) return "rgb(255,255,255)";
      let r = n >> 16 & 255;
      let g = n >> 8 & 255;
      let b = n & 255;
      r = Math.min(255, Math.round(r + 255 * amount));
      g = Math.min(255, Math.round(g + 255 * amount));
      b = Math.min(255, Math.round(b + 255 * amount));
      return `rgb(${r},${g},${b})`;
    }
    function initMap({ containerId = "map", start = START } = {}) {
      START = start || START;
      const el = document.getElementById(containerId);
      if (!el || !window.maplibregl) return null;
      mapStyleMode = getSavedMapStyleMode();
      markerMode = getSavedMarkerMode();
      const initialStyleUrl = getStyleUrlForMode(mapStyleMode);
      if (!initialStyleUrl) {
        console.warn("[HGMap] Naturtro kart krever window.HG_MAPTILER_KEY. Beholder standardkart.");
        mapStyleMode = STYLE_MODE_STANDARD;
        saveMapStyleMode(mapStyleMode);
      }
      try {
        MAP = new maplibregl.Map({
          container: containerId,
          style: getStyleUrlForMode(mapStyleMode),
          center: [START.lon, START.lat],
          zoom: START.zoom,
          pitch: DEFAULT_MAP_PITCH,
          bearing: 0,
          antialias: true
        });
      } catch (error) {
        MAP = null;
        mapReady = false;
        styleReady = false;
        el.dataset.mapUnavailable = "1";
        el.setAttribute("aria-label", "Kart utilgjengelig \u2013 innhold kan fortsatt brukes");
        console.warn("[HGMap] WebGL-kart utilgjengelig; fortsetter uten kart.", error);
        return null;
      }
      if (!useNativeTouchDetailMarkers()) {
        MAP.addControl(
          new maplibregl.NavigationControl({ showCompass: false }),
          "bottom-right"
        );
      }
      MAP.on("style.load", restorePlaceLayersAfterStyleLoad);
      MAP.on("error", (event) => {
        if (!isApplyingStyle || pendingStyleMode !== STYLE_MODE_SATELLITE) return;
        console.warn("[HGMap] Detaljert kartstil kunne ikke lastes; g\xE5r tilbake til Kart.", event == null ? void 0 : event.error);
        queuedStyleMode = null;
        pendingStyleMode = STYLE_MODE_STANDARD;
        try {
          MAP.setStyle(STYLE_URL_STANDARD);
        } catch (error) {
          isApplyingStyle = false;
          pendingStyleMode = null;
          console.warn("[HGMap] Kunne ikke gjenopprette standardkart", error);
        }
      });
      MAP.on("idle", () => {
        if (isApplyingStyle) restorePlaceLayersAfterStyleLoad();
        else ensureMarkers();
      });
      MAP.on("load", () => {
        styleReady = true;
        mapReady = true;
        ensureMapStyleToggle(containerId);
        MAP.resize();
        applyStandardMapPalette();
        drawPlaceMarkers();
        moveMarkersOnTop();
      });
      return MAP;
    }
    function resize() {
      var _a2;
      if (!MAP) return;
      (_a2 = MAP.resize) == null ? void 0 : _a2.call(MAP);
      if (lastPlaceMarkerFeatures.length) {
        syncPlaceAreaDomMarkers(lastPlaceMarkerFeatures);
        syncPlaceDetailDomMarkers(lastPlaceMarkerFeatures);
      }
    }
    function getMap() {
      return MAP;
    }
    function setPlaces(arr) {
      PLACES = Array.isArray(arr) ? arr : [];
      if (MAP) drawPlaceMarkers();
    }
    function setVisited(obj) {
      visited = obj || {};
      if (MAP) drawPlaceMarkers();
    }
    function setCatColor(fn) {
      if (typeof fn === "function") catColor = fn;
      if (MAP) drawPlaceMarkers();
    }
    function setOnPlaceClick(fn) {
      if (typeof fn === "function") onPlaceClick = fn;
    }
    function setDataReady(_) {
    }
    function getSavedMapStyleMode() {
      try {
        if (localStorage.getItem(STYLE_STORAGE_KEY) !== STYLE_MODE_STANDARD) {
          localStorage.setItem(STYLE_STORAGE_KEY, STYLE_MODE_STANDARD);
        }
      } catch {
      }
      return STYLE_MODE_STANDARD;
    }
    function saveMapStyleMode(mode) {
      try {
        localStorage.setItem(STYLE_STORAGE_KEY, mode);
      } catch {
      }
    }
    function getMapTilerKey() {
      const key = String(window.HG_MAPTILER_KEY || window.MAPTILER_KEY || "").trim();
      return key || "";
    }
    function getStyleUrlForMode(mode) {
      if (mode !== STYLE_MODE_SATELLITE) return STYLE_URL_STANDARD;
      const key = getMapTilerKey();
      if (!key) return null;
      const customStyleUrl = String(window.HG_NATURTRO_STYLE_URL || "").trim();
      if (customStyleUrl) {
        if (/([?&])key=/.test(customStyleUrl)) return customStyleUrl;
        const sep = customStyleUrl.includes("?") ? "&" : "?";
        return `${customStyleUrl}${sep}key=${encodeURIComponent(key)}`;
      }
      const styleId = String(window.HG_NATURTRO_STYLE_ID || "streets-v4").trim() || "streets-v4";
      return `https://api.maptiler.com/maps/${encodeURIComponent(styleId)}/style.json?key=${encodeURIComponent(key)}`;
    }
    function restorePlaceLayersAfterStyleLoad() {
      if (!MAP) return;
      styleReady = true;
      if (pendingStyleMode) {
        mapStyleMode = pendingStyleMode;
        pendingStyleMode = null;
        isApplyingStyle = false;
        saveMapStyleMode(mapStyleMode);
      }
      mapReady = true;
      applyStandardMapPalette();
      drawPlaceMarkers();
      moveMarkersOnTop();
      MAP.resize();
      renderMapStyleToggle();
      const queued = queuedStyleMode;
      queuedStyleMode = null;
      if (queued && queued !== mapStyleMode) applyMapStyle(queued);
    }
    function applyMapStyle(nextMode) {
      var _a2;
      if (!MAP || typeof MAP.setStyle !== "function") return;
      const desired = nextMode === STYLE_MODE_SATELLITE ? STYLE_MODE_SATELLITE : STYLE_MODE_STANDARD;
      if (isApplyingStyle) {
        queuedStyleMode = desired;
        return;
      }
      if (desired === mapStyleMode) {
        ensureMarkers();
        renderMapStyleToggle();
        return;
      }
      const styleUrl = getStyleUrlForMode(desired);
      if (!styleUrl) {
        console.warn("[HGMap] Detaljert kart er ikke konfigurert; behold kartvisning.");
        renderMapStyleToggle();
        return;
      }
      isApplyingStyle = true;
      styleReady = false;
      pendingStyleMode = desired;
      try {
        MAP.setStyle(styleUrl);
      } catch (error) {
        console.warn("[HGMap] Kartstil kunne ikke lastes", error);
        isApplyingStyle = false;
        pendingStyleMode = null;
        queuedStyleMode = null;
        styleReady = Boolean((_a2 = MAP.getStyle) == null ? void 0 : _a2.call(MAP));
        renderMapStyleToggle();
        ensureMarkers();
      }
    }
    function ensureMapStyleToggle(containerId) {
      const controls = document.querySelector(".map-controls");
      if (!controls || controls.querySelector(".hg-map-style-toggle")) {
        renderMapStyleToggle();
        return;
      }
      const wrap = document.createElement("div");
      wrap.className = "hg-map-style-toggle";
      wrap.innerHTML = `
      <button type="button" class="hg-map-style-btn" data-mode="standard" aria-pressed="false" data-i18n="ui.attr.map">Kart</button>
      <button type="button" class="hg-map-style-btn" data-mode="satellite" aria-pressed="false" data-i18n="ui.map.detailed">Detaljert</button>
    `;
      const onStyleTogglePress = (ev) => {
        var _a2, _b, _c, _d;
        const btn = (_b = (_a2 = ev.target) == null ? void 0 : _a2.closest) == null ? void 0 : _b.call(_a2, ".hg-map-style-btn");
        if (!btn) return;
        (_c = ev.preventDefault) == null ? void 0 : _c.call(ev);
        (_d = ev.stopPropagation) == null ? void 0 : _d.call(ev);
        applyMapStyle(btn.dataset.mode);
      };
      wrap.addEventListener("click", onStyleTogglePress);
      controls.insertBefore(wrap, controls.firstChild);
      renderMapStyleToggle();
      const mapEl = (
        /** @type {HTMLElement & { __hgResizeBound?: boolean }} */
        document.getElementById(containerId)
      );
      if (mapEl && !mapEl.__hgResizeBound) {
        window.addEventListener("orientationchange", resize, { passive: true });
        window.addEventListener("resize", resize, { passive: true });
        mapEl.__hgResizeBound = true;
      }
    }
    function renderMapStyleToggle() {
      const wrap = document.querySelector(".hg-map-style-toggle");
      if (!wrap) return;
      wrap.querySelectorAll(".hg-map-style-btn").forEach((btn) => {
        const isActive = btn.dataset.mode === mapStyleMode;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-pressed", isActive ? "true" : "false");
      });
    }
    function setPaintPropertyIfSupported(layerId, property, value) {
      if (!MAP || !MAP.getLayer(layerId)) return;
      try {
        if (typeof MAP.getPaintProperty === "function" && JSON.stringify(MAP.getPaintProperty(layerId, property)) === JSON.stringify(value)) return;
        MAP.setPaintProperty(layerId, property, value);
      } catch {
      }
    }
    function getStandardFillPaint(layerName) {
      if (/water|ocean|river|lake|canal|reservoir/.test(layerName)) {
        return { color: "#527e9f", opacity: 0.94 };
      }
      if (/park|grass|green|garden|pitch/.test(layerName)) {
        return { color: "#a6bc91", opacity: 0.72 };
      }
      if (/wood|forest|natural|landcover|cemetery/.test(layerName)) {
        return { color: "#8eaa7b", opacity: 0.62 };
      }
      if (/landuse|farmland|meadow|scrub/.test(layerName)) {
        return { color: "#c8d6b4", opacity: 0.52 };
      }
      if (/building/.test(layerName)) {
        return { color: "#d6c5ab", opacity: 0.48 };
      }
      if (/land|earth/.test(layerName)) {
        return { color: "#f2e8d5", opacity: 1 };
      }
      return null;
    }
    function getStandardRoadLinePaint(layerName) {
      if (/rail/.test(layerName)) {
        return { color: "#b9b4aa", opacity: 0.52 };
      }
      const isRoad = /road|transportation|highway|street|motorway|trunk|primary|secondary|tertiary|minor|service|tunnel|bridge|path|pedestrian|foot/.test(layerName);
      if (!isRoad) return null;
      if (/casing|outline|shadow/.test(layerName)) {
        return { color: "#d2cbbd", opacity: 0.44 };
      }
      if (/motorway|trunk/.test(layerName)) {
        return { color: "#d8c7ab", opacity: 0.68 };
      }
      if (/primary|secondary/.test(layerName)) {
        return { color: "#ddd6c9", opacity: 0.62 };
      }
      if (/tertiary/.test(layerName)) {
        return { color: "#e3ded3", opacity: 0.54 };
      }
      if (/path|foot|pedestrian|service|minor/.test(layerName)) {
        return { color: "#ebe5d9", opacity: 0.4 };
      }
      return { color: "#e2dbcf", opacity: 0.48 };
    }
    function getStandardLabelPaint(layerName) {
      if (/road|transportation|highway|street/.test(layerName)) {
        return {
          color: "#63594c",
          haloColor: "rgba(250,247,239,0.88)",
          haloWidth: 0.9,
          haloBlur: 0.25,
          opacity: 0.68
        };
      }
      if (/water|marine/.test(layerName)) {
        return {
          color: "#163b59",
          haloColor: "rgba(235,247,251,0.86)",
          haloWidth: 1.05,
          haloBlur: 0.25,
          opacity: 0.86
        };
      }
      if (/poi|park/.test(layerName)) {
        return {
          color: "#365d3e",
          haloColor: "rgba(248,246,238,0.88)",
          haloWidth: 1.05,
          haloBlur: 0.25,
          opacity: 0.78
        };
      }
      if (/place|settlement|city|town|village/.test(layerName)) {
        return {
          color: "#263c4d",
          haloColor: "rgba(250,247,239,0.92)",
          haloWidth: 1.2,
          haloBlur: 0.22,
          opacity: 0.9
        };
      }
      return {
        color: "#46504b",
        haloColor: "rgba(250,247,239,0.88)",
        haloWidth: 1,
        haloBlur: 0.24,
        opacity: 0.76
      };
    }
    function tuneStandardBaseMapStyle() {
      var _a2;
      if (!MAP || mapStyleMode !== STYLE_MODE_STANDARD || !MAP.getStyle) return;
      const style = MAP.getStyle();
      const layers = Array.isArray(style == null ? void 0 : style.layers) ? style.layers : [];
      for (const layer of layers) {
        const id = layer == null ? void 0 : layer.id;
        if (!id || id.startsWith("hg-")) continue;
        const sourceLayer = String(layer["source-layer"] || "").toLowerCase();
        const layerName = `${id} ${sourceLayer}`.toLowerCase();
        const layerType = layer.type;
        if (layerType === "background") {
          setPaintPropertyIfSupported(id, "background-color", "#f2e8d5");
          continue;
        }
        if (layerType === "fill") {
          const fillPaint = getStandardFillPaint(layerName);
          if (fillPaint) {
            setPaintPropertyIfSupported(id, "fill-color", fillPaint.color);
            setPaintPropertyIfSupported(id, "fill-opacity", fillPaint.opacity);
          }
          continue;
        }
        if (layerType === "line") {
          const roadPaint = getStandardRoadLinePaint(layerName);
          if (roadPaint) {
            setPaintPropertyIfSupported(id, "line-color", roadPaint.color);
            setPaintPropertyIfSupported(id, "line-opacity", roadPaint.opacity);
            continue;
          }
          if (/water|river|stream/.test(layerName)) {
            setPaintPropertyIfSupported(id, "line-color", "#527e9f");
            setPaintPropertyIfSupported(id, "line-opacity", 0.72);
          }
          continue;
        }
        if (layerType === "symbol" && ((_a2 = layer.layout) == null ? void 0 : _a2["text-field"])) {
          const labelPaint = getStandardLabelPaint(layerName);
          setPaintPropertyIfSupported(id, "text-color", labelPaint.color);
          setPaintPropertyIfSupported(id, "text-halo-color", labelPaint.haloColor);
          setPaintPropertyIfSupported(id, "text-halo-width", labelPaint.haloWidth);
          setPaintPropertyIfSupported(id, "text-halo-blur", labelPaint.haloBlur);
          setPaintPropertyIfSupported(id, "text-opacity", labelPaint.opacity);
        }
      }
    }
    function applyStandardMapPalette() {
      if (!MAP || mapStyleMode !== STYLE_MODE_STANDARD) return;
      if (!styleReady) return;
      tuneStandardBaseMapStyle();
      moveMarkersOnTop();
    }
    function setUser(lat, lon, { fly = false } = {}) {
      lat = num(lat);
      lon = num(lon);
      if (lat == null || lon == null || !MAP) return;
      const ll = [lon, lat];
      if (!userMarker) {
        const dot = document.createElement("div");
        dot.className = "hg-user-dot";
        dot.style.width = "14px";
        dot.style.height = "14px";
        dot.style.borderRadius = "50%";
        dot.style.background = "rgba(0,0,0,0.85)";
        dot.style.border = "2px solid rgba(255,255,255,0.95)";
        dot.style.boxShadow = "0 0 10px rgba(0,0,0,0.35)";
        userMarker = new maplibregl.Marker({ element: dot, anchor: "center" }).setLngLat(ll).addTo(MAP);
      } else {
        userMarker.setLngLat(ll);
      }
      if (fly) {
        MAP.flyTo({
          center: ll,
          zoom: Math.max(MAP.getZoom() || 13, 15),
          speed: 1.2
        });
      }
    }
    function removeIfExists() {
      if (!MAP) return;
      [L_AREA_LAB, L_LAB, L_AREA_HIT, L_HIT, L_AREA_DOTS, L_DOTS, L_AREA_GLOW, L_GLOW, L_OVERVIEW_DOTS].forEach((id) => {
        if (MAP.getLayer(id)) MAP.removeLayer(id);
      });
      if (MAP.getSource(SRC)) MAP.removeSource(SRC);
    }
    function isStandardMapStyle() {
      return mapStyleMode === STYLE_MODE_STANDARD;
    }
    function getPlaceMarkerBorder(categoryId, fallbackColor) {
      const secondaryColorFn = window.catSecondaryColor;
      if (typeof secondaryColorFn === "function") {
        const secondaryColor = String(secondaryColorFn(categoryId) || "").trim();
        if (secondaryColor) return secondaryColor;
      }
      return fallbackColor || "#6c757d";
    }
    function getPlaceMarkerStrokeWidth(isArea = false) {
      if (isArea) return isStandardMapStyle() ? 2.4 : 1.8;
      return isStandardMapStyle() ? 1.45 : 1.15;
    }
    function getPlaceDetailVisibility(opacity) {
      return [
        "interpolate",
        ["linear"],
        ["zoom"],
        PLACE_DETAIL_MIN_ZOOM,
        0,
        PLACE_DETAIL_FULL_ZOOM,
        opacity === void 0 ? 1 : opacity
      ];
    }
    function interpolatePlaceAreaMarkerSide(zoom, isVisited) {
      const stops = [[7, 7], [9.5, 8], [12, 9.5], [16, 11], [18, 12.5]];
      const bonus = isVisited ? Math.max(0.2, Math.min(0.5, 0.2 + (zoom - 7) * (0.3 / 11))) : 0;
      if (zoom <= stops[0][0]) return stops[0][1] + bonus;
      for (let index = 1; index < stops.length; index += 1) {
        const [rightZoom, rightSide] = stops[index];
        const [leftZoom, leftSide] = stops[index - 1];
        if (zoom <= rightZoom) {
          const progress = (zoom - leftZoom) / (rightZoom - leftZoom);
          return leftSide + (rightSide - leftSide) * progress + bonus;
        }
      }
      return stops[stops.length - 1][1] + bonus;
    }
    function updatePlaceAreaDomMarkerSizes() {
      var _a2, _b, _c, _d, _e, _f, _g, _h;
      if (!MAP) return;
      const zoom = Number(((_a2 = MAP.getZoom) == null ? void 0 : _a2.call(MAP)) || 10);
      const selectedLogos = selectMapLogoEntries([...placeAreaMarkers.values()], lastPlaceMarkerFeatures, zoom);
      for (const entry of placeAreaMarkers.values()) {
        const logoSide = selectedLogos.get(entry) || 0;
        const showLogo = logoSide > 0;
        const showStandard = !showLogo && standardMapIconVisible(entry, zoom);
        (_c = (_b = entry.element.classList) == null ? void 0 : _b.toggle) == null ? void 0 : _c.call(_b, "has-standard-map-icon", showStandard);
        const showBadge = !showLogo && isBadgeMarkerMode() && !!((_d = entry.badgeImage) == null ? void 0 : _d.complete) && entry.badgeImage.dataset.placeMapLogo !== "1" && entry.badgeImage.naturalWidth > 0 && !showStandard;
        (_f = (_e = entry.element.classList) == null ? void 0 : _e.toggle) == null ? void 0 : _f.call(_e, "has-category-badge", showBadge);
        const showFavorite = favoriteSymbolMode() && !!entry.favoriteSymbol;
        (_h = (_g = entry.element.classList) == null ? void 0 : _g.toggle) == null ? void 0 : _h.call(_g, "has-favorite-icon", showFavorite);
        if (entry.element.classList && typeof entry.element.classList.toggle === "function") entry.element.classList.toggle("has-place-illustration", showLogo);
        const side = showBadge ? mapBadgeDiameter(zoom) : interpolatePlaceAreaMarkerSide(zoom, entry.visited);
        const renderedSide = showFavorite ? Math.max(26, Math.min(42, 26 + (zoom - 11) * 2)) : showLogo ? logoSide : showStandard ? mapStandardIconSize(zoom) : side;
        if (entry.favoriteSymbol) entry.favoriteSymbol.style.fontSize = `${Math.min(28, renderedSide * 0.66).toFixed(1)}px`;
        entry.element.style.width = `${renderedSide.toFixed(2)}px`;
        entry.element.style.height = `${renderedSide.toFixed(2)}px`;
        entry.element.style.borderWidth = showBadge ? side < 6 ? "0px" : `${Math.min(2, side * 0.12).toFixed(2)}px` : showStandard || showFavorite ? "0px" : "2px";
      }
      scheduleNativeDetailLabelLayout();
    }
    function mapLogoVisible(entry, zoom) {
      const image = entry.logoImage;
      return !favoriteViewOnly && zoom >= PLACE_MAP_LOGO_MIN_ZOOM && !!image && image.dataset.placeMapLogo === "1" && image.complete && image.naturalWidth > 0;
    }
    function mapLogoSize(zoom) {
      if (zoom < PLACE_DETAIL_BADGE_MIN_ZOOM) return 24 + 36 * Math.max(0, zoom - PLACE_MAP_LOGO_MIN_ZOOM) / (PLACE_DETAIL_BADGE_MIN_ZOOM - PLACE_MAP_LOGO_MIN_ZOOM);
      return Math.min(220, 60 + Math.max(0, zoom - PLACE_DETAIL_BADGE_MIN_ZOOM) * 30);
    }
    function mapStandardIconSize(zoom) {
      return Math.max(18, Math.min(36, 18 + (zoom - PLACE_MAP_LOGO_MIN_ZOOM) * 3));
    }
    function standardMapIconVisible(entry, zoom) {
      var _a2;
      return !favoriteViewOnly && zoom >= PLACE_MAP_LOGO_MIN_ZOOM && !!((_a2 = entry.standardImage) == null ? void 0 : _a2.complete) && entry.standardImage.naturalWidth > 0;
    }
    function mapLogoFallbackSide(feature, zoom) {
      const area = feature.properties.mapLod !== PLACE_MAP_LOD_DETAIL;
      const badge = isBadgeMarkerMode() ? mapBadgeDiameter(zoom) : 0;
      const standard = mapStandardSrc(String(feature.properties.id || ""), zoom) ? mapStandardIconSize(zoom) : 0;
      if (area) return Math.max(badge, standard, interpolatePlaceAreaMarkerSide(zoom, feature.properties.visited === 1) + 2);
      if (useNativeTouchDetailMarkers()) return Math.max(badge, standard, nativeDetailDotDiameter(zoom) + 1);
      const vectorRadius = Math.max(3.4, Math.min(6.8, 3.4 + (zoom - 9.8) * 0.42));
      return Math.max(badge, standard, 2 * (vectorRadius + getPlaceMarkerStrokeWidth(false)));
    }
    function selectMapLogoEntries(entries, features, zoom) {
      const selected = /* @__PURE__ */ new Map();
      const candidates = entries.filter((entry) => mapLogoVisible(entry, zoom) && entry.element.style.opacity !== "0");
      if (!candidates.length || !MAP || typeof MAP.project !== "function") return selected;
      const points = /* @__PURE__ */ new Map();
      for (const feature of features) {
        const id = String(feature.properties.id || "");
        if (!id || feature.properties.coordinateTrust === "invalid") continue;
        const point = MAP.project(feature.geometry.coordinates);
        if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
        const area = feature.properties.mapLod !== PLACE_MAP_LOD_DETAIL;
        const fallback = mapLogoFallbackSide(feature, zoom);
        points.set(id, { point, half: fallback / 2, area, logo: !!mapLogoSrc(id, zoom), size: 0 });
      }
      const target = mapLogoSize(zoom);
      const minimum = Math.min(target, Math.max(18, target * 0.55));
      const gap = 3;
      const cell = 64;
      const grid = /* @__PURE__ */ new Map();
      let largestHalf = target / 2;
      for (const item of points.values()) {
        const key = Math.floor(item.point.x / cell) + ":" + Math.floor(item.point.y / cell);
        let bucket = grid.get(key);
        if (!bucket) {
          bucket = [];
          grid.set(key, bucket);
        }
        bucket.push(item);
        largestHalf = Math.max(largestHalf, item.half);
      }
      function availableHalf(candidate, limit) {
        const reach = limit + largestHalf + gap;
        let available = limit;
        for (let x = Math.floor((candidate.point.x - reach) / cell); x <= Math.floor((candidate.point.x + reach) / cell); x++) {
          for (let y = Math.floor((candidate.point.y - reach) / cell); y <= Math.floor((candidate.point.y + reach) / cell); y++) {
            for (const other of grid.get(x + ":" + y) || []) {
              if (other === candidate) continue;
              const distance = Math.max(Math.abs(candidate.point.x - other.point.x), Math.abs(candidate.point.y - other.point.y));
              available = Math.min(available, distance - other.half - gap);
            }
          }
        }
        return available;
      }
      const eligible = [...points.entries()].filter(([, item]) => item.logo).sort(([a, left], [b, right]) => Number(right.area) - Number(left.area) || (a < b ? -1 : a > b ? 1 : 0));
      for (const [, item] of eligible) {
        if (availableHalf(item, minimum / 2) < minimum / 2) continue;
        item.half = minimum / 2;
        item.size = minimum;
      }
      for (const [, item] of eligible) {
        if (!item.size) continue;
        item.half = Math.max(item.half, availableHalf(item, target / 2));
        item.size = item.half * 2;
      }
      for (const entry of candidates) {
        const item = points.get(entry.element.dataset.placeId);
        if (item && item.size) selected.set(entry, item.size);
      }
      return selected;
    }
    function mapLogoSrc(id, zoom) {
      var _a2;
      if (favoriteViewOnly || zoom < PLACE_MAP_LOGO_MIN_ZOOM) return "";
      const registry = window.HGPlaceMapLogos;
      const src = registry ? registry.getMapSource(id, zoom, false, false) : "";
      return src && ((_a2 = mapIconTierPolicy == null ? void 0 : mapIconTierPolicy.classify(id, src)) == null ? void 0 : _a2.tier) === "standard" ? "" : src;
    }
    function mapStandardSrc(id, zoom) {
      var _a2;
      if (favoriteViewOnly || zoom < PLACE_MAP_LOGO_MIN_ZOOM || !mapIconTierPolicy) return "";
      const registry = window.HGPlaceMapLogos;
      const src = registry ? registry.getMapSource(id, zoom, false, false) : "";
      const tier = src && mapIconTierPolicy.classify(id, src);
      if ((tier == null ? void 0 : tier.tier) === "standard") return tier.src;
      return ((_a2 = mapIconTierPolicy.fallback(id)) == null ? void 0 : _a2.src) || "";
    }
    const pendingMapMarkerImageRefreshes = /* @__PURE__ */ new Set();
    function scheduleMapMarkerImageRefresh(onChange) {
      if (typeof window === "undefined" || typeof window.requestAnimationFrame !== "function") {
        onChange();
        return;
      }
      if (pendingMapMarkerImageRefreshes.has(onChange)) return;
      pendingMapMarkerImageRefreshes.add(onChange);
      window.requestAnimationFrame(() => {
        pendingMapMarkerImageRefreshes.delete(onChange);
        onChange();
      });
    }
    function syncMapMarkerImage(entry, kind, src, badgeClass, onChange) {
      const srcKey = kind + "Src";
      const imageKey = kind + "Image";
      if ((entry[srcKey] || "") === src) return;
      if (entry[imageKey]) entry[imageKey].remove();
      entry[srcKey] = src;
      entry[imageKey] = null;
      if (!src) return;
      const image = document.createElement("img");
      image.className = kind === "logo" ? "hg-place-map-illustration" : kind === "standard" ? "hg-place-map-standard" : badgeClass;
      image.alt = "";
      image.draggable = false;
      if (kind === "logo") image.dataset.placeMapLogo = "1";
      if (kind === "standard") image.dataset.placeMapStandard = "1";
      const changed = () => {
        if (entry[imageKey] === image) scheduleMapMarkerImageRefresh(onChange);
      };
      image.addEventListener("load", changed);
      image.addEventListener("error", changed);
      entry[imageKey] = image;
      entry.element.appendChild(image);
      if (kind === "logo" || kind === "standard") image.src = src;
      else loadMapBadgeImage(image, src);
    }
    function syncPlaceAreaDomMarkers(features) {
      var _a2, _b;
      if (!MAP || typeof (maplibregl == null ? void 0 : maplibregl.Marker) !== "function") return;
      const activeIds = /* @__PURE__ */ new Set();
      for (const feature of features) {
        if (![PLACE_MAP_LOD_OVERVIEW, PLACE_MAP_LOD_AREA].includes((_a2 = feature == null ? void 0 : feature.properties) == null ? void 0 : _a2.mapLod)) continue;
        const id = String(feature.properties.id || "").trim();
        if (!id) continue;
        activeIds.add(id);
        let entry = placeAreaMarkers.get(id);
        if (!entry) {
          const element = document.createElement("div");
          element.className = PLACE_AREA_MARKER_CLASS;
          element.dataset.placeId = id;
          element.setAttribute("aria-hidden", "true");
          element.style.boxSizing = "border-box";
          element.style.borderStyle = "solid";
          element.style.borderWidth = "2px";
          element.style.borderRadius = "0";
          element.style.pointerEvents = "none";
          element.style.zIndex = "12";
          const marker = new maplibregl.Marker({ element, anchor: "center" }).setLngLat(feature.geometry.coordinates).addTo(MAP);
          entry = { marker, element, visited: false, badgeImage: null, badgeSrc: "" };
          placeAreaMarkers.set(id, entry);
        } else {
          if (entry.element.isConnected === false) entry.marker.addTo(MAP);
          entry.marker.setLngLat(feature.geometry.coordinates);
        }
        if (!entry.label && typeof entry.element.appendChild === "function") {
          const label = document.createElement("span");
          label.className = "hg-place-detail-label";
          label.setAttribute("aria-hidden", "true");
          label.style.display = "none";
          entry.element.appendChild(label);
          entry.label = label;
        }
        if (entry.label) entry.label.textContent = String(feature.properties.name || id);
        entry.visited = feature.properties.visited === 1;
        entry.element.style.backgroundColor = feature.properties.fill;
        const markerBorder = String(feature.properties.border || "").trim();
        const markerFill = String(feature.properties.fill || "").trim();
        entry.element.style.borderColor = !markerBorder || markerBorder.toLowerCase() === markerFill.toLowerCase() ? "#17212a" : markerBorder;
        entry.element.style.opacity = ["review", "unknown"].includes(feature.properties.coordinateTrust) ? "0.9" : "1";
        entry.element.style.boxShadow = "0 0 0 1px rgba(0,0,0,.42), 0 1px 4px rgba(0,0,0,.3)";
        const favoriteEmoji = favoriteSymbolMode() ? favoriteSymbolFor(id) : "";
        if (entry.favoriteEmoji !== favoriteEmoji) {
          (_b = entry.favoriteSymbol) == null ? void 0 : _b.remove();
          entry.favoriteEmoji = favoriteEmoji;
          entry.favoriteSymbol = null;
          if (favoriteEmoji) {
            const symbol = document.createElement("span");
            symbol.className = "hg-place-favorite-symbol";
            symbol.textContent = favoriteEmoji;
            symbol.setAttribute("aria-hidden", "true");
            entry.element.appendChild(symbol);
            entry.favoriteSymbol = symbol;
          }
        }
        const logoSrc = mapLogoSrc(id, Number(MAP.getZoom() || 10));
        const badgeSrc = isBadgeMarkerMode() ? placeBadgeImages.get(feature.properties.badgeKey || badgeCategoryId(feature.properties.category)) || "" : "";
        syncMapMarkerImage(entry, "badge", badgeSrc, "hg-place-area-badge", updatePlaceAreaDomMarkerSizes);
        syncMapMarkerImage(entry, "logo", logoSrc, "hg-place-area-badge", updatePlaceAreaDomMarkerSizes);
        syncMapMarkerImage(entry, "standard", mapStandardSrc(id, Number(MAP.getZoom() || 10)), "hg-place-area-badge", updatePlaceAreaDomMarkerSizes);
      }
      for (const [id, entry] of placeAreaMarkers) {
        if (activeIds.has(id)) continue;
        entry.marker.remove();
        placeAreaMarkers.delete(id);
      }
      if (!placeAreaMarkerZoomBound) {
        MAP.on("zoom", updatePlaceAreaDomMarkerSizes);
        MAP.on("moveend", updatePlaceAreaDomMarkerSizes);
        MAP.on("resize", updatePlaceAreaDomMarkerSizes);
        MAP.on("zoomend", () => syncPlaceAreaDomMarkers(lastPlaceMarkerFeatures));
        placeAreaMarkerZoomBound = true;
      }
      updatePlaceAreaDomMarkerSizes();
    }
    function getSavedMarkerMode() {
      try {
        return window.localStorage.getItem(MARKER_MODE_STORAGE_KEY) === "badges" ? "badges" : "dots";
      } catch {
        return "dots";
      }
    }
    function isBadgeMarkerMode() {
      return !favoriteViewOnly && markerMode === "badges";
    }
    function setMarkerMode(nextMode) {
      markerMode = nextMode === "dots" ? "dots" : "badges";
      try {
        window.localStorage.setItem(MARKER_MODE_STORAGE_KEY, markerMode);
      } catch {
      }
      if (MAP) drawPlaceMarkers();
      return markerMode;
    }
    function mapBadgeDiameter(zoom) {
      if (Number.isNaN(zoom)) return 8;
      return Math.max(8, Math.min(64, 8 + (zoom - 8) * 4));
    }
    function badgeCategoryId(value) {
      var _a2;
      return String(((_a2 = window.catIdFromDisplay) == null ? void 0 : _a2.call(window, value)) || value || "").trim().toLowerCase();
    }
    function badgeKeyForPlace(place) {
      const category = badgeCategoryId(place && place.category);
      if (category !== "by") return category;
      const source = String(place && (place.sourceFile || place._sourceFile || place.file) || "").replace(/\\/g, "/").replace(/^\.?\//, "").replace(/^data\//, "").toLowerCase();
      return source.startsWith("places/by/oslo/") ? OSLO_CITY_BADGE_KEY : category;
    }
    function ensurePlaceBadgeImages() {
      var _a2;
      const setBadges = (badges) => {
        for (const badge of Array.isArray(badges) ? badges : []) {
          const id = badgeCategoryId(badge == null ? void 0 : badge.id);
          const image = String((badge == null ? void 0 : badge.image) || "").trim();
          if (id && /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(image)) placeBadgeImages.set(id, image);
        }
        placeBadgeImages.set(OSLO_CITY_BADGE_KEY, OSLO_CITY_BADGE_IMAGE);
        if (lastPlaceMarkerFeatures.length && MAP) drawPlaceMarkers();
      };
      const existing = window.BADGES;
      if (Array.isArray(existing) && existing.length) {
        if (!placeBadgeImages.size) setBadges(existing);
        return;
      }
      if (placeBadgeLoadStarted) return;
      const loadBadges = (_a2 = window.DataHub) == null ? void 0 : _a2.loadBadges;
      if (typeof loadBadges !== "function") return;
      placeBadgeLoadStarted = true;
      Promise.resolve(loadBadges()).then(setBadges).catch((error) => {
        console.warn("[HGMap] Badge images unavailable; keeping place dots", error);
      });
    }
    function useNativeTouchDetailMarkers() {
      var _a2;
      const width = Number(window.innerWidth || 0);
      if (Number(((_a2 = window.navigator) == null ? void 0 : _a2.maxTouchPoints) || 0) >= 1) return true;
      if (typeof window.matchMedia === "function") {
        return window.matchMedia("(max-width: 1199px), (pointer: coarse)").matches;
      }
      return width > 0 && width <= 1199;
    }
    function nativeDetailDotDiameter(zoom) {
      return Math.max(3.5, Math.min(8.5, 3.5 + (zoom - PLACE_DETAIL_MIN_ZOOM) * 0.78));
    }
    function nativeDetailBadgeDiameter(zoom) {
      return mapBadgeDiameter(zoom);
    }
    function hideNativeDetailLabels() {
      for (const entry of [...placeAreaMarkers.values(), ...placeDetailMarkers.values()]) {
        if (!entry.label) continue;
        entry.label.style.display = "none";
        entry.label.style.visibility = "hidden";
      }
    }
    function scheduleNativeDetailLabelLayout() {
      if (nativeLabelLayoutPending) return;
      if (typeof window.requestAnimationFrame !== "function") {
        updateNativeDetailLabelVisibility();
        return;
      }
      nativeLabelLayoutPending = true;
      window.requestAnimationFrame(() => {
        nativeLabelLayoutPending = false;
        updateNativeDetailLabelVisibility();
      });
    }
    function updateNativeDetailLabelVisibility() {
      if (!MAP) return;
      hideNativeDetailLabels();
      const zoom = Number(MAP.getZoom ? MAP.getZoom() : START.zoom);
      const illustratedMinZoom = 13.5;
      if (!Number.isFinite(zoom) || zoom < illustratedMinZoom || MAP.isMoving && MAP.isMoving()) return;
      const container = MAP.getContainer ? MAP.getContainer() : document.getElementById("map");
      if (!container || typeof container.getBoundingClientRect !== "function" || typeof container.querySelectorAll !== "function") return;
      const viewport = container.getBoundingClientRect();
      if (viewport.width <= 0 || viewport.height <= 0) return;
      const occupied = [];
      const obstacles = container.querySelectorAll(".maplibregl-marker, .hg-place-detail-marker, .hg-place-area-marker, [data-hg-map-collision-obstacle]");
      const controls = typeof document.querySelectorAll === "function" ? document.querySelectorAll(".map-controls") : [];
      for (const obstacle of [...obstacles, ...controls]) {
        if (obstacle.hasAttribute && obstacle.hasAttribute("hidden")) continue;
        if (typeof obstacle.getBoundingClientRect !== "function") continue;
        const rect = obstacle.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && rect.right > viewport.left && rect.left < viewport.right && rect.bottom > viewport.top && rect.top < viewport.bottom) occupied.push(rect);
      }
      const entries = [];
      for (const [id, entry] of placeAreaMarkers) entries.push({ id: String(id), entry, area: true });
      for (const [id, entry] of placeDetailMarkers) entries.push({ id: String(id), entry, area: false });
      const ranked = entries.map((item) => {
        const classes = item.entry.element.classList;
        const illustrated = !!(classes && classes.contains && classes.contains("has-place-illustration"));
        return { ...item, illustrated, priority: illustrated ? item.area ? 0 : 1 : item.area ? 2 : 3 };
      }).sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
      if (typeof MAP.queryRenderedFeatures === "function" && typeof MAP.project === "function" && typeof MAP.getLayer === "function" && MAP.getLayer(L_DOTS) && !useNativeTouchDetailMarkers()) {
        try {
          for (const feature of MAP.queryRenderedFeatures(void 0, { layers: [L_DOTS] })) {
            if (!feature.properties || !feature.geometry || feature.geometry.type !== "Point") continue;
            const id = String(feature.properties.id || "");
            if (!id || feature.properties.coordinateTrust === "invalid") continue;
            const point = MAP.project(feature.geometry.coordinates);
            if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
            const half = mapLogoFallbackSide(feature, zoom) / 2;
            if (!Number.isFinite(half) || half <= 0) continue;
            const x = viewport.left + point.x;
            const y = viewport.top + point.y;
            if (x + half > viewport.left && x - half < viewport.right && y + half > viewport.top && y - half < viewport.bottom) occupied.push({ left: x - half, right: x + half, top: y - half, bottom: y + half, placeId: id });
          }
        } catch {
        }
      }
      const densityLimit = Math.max(12, Math.floor(viewport.width * viewport.height / 6500));
      const maxLabels = Math.min(zoom < 16 ? 48 : 90, densityLimit);
      let shown = 0;
      for (const item of ranked) {
        const entry = item.entry;
        const label = entry.label;
        if (!label || !label.textContent || shown >= maxLabels || entry.element.style.opacity === "0") continue;
        if (zoom < PLACE_DETAIL_LABEL_MIN_ZOOM && !item.illustrated) continue;
        label.style.display = "block";
        let accepted = false;
        for (const side of ["below", "above", "right", "left"]) {
          const vertical = side === "below" || side === "above";
          label.style.left = vertical ? "50%" : side === "right" ? "calc(100% + 7px)" : "auto";
          label.style.right = side === "left" ? "calc(100% + 7px)" : "auto";
          label.style.top = side === "below" ? "calc(100% + 7px)" : side === "above" ? "auto" : "50%";
          label.style.bottom = side === "above" ? "calc(100% + 7px)" : "auto";
          label.style.transform = vertical ? "translateX(-50%)" : "translateY(-50%)";
          const rect = label.getBoundingClientRect();
          const inside = rect.width > 0 && rect.height > 0 && rect.left >= viewport.left + 4 && rect.right <= viewport.right - 4 && rect.top >= viewport.top + 4 && rect.bottom <= viewport.bottom - 4;
          const collides = occupied.some((other) => other.placeId !== item.id && rect.left < other.right + 5 && rect.right > other.left - 5 && rect.top < other.bottom + 4 && rect.bottom > other.top - 4);
          if (!inside || collides) continue;
          occupied.push(rect);
          label.style.visibility = "visible";
          shown++;
          accepted = true;
          break;
        }
        if (!accepted) label.style.display = "none";
      }
    }
    function syncMapLogoFeatureState(entry, visible) {
      if (!MAP || !MAP.getSource(SRC)) return;
      const id = entry.element.dataset.placeId;
      if (!id) return;
      if (visible) MAP.setFeatureState({ source: SRC, id }, { illustrated: true });
      else if (entry.desktopIllustrated) MAP.removeFeatureState({ source: SRC, id }, "illustrated");
      entry.desktopIllustrated = visible;
    }
    function removeMapLogoDetailMarker(entry) {
      syncMapLogoFeatureState(entry, false);
      entry.marker.remove();
    }
    function updateNativeDetailDotSizes() {
      var _a2, _b, _c, _d;
      if (!MAP || !placeDetailMarkers.size) return;
      const zoom = Number((_c = (_b = (_a2 = MAP.getZoom) == null ? void 0 : _a2.call(MAP)) != null ? _b : START.zoom) != null ? _c : 13);
      const diameter = nativeDetailDotDiameter(zoom);
      const width = Math.max(0.9, Math.min(1.4, diameter * 0.2));
      const selectedLogos = selectMapLogoEntries([...placeDetailMarkers.values()], lastPlaceMarkerFeatures, zoom);
      for (const entry of placeDetailMarkers.values()) {
        const logoSide = selectedLogos.get(entry) || 0;
        const showLogo = logoSide > 0;
        if (entry.element.classList && typeof entry.element.classList.toggle === "function") entry.element.classList.toggle("has-place-illustration", showLogo);
        const showStandard = !showLogo && standardMapIconVisible(entry, zoom);
        entry.element.classList.toggle("has-standard-map-icon", showStandard);
        const showBadge = !showLogo && !showStandard && !favoriteSymbolMode() && isBadgeMarkerMode() && ((_d = entry.badgeImage) == null ? void 0 : _d.complete) && entry.badgeImage.dataset.placeMapLogo !== "1" && entry.badgeImage.naturalWidth > 0;
        syncMapLogoFeatureState(entry, (showLogo || showStandard || showBadge) && !useNativeTouchDetailMarkers());
        const showFavorite = favoriteSymbolMode() && !!entry.favoriteSymbol;
        const size = showFavorite ? Math.max(26, Math.min(42, 26 + (zoom - 11) * 2)) : showLogo ? logoSide : showStandard ? mapStandardIconSize(zoom) : showBadge ? nativeDetailBadgeDiameter(zoom) : diameter;
        entry.element.classList.toggle("has-favorite-icon", showFavorite);
        if (entry.favoriteSymbol) entry.favoriteSymbol.style.fontSize = `${Math.min(28, size * 0.66).toFixed(1)}px`;
        entry.hasCategoryBadge = !!showBadge;
        entry.element.classList.toggle("has-category-badge", !!showBadge);
        entry.element.classList.toggle("is-label-only", !useNativeTouchDetailMarkers() && !showLogo && !showStandard && !showBadge && !showFavorite);
        entry.element.style.width = `${size.toFixed(2)}px`;
        entry.element.style.height = `${size.toFixed(2)}px`;
        entry.element.style.borderWidth = showStandard || showBadge || showFavorite ? "0px" : `${width.toFixed(2)}px`;
      }
      scheduleNativeDetailLabelLayout();
    }
    function syncPlaceDetailDomMarkers(features) {
      var _a2, _b, _c, _d, _e, _f, _g, _h, _i;
      if (!MAP || typeof (maplibregl == null ? void 0 : maplibregl.Marker) !== "function") return;
      const zoom = Number((_c = (_b = (_a2 = MAP.getZoom) == null ? void 0 : _a2.call(MAP)) != null ? _b : START.zoom) != null ? _c : 13);
      if (!placeDetailMarkerEventsBound) {
        const onViewportChanged = () => syncPlaceDetailDomMarkers(lastPlaceMarkerFeatures);
        MAP.on("zoom", updateNativeDetailDotSizes);
        MAP.on("movestart", hideNativeDetailLabels);
        MAP.on("resize", scheduleNativeDetailLabelLayout);
        MAP.on("moveend", onViewportChanged);
        MAP.on("moveend", scheduleNativeDetailLabelLayout);
        MAP.on("zoomend", onViewportChanged);
        placeDetailMarkerEventsBound = true;
      }
      const badgesReady = isBadgeMarkerMode() && placeBadgeImages.size > 0;
      const favoriteReady = favoriteSymbolMode();
      if (!badgesReady && !favoriteReady && zoom < PLACE_DETAIL_MIN_ZOOM || !badgesReady && !favoriteReady && !useNativeTouchDetailMarkers() && zoom < PLACE_MAP_LOGO_MIN_ZOOM) {
        for (const entry of placeDetailMarkers.values()) removeMapLogoDetailMarker(entry);
        placeDetailMarkers.clear();
        return;
      }
      const bounds = (_d = MAP.getBounds) == null ? void 0 : _d.call(MAP);
      const center = ((_e = MAP.getCenter) == null ? void 0 : _e.call(MAP)) || { lng: START.lon, lat: START.lat };
      const lon0 = Number((_g = (_f = center.lng) != null ? _f : center.lon) != null ? _g : START.lon);
      const lat0 = Number((_h = center.lat) != null ? _h : START.lat);
      let visible = features.filter((feature) => {
        var _a3, _b2;
        if (((_a3 = feature == null ? void 0 : feature.properties) == null ? void 0 : _a3.mapLod) !== PLACE_MAP_LOD_DETAIL) return false;
        if (!favoriteSymbolMode() && zoom < PLACE_DETAIL_MIN_ZOOM && !(badgesReady && placeBadgeImages.has(feature.properties.badgeKey || badgeCategoryId(feature.properties.category)))) return false;
        if (!favoriteSymbolMode() && !useNativeTouchDetailMarkers() && zoom < PLACE_DETAIL_LABEL_MIN_ZOOM && !mapLogoSrc(String(feature.properties.id || ""), zoom) && !mapStandardSrc(String(feature.properties.id || ""), zoom) && !(badgesReady && placeBadgeImages.has(feature.properties.badgeKey || badgeCategoryId(feature.properties.category)))) return false;
        const coords = (_b2 = feature.geometry) == null ? void 0 : _b2.coordinates;
        if (!Array.isArray(coords) || coords.length < 2) return false;
        return typeof (bounds == null ? void 0 : bounds.contains) !== "function" || bounds.contains(coords);
      }).sort((a, b) => {
        const [ax, ay] = a.geometry.coordinates;
        const [bx, by] = b.geometry.coordinates;
        return (ax - lon0) ** 2 + (ay - lat0) ** 2 - ((bx - lon0) ** 2 + (by - lat0) ** 2);
      }).slice(0, MAX_TOUCH_DETAIL_MARKERS);
      if (!visible.length) {
        visible = features.filter((feature) => {
          var _a3;
          return ((_a3 = feature == null ? void 0 : feature.properties) == null ? void 0 : _a3.mapLod) === PLACE_MAP_LOD_DETAIL && (favoriteSymbolMode() || zoom >= PLACE_DETAIL_MIN_ZOOM || badgesReady && placeBadgeImages.has(feature.properties.badgeKey || badgeCategoryId(feature.properties.category))) && (favoriteSymbolMode() || useNativeTouchDetailMarkers() || zoom >= PLACE_DETAIL_LABEL_MIN_ZOOM || !!mapLogoSrc(String(feature.properties.id || ""), zoom) || !!mapStandardSrc(String(feature.properties.id || ""), zoom) || badgesReady && placeBadgeImages.has(feature.properties.badgeKey || badgeCategoryId(feature.properties.category)));
        }).sort((a, b) => {
          const [ax, ay] = a.geometry.coordinates;
          const [bx, by] = b.geometry.coordinates;
          return (ax - lon0) ** 2 + (ay - lat0) ** 2 - ((bx - lon0) ** 2 + (by - lat0) ** 2);
        }).slice(0, MAX_TOUCH_DETAIL_MARKERS);
      }
      const keep = /* @__PURE__ */ new Set();
      for (const feature of visible) {
        const id = String(feature.properties.id || "").trim();
        if (!id) continue;
        keep.add(id);
        let entry = placeDetailMarkers.get(id);
        if (!entry) {
          const element = document.createElement("div");
          element.className = "hg-place-detail-marker";
          element.dataset.placeId = id;
          element.setAttribute("role", "button");
          element.setAttribute("aria-label", String(feature.properties.name || id));
          element.style.boxSizing = "border-box";
          element.style.borderRadius = "50%";
          element.style.borderStyle = "solid";
          element.style.borderWidth = "1px";
          element.style.pointerEvents = "auto";
          element.style.cursor = "pointer";
          element.style.touchAction = "manipulation";
          element.style.zIndex = "8";
          const label = document.createElement("span");
          label.className = "hg-place-detail-label";
          label.setAttribute("aria-hidden", "true");
          label.textContent = String(feature.properties.name || id);
          label.style.display = "none";
          element.appendChild(label);
          element.addEventListener("click", (event) => {
            if (typeof event.stopPropagation === "function") event.stopPropagation();
            if (!MAP.__hgPlaceHandlers) bindPlaceLayerHandlers();
            if (MAP.__hgPlaceHandlers) MAP.__hgPlaceHandlers.handlePlaceClick({ originalEvent: event, nativeId: id });
          });
          const marker = new maplibregl.Marker({ element, anchor: "center" }).setLngLat(feature.geometry.coordinates).addTo(MAP);
          entry = {
            marker,
            element,
            label,
            badgeImage: null,
            badgeSrc: "",
            hasCategoryBadge: false,
            name: String(feature.properties.name || id),
            lon: feature.geometry.coordinates[0],
            lat: feature.geometry.coordinates[1]
          };
          placeDetailMarkers.set(id, entry);
        } else if (entry.lon !== feature.geometry.coordinates[0] || entry.lat !== feature.geometry.coordinates[1]) {
          entry.marker.setLngLat(feature.geometry.coordinates);
          entry.lon = feature.geometry.coordinates[0];
          entry.lat = feature.geometry.coordinates[1];
        }
        const name = String(feature.properties.name || id);
        if (name !== entry.name) {
          entry.name = name;
          entry.label.textContent = name;
          entry.element.setAttribute("aria-label", name);
        }
        const favoriteEmoji = favoriteSymbolMode() ? favoriteSymbolFor(id) : "";
        if (entry.favoriteEmoji !== favoriteEmoji) {
          (_i = entry.favoriteSymbol) == null ? void 0 : _i.remove();
          entry.favoriteEmoji = favoriteEmoji;
          entry.favoriteSymbol = null;
          if (favoriteEmoji) {
            const symbol = document.createElement("span");
            symbol.className = "hg-place-favorite-symbol";
            symbol.textContent = favoriteEmoji;
            symbol.setAttribute("aria-hidden", "true");
            entry.element.insertBefore(symbol, entry.label);
            entry.favoriteSymbol = symbol;
          }
        }
        const logoSrc = mapLogoSrc(id, zoom);
        const badgeSrc = !favoriteSymbolMode() && isBadgeMarkerMode() ? placeBadgeImages.get(feature.properties.badgeKey || badgeCategoryId(feature.properties.category)) || "" : "";
        syncMapMarkerImage(entry, "badge", badgeSrc, "hg-place-detail-badge", updateNativeDetailDotSizes);
        syncMapMarkerImage(entry, "logo", logoSrc, "hg-place-detail-badge", updateNativeDetailDotSizes);
        syncMapMarkerImage(entry, "standard", mapStandardSrc(id, zoom), "hg-place-detail-badge", updateNativeDetailDotSizes);
        entry.element.style.backgroundColor = feature.properties.fill;
        const borderColor = String(feature.properties.border || "").trim();
        const fillColor = String(feature.properties.fill || "").trim();
        entry.element.style.borderColor = !borderColor || borderColor.toLowerCase() === fillColor.toLowerCase() ? "#17212a" : borderColor;
        entry.element.style.opacity = feature.properties.coordinateTrust === "invalid" ? "0" : "1";
        entry.element.style.boxShadow = "0 0 0 .45px rgba(0,0,0,.40), 0 1px 2px rgba(0,0,0,.28)";
      }
      for (const [id, entry] of placeDetailMarkers) {
        if (keep.has(id)) continue;
        removeMapLogoDetailMarker(entry);
        placeDetailMarkers.delete(id);
      }
      updateNativeDetailDotSizes();
    }
    function getPlaceGlowPaint(isArea = false) {
      const radius = isArea ? ["interpolate", ["linear"], ["zoom"], 7, 3.5, 9.5, 6, 12, 8.2, 16, 11.5, 18, 15] : ["interpolate", ["linear"], ["zoom"], 10, 1.8, 12, 2.5, 14, 3.7, 16, 5.2, 18, 7.4];
      const noBadgeGlow = ["case", ["boolean", ["feature-state", "illustrated"], false], 0, 1];
      const glowOpacity = (base) => {
        const visibleOpacity = ["*", base, noBadgeGlow];
        return isArea ? visibleOpacity : getPlaceDetailVisibility(visibleOpacity);
      };
      if (!isStandardMapStyle()) {
        return {
          "circle-radius": radius,
          "circle-color": "rgba(0,0,0,0.12)",
          "circle-opacity": glowOpacity(0.45),
          "circle-blur": 0.8
        };
      }
      return {
        "circle-radius": isArea ? radius : ["interpolate", ["linear"], ["zoom"], 10, 3, 12, 3.8, 14, 5, 16, 6.8, 18, 9.2],
        "circle-color": ["get", "fill"],
        "circle-opacity": glowOpacity([
          "case",
          ["in", ["get", "coordinateTrust"], ["literal", ["review", "unknown"]]],
          0.12,
          0.24
        ]),
        "circle-blur": 0.65
      };
    }
    function getPlaceLabelPaint(isArea = false) {
      const opacity = isArea ? [
        "interpolate",
        ["linear"],
        ["zoom"],
        PLACE_AREA_LABEL_MIN_ZOOM,
        0,
        PLACE_AREA_LABEL_MIN_ZOOM + 0.6,
        0.86,
        PLACE_AREA_LABEL_MIN_ZOOM + 1.2,
        1
      ] : [
        "interpolate",
        ["linear"],
        ["zoom"],
        PLACE_DETAIL_LABEL_MIN_ZOOM,
        0,
        PLACE_DETAIL_LABEL_MIN_ZOOM + 0.8,
        0.72,
        PLACE_DETAIL_LABEL_MIN_ZOOM + 1.6,
        1
      ];
      if (!isStandardMapStyle()) {
        return {
          "text-color": "rgba(20,20,20,0.92)",
          "text-halo-color": "rgba(255,255,255,0.95)",
          "text-halo-width": isArea ? 1.8 : 1.4,
          "text-halo-blur": 0.25,
          "text-opacity": opacity
        };
      }
      return {
        "text-color": "rgba(50,61,67,0.96)",
        "text-halo-color": "rgba(255,252,244,0.96)",
        "text-halo-width": isArea ? 2 : 1.7,
        "text-halo-blur": 0.22,
        "text-opacity": opacity
      };
    }
    function getPlaceDotPaint(isArea = false) {
      return {
        "circle-radius": isArea ? [
          "interpolate",
          ["linear"],
          ["zoom"],
          7,
          ["+", 3.2, ["*", 0.25, ["get", "visited"]]],
          9.5,
          ["+", 5.2, ["*", 0.35, ["get", "visited"]]],
          12,
          ["+", 6.4, ["*", 0.45, ["get", "visited"]]],
          16,
          ["+", 7.2, ["*", 0.7, ["get", "visited"]]],
          18,
          ["+", 8.8, ["*", 0.9, ["get", "visited"]]]
        ] : [
          "interpolate",
          ["linear"],
          ["zoom"],
          9.8,
          ["+", 3.1, ["*", 0.3, ["get", "visited"]]],
          12,
          ["+", 3.5, ["*", 0.4, ["get", "visited"]]],
          14,
          ["+", 4.2, ["*", 0.5, ["get", "visited"]]],
          16,
          ["+", 5, ["*", 0.7, ["get", "visited"]]],
          18,
          ["+", 6, ["*", 0.8, ["get", "visited"]]]
        ],
        "circle-color": ["get", "fill"],
        "circle-stroke-color": ["get", "border"],
        "circle-stroke-width": isArea ? getPlaceMarkerStrokeWidth(true) + 0.5 : getPlaceMarkerStrokeWidth(false),
        // The layer minzoom already owns when detail markers appear. Do not fade
        // the actual dot away: once a place label can render, its dot must exist.
        "circle-stroke-opacity": ["case", ["boolean", ["feature-state", "illustrated"], false], 0, 1],
        "circle-opacity": [
          "case",
          ["boolean", ["feature-state", "illustrated"], false],
          0,
          ["in", ["get", "coordinateTrust"], ["literal", ["review", "unknown"]]],
          0.58,
          1
        ]
      };
    }
    function getPlaceLabelLayout(isArea = false) {
      return {
        "text-field": ["get", "name"],
        visibility: "none",
        "text-transform": "none",
        "text-font": isArea ? ["Open Sans Semibold", "Arial Unicode MS Regular"] : ["Open Sans Regular", "Arial Unicode MS Regular"],
        "text-size": isArea ? ["interpolate", ["linear"], ["zoom"], 9, 12.5, 12, 14.5, 16, 16.5, 18, 17.5] : ["interpolate", ["linear"], ["zoom"], 11, 12, 14, 13, 18, 16],
        "text-offset": [0, isArea ? 1 : 1.2],
        "text-anchor": "top",
        "text-allow-overlap": false,
        "text-ignore-placement": false
      };
    }
    function getPlaceHitPaint(isArea = false) {
      return {
        "circle-radius": isArea ? ["interpolate", ["linear"], ["zoom"], 7, 11, 10, 13, 12, 16, 16, 20, 18, 24] : ["interpolate", ["linear"], ["zoom"], 10, 9, 12, 11, 14, 14, 16, 18, 18, 23],
        "circle-color": "rgba(0,0,0,0.01)",
        "circle-opacity": 0.01
      };
    }
    function isAreaPlace(place) {
      return String((place == null ? void 0 : place.placeScope) || "").trim().toLowerCase() === PLACE_SCOPE_AREA;
    }
    function getMapLod(place) {
      const explicit = String((place == null ? void 0 : place.mapLod) || "").trim().toLowerCase();
      if ([PLACE_MAP_LOD_OVERVIEW, PLACE_MAP_LOD_AREA, PLACE_MAP_LOD_DETAIL].includes(explicit)) return explicit;
      return isAreaPlace(place) ? PLACE_MAP_LOD_AREA : PLACE_MAP_LOD_DETAIL;
    }
    function drawPlaceMarkers() {
      var _a2, _b, _c;
      if (!MAP) return;
      if (!Array.isArray(PLACES) || PLACES.length === 0) return;
      const places = typeof ((_a2 = window.HG_I18N) == null ? void 0 : _a2.localizePlaces) === "function" ? window.HG_I18N.localizePlaces(PLACES) : PLACES;
      ensurePlaceBadgeImages();
      ensureMapIconTierPolicy();
      const features = [];
      for (const p of places) {
        if (favoriteViewOnly && !((_c = (_b = window.HGFavoritePlaces) == null ? void 0 : _b.has) == null ? void 0 : _c.call(_b, p.id))) continue;
        const display = getDisplayCoordinate(p);
        const coordinateTrust = display.trust;
        p.coordinateTrust = getCoordinateTrust(p);
        if (coordinateTrust === "invalid") {
          console.warn("[HGMap] Skipping invalid place coordinate", { id: p == null ? void 0 : p.id, name: p == null ? void 0 : p.name });
          continue;
        }
        const { lat, lon } = display;
        const isVisited = !!visited[p.id];
        const base = catColor(p.category);
        const fill = isVisited ? lighten(base, 0.25) : base;
        const border = getPlaceMarkerBorder(p.category, base);
        features.push({
          type: "Feature",
          properties: {
            id: p.id,
            name: p.name || "",
            badgeAvailable: placeBadgeImages.has(badgeKeyForPlace(p)) ? 1 : 0,
            category: p.category || "",
            badgeKey: badgeKeyForPlace(p),
            visited: isVisited ? 1 : 0,
            isAreaPlace: isAreaPlace(p) ? 1 : 0,
            mapLod: getMapLod(p),
            coordinateTrust,
            coordinateTrustNote: display.displayOnly ? "Digitalt kartpunkt \u2013 GPS-innsjekk uendret" : coordinateTrust === "review" || coordinateTrust === "unknown" ? "Koordinat trenger kontroll" : "",
            ...display.displayOnly ? { mapDisplayOnly: true } : {},
            fill,
            border
          },
          geometry: { type: "Point", coordinates: [lon, lat] }
        });
      }
      const fc = { type: "FeatureCollection", features };
      applyStandardMapPalette();
      lastPlaceMarkerFeatures = features;
      syncPlaceAreaDomMarkers(features);
      syncPlaceDetailDomMarkers(features);
      if (!MAP.__hgPlaceHandlers) bindPlaceLayerHandlers();
      if (!styleReady) return;
      const src = MAP.getSource(SRC);
      if (src && REQUIRED_PLACE_LAYERS.every((id) => MAP.getLayer(id))) {
        const serialized = JSON.stringify(fc);
        if (src !== appliedPlaceSource || serialized !== appliedPlaceSourceData) {
          src.setData(fc);
          appliedPlaceSource = src;
          appliedPlaceSourceData = serialized;
        }
        const overviewVisibility = favoriteSymbolMode() ? "none" : "visible";
        if (typeof MAP.setLayoutProperty === "function" && (typeof MAP.getLayoutProperty !== "function" || (MAP.getLayoutProperty(L_OVERVIEW_DOTS, "visibility") || "visible") !== overviewVisibility)) MAP.setLayoutProperty(L_OVERVIEW_DOTS, "visibility", overviewVisibility);
        updateNativeDetailDotSizes();
        for (const layer of [L_DOTS, L_GLOW, L_LAB, L_AREA_LAB]) {
          const visibility = layer === L_LAB || layer === L_AREA_LAB || favoriteSymbolMode() || useNativeTouchDetailMarkers() ? "none" : "visible";
          if (MAP.getLayer(layer) && typeof MAP.setLayoutProperty === "function" && (typeof MAP.getLayoutProperty !== "function" || (MAP.getLayoutProperty(layer, "visibility") || "visible") !== visibility)) MAP.setLayoutProperty(layer, "visibility", visibility);
        }
        moveMarkersOnTop();
        return;
      }
      removeIfExists();
      MAP.addSource(SRC, { type: "geojson", data: fc, promoteId: "id" });
      appliedPlaceSource = MAP.getSource(SRC);
      appliedPlaceSourceData = JSON.stringify(fc);
      updateNativeDetailDotSizes();
      MAP.addLayer({
        id: L_OVERVIEW_DOTS,
        layout: { visibility: favoriteSymbolMode() ? "none" : "visible" },
        maxzoom: PLACE_DETAIL_MIN_ZOOM,
        filter: PLACE_DETAIL_LOD_FILTER,
        type: "circle",
        source: SRC,
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 0, 2.2, 5, 2.5, 9.8, 3.1],
          "circle-color": ["get", "fill"],
          "circle-stroke-color": "#17212a",
          "circle-stroke-width": 0.75,
          "circle-opacity": 0.95
        }
      });
      MAP.addLayer({
        id: L_GLOW,
        layout: { visibility: favoriteSymbolMode() || useNativeTouchDetailMarkers() ? "none" : "visible" },
        minzoom: PLACE_DETAIL_MIN_ZOOM,
        filter: PLACE_DETAIL_LOD_FILTER,
        type: "circle",
        source: SRC,
        paint: getPlaceGlowPaint(false)
      });
      MAP.addLayer({
        id: L_DOTS,
        layout: { visibility: favoriteSymbolMode() || useNativeTouchDetailMarkers() ? "none" : "visible" },
        minzoom: PLACE_DETAIL_MIN_ZOOM,
        filter: PLACE_DETAIL_LOD_FILTER,
        type: "circle",
        source: SRC,
        paint: getPlaceDotPaint(false)
      });
      MAP.addLayer({
        id: L_LAB,
        // Area and detail names share the measured DOM collision layout.
        minzoom: PLACE_DETAIL_LABEL_MIN_ZOOM,
        filter: PLACE_DETAIL_LOD_FILTER,
        type: "symbol",
        source: SRC,
        layout: {
          ...getPlaceLabelLayout(false),
          visibility: "none"
        },
        paint: getPlaceLabelPaint(false)
      });
      MAP.addLayer({
        id: L_AREA_LAB,
        minzoom: PLACE_AREA_LABEL_MIN_ZOOM,
        filter: PLACE_AREA_LOD_FILTER,
        type: "symbol",
        source: SRC,
        layout: getPlaceLabelLayout(true),
        paint: getPlaceLabelPaint(true)
      });
      MAP.addLayer({
        id: L_HIT,
        minzoom: PLACE_DETAIL_HIT_MIN_ZOOM,
        filter: PLACE_DETAIL_LOD_FILTER,
        type: "circle",
        source: SRC,
        paint: getPlaceHitPaint(false)
      });
      MAP.addLayer({
        id: L_AREA_HIT,
        filter: PLACE_AREA_LOD_FILTER,
        type: "circle",
        source: SRC,
        paint: getPlaceHitPaint(true)
      });
      bindPlaceLayerHandlers();
      moveMarkersOnTop();
      console.debug("[HGMap] place layers restored");
    }
    function hasLayer(id) {
      return !!(MAP && MAP.getLayer(id));
    }
    function getPointFromOriginalEvent(originalEvent) {
      var _a2, _b, _c, _d;
      if (!MAP || !originalEvent) return null;
      const canvas = (_a2 = MAP.getCanvas) == null ? void 0 : _a2.call(MAP);
      const rect = (_b = canvas == null ? void 0 : canvas.getBoundingClientRect) == null ? void 0 : _b.call(canvas);
      if (!rect) return null;
      const touch = ((_c = originalEvent.changedTouches) == null ? void 0 : _c[0]) || ((_d = originalEvent.touches) == null ? void 0 : _d[0]) || null;
      const clientX = touch ? touch.clientX : originalEvent.clientX;
      const clientY = touch ? touch.clientY : originalEvent.clientY;
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
      return { x: clientX - rect.left, y: clientY - rect.top };
    }
    function getPlaceFeatureFromEvent(e) {
      if (!MAP || !e) return null;
      const original = e.originalEvent;
      const nativeId = String(e.nativeId || "");
      if (nativeId && original && original.detail === 0 && placeDetailMarkers.has(nativeId)) return { properties: { id: nativeId } };
      const point = e.point || getPointFromOriginalEvent(original);
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
      const pointerType = original && original.pointerType;
      const isTouch = e.touchInput === true || pointerType === "touch" || pointerType === "pen" || !!(original && (original.changedTouches && original.changedTouches.length || original.touches && original.touches.length || original.sourceCapabilities && original.sourceCapabilities.firesTouchEvents));
      const radius = isTouch ? PLACE_TAP_TOLERANCE_PX : 0;
      const seen = /* @__PURE__ */ new Set();
      let best = null;
      let bestDistance = Infinity;
      function consider(feature, id, x, y, exact) {
        if (!Number.isFinite(x) || !Number.isFinite(y)) return;
        const distance = Math.hypot(x - point.x, y - point.y);
        if (!exact && distance > radius) return;
        if (distance < bestDistance || distance === bestDistance && (!best || id < String(best.properties.id))) {
          best = feature;
          bestDistance = distance;
        }
      }
      const canvas = typeof MAP.getCanvas === "function" ? MAP.getCanvas() : null;
      const viewport = canvas && typeof canvas.getBoundingClientRect === "function" ? canvas.getBoundingClientRect() : null;
      if (viewport) {
        for (const [id, entry] of [...placeAreaMarkers, ...placeDetailMarkers]) {
          const element = entry.element;
          if (!element || element.isConnected === false || element.style.opacity === "0" || typeof element.getBoundingClientRect !== "function") continue;
          if (element.classList && typeof element.classList.contains === "function" && element.classList.contains("is-label-only")) continue;
          const rect = element.getBoundingClientRect();
          if (!(rect.width > 0 && rect.height > 0)) continue;
          const left = rect.left - viewport.left;
          const top = rect.top - viewport.top;
          const right = rect.right - viewport.left;
          const bottom = rect.bottom - viewport.top;
          if (right < 0 || bottom < 0 || left > viewport.width || top > viewport.height) continue;
          seen.add(String(id));
          const exact = point.x >= left && point.x <= right && point.y >= top && point.y <= bottom;
          consider({ properties: { id: String(id) } }, String(id), (left + right) / 2, (top + bottom) / 2, exact);
        }
      }
      const layers = PLACE_HIT_LAYERS.filter(hasLayer);
      if (!layers.length || typeof MAP.queryRenderedFeatures !== "function" || typeof MAP.project !== "function") return best;
      const queryArea = isTouch ? [[point.x - radius, point.y - radius], [point.x + radius, point.y + radius]] : point;
      let features = [];
      try {
        const queried = MAP.queryRenderedFeatures(queryArea, { layers });
        if (Array.isArray(queried)) features = queried;
      } catch {
        return best;
      }
      const eventFeatures = Array.isArray(e.features) ? e.features : [];
      const zoom = Number(typeof MAP.getZoom === "function" ? MAP.getZoom() : START.zoom);
      const native = useNativeTouchDetailMarkers();
      const ordered = [...features, ...eventFeatures].sort((a, b) => PLACE_HIT_PRIORITY.indexOf(a && a.layer && a.layer.id) - PLACE_HIT_PRIORITY.indexOf(b && b.layer && b.layer.id));
      for (const feature of ordered) {
        if (!feature || !feature.properties || !feature.geometry || feature.geometry.type !== "Point") continue;
        const id = String(feature.properties.id || "");
        if (!id || seen.has(id) || feature.properties.coordinateTrust === "invalid") continue;
        const layer = feature.layer && feature.layer.id;
        if (!layers.includes(layer)) continue;
        if (feature.properties.mapLod !== PLACE_MAP_LOD_DETAIL) continue;
        if (layer === L_OVERVIEW_DOTS) {
          if (zoom >= PLACE_DETAIL_MIN_ZOOM || favoriteSymbolMode()) continue;
        } else if (native || zoom < PLACE_DETAIL_MIN_ZOOM || favoriteSymbolMode()) {
          continue;
        }
        const center = MAP.project(feature.geometry.coordinates);
        if (!center) continue;
        consider(feature, id, center.x, center.y, !isTouch);
      }
      return best;
    }
    function bindPlaceLayerHandlers() {
      if (!MAP || typeof MAP.getCanvas !== "function") return;
      const canvas = MAP.getCanvas();
      if (!canvas || typeof canvas.addEventListener !== "function") return;
      const container = typeof MAP.getCanvasContainer === "function" ? MAP.getCanvasContainer() : null;
      const pointerTarget = container && typeof container.addEventListener === "function" ? container : canvas;
      const releaseTarget = typeof window.addEventListener === "function" && typeof window.removeEventListener === "function" ? window : pointerTarget;
      const hoverLayers = [L_AREA_HIT, L_HIT].filter(hasLayer);
      const previous = MAP.__hgPlaceHandlers;
      if (previous && previous.pointerTarget === pointerTarget && previous.hoverLayers.join("|") === hoverLayers.join("|")) return;
      if (previous) {
        for (const layerId of previous.hoverLayers) {
          MAP.off("mouseenter", layerId, previous.setPointer);
          MAP.off("mouseleave", layerId, previous.clearPointer);
        }
        MAP.off("click", previous.handlePlaceClick);
        MAP.off("dragstart", previous.markMapGesture);
        MAP.off("zoomstart", previous.markMapGesture);
        MAP.off("rotatestart", previous.markMapGesture);
        MAP.off("dragend", previous.finishMapGesture);
        MAP.off("zoomend", previous.finishMapGesture);
        MAP.off("rotateend", previous.finishMapGesture);
        if (previous.pointerTarget && typeof previous.pointerTarget.removeEventListener === "function") {
          previous.pointerTarget.removeEventListener("pointerdown", previous.handlePointerDown, true);
          previous.pointerTarget.removeEventListener("pointermove", previous.handlePointerMove, true);
        }
        if (previous.releaseTarget && typeof previous.releaseTarget.removeEventListener === "function") {
          previous.releaseTarget.removeEventListener("pointerup", previous.handlePointerUp, true);
          previous.releaseTarget.removeEventListener("pointercancel", previous.handlePointerCancel, true);
        }
      }
      const activePointers = /* @__PURE__ */ new Set();
      let pointerStart = null;
      let pointerMoved = false;
      let pointerType = "";
      let mapGestureActive = false;
      let suppressPlaceClickUntil = 0;
      let lastOpenedPlace = { id: "", at: 0 };
      const prefetchFeature = (event) => {
        const feature = getPlaceFeatureFromEvent(event);
        const id = feature && feature.properties && feature.properties.id;
        if (!id) return;
        const place = PLACES.find((candidate) => String(candidate && candidate.id || "") === String(id));
        const owner = window.HGPlaceOpen;
        if (owner && typeof owner.preload === "function") void owner.preload(place || id);
      };
      const setPointer = (event) => {
        canvas.style.cursor = "pointer";
        prefetchFeature(event);
      };
      const clearPointer = () => {
        canvas.style.cursor = "";
      };
      const suppressGestureClick = () => {
        pointerMoved = true;
        suppressPlaceClickUntil = Date.now() + PLACE_GESTURE_COOLDOWN_MS;
      };
      const markMapGesture = () => {
        mapGestureActive = true;
        suppressGestureClick();
      };
      const finishMapGesture = () => {
        mapGestureActive = false;
        suppressGestureClick();
      };
      const handlePointerDown = (event) => {
        const id = event.pointerId;
        if (!activePointers.size) {
          pointerStart = { id, x: event.clientX, y: event.clientY };
          pointerMoved = false;
          pointerType = String(event.pointerType || "");
        }
        activePointers.add(id);
        if (activePointers.size > 1 || event.isPrimary === false) {
          suppressGestureClick();
          return;
        }
        prefetchFeature({ originalEvent: event });
      };
      const handlePointerMove = (event) => {
        if (!pointerStart || pointerMoved || event.pointerId !== pointerStart.id) return;
        const dx = event.clientX - pointerStart.x;
        const dy = event.clientY - pointerStart.y;
        if (Math.hypot(dx, dy) > PLACE_POINTER_MOVE_TOLERANCE_PX) suppressGestureClick();
      };
      const handlePointerUp = (event) => {
        if (!activePointers.delete(event.pointerId)) return;
        if (pointerMoved || activePointers.size) suppressGestureClick();
        if (!activePointers.size) pointerStart = null;
      };
      const handlePointerCancel = (event) => {
        if (!activePointers.delete(event.pointerId)) return;
        pointerStart = null;
        suppressGestureClick();
      };
      const handlePlaceClick = (e) => {
        const now = Date.now();
        if (mapGestureActive || pointerMoved || activePointers.size || now < suppressPlaceClickUntil) return;
        const original = e && e.originalEvent;
        const touchInput = pointerType === "touch" || pointerType === "pen" || !pointerType && useNativeTouchDetailMarkers();
        const feature = getPlaceFeatureFromEvent({ ...e, touchInput });
        const id = feature && feature.properties && feature.properties.id;
        if (!id || lastOpenedPlace.id === id && now - lastOpenedPlace.at < PLACE_GESTURE_COOLDOWN_MS) return;
        lastOpenedPlace = { id, at: now };
        if (e && typeof e.preventDefault === "function") e.preventDefault();
        if (original && typeof original.preventDefault === "function") original.preventDefault();
        if (original && typeof original.stopPropagation === "function") original.stopPropagation();
        onPlaceClick(id);
      };
      MAP.__hgPlaceHandlers = {
        pointerTarget,
        releaseTarget,
        hoverLayers,
        setPointer,
        clearPointer,
        markMapGesture,
        finishMapGesture,
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
        handlePointerCancel,
        handlePlaceClick
      };
      pointerTarget.addEventListener("pointerdown", handlePointerDown, { passive: true, capture: true });
      pointerTarget.addEventListener("pointermove", handlePointerMove, { passive: true, capture: true });
      releaseTarget.addEventListener("pointerup", handlePointerUp, { passive: true, capture: true });
      releaseTarget.addEventListener("pointercancel", handlePointerCancel, { passive: true, capture: true });
      for (const layerId of hoverLayers) {
        MAP.on("mouseenter", layerId, setPointer);
        MAP.on("mouseleave", layerId, clearPointer);
      }
      MAP.on("dragstart", markMapGesture);
      MAP.on("zoomstart", markMapGesture);
      MAP.on("rotatestart", markMapGesture);
      MAP.on("dragend", finishMapGesture);
      MAP.on("zoomend", finishMapGesture);
      MAP.on("rotateend", finishMapGesture);
      MAP.on("click", handlePlaceClick);
    }
    function moveMarkersOnTop() {
      if (!MAP) return;
      const desired = [L_OVERVIEW_DOTS, L_AREA_GLOW, L_GLOW, L_AREA_DOTS, L_DOTS, L_LAB, L_AREA_LAB, L_HIT, L_AREA_HIT].filter((id) => MAP.getLayer(id));
      const style = typeof MAP.getStyle === "function" ? MAP.getStyle() : null;
      const layers = style && Array.isArray(style.layers) ? style.layers : [];
      if (desired.length && layers.length >= desired.length && desired.every((id, i) => layers[layers.length - desired.length + i].id === id)) return;
      for (const id of desired) MAP.moveLayer(id);
    }
    function ensureMarkers() {
      if (!MAP || !styleReady || !mapReady || isApplyingStyle) return;
      if (!MAP.getSource(SRC) || !REQUIRED_PLACE_LAYERS.every((id) => MAP.getLayer(id))) {
        drawPlaceMarkers();
      }
    }
    function maybeDrawMarkers() {
      ensureMarkers();
    }
    function refreshMarkers() {
      drawPlaceMarkers();
    }
    (_a = window.addEventListener) == null ? void 0 : _a.call(window, "hg:favorites-changed", () => {
      if (MAP && favoriteViewOnly) drawPlaceMarkers();
    });
    window.HGCoordinateTrust = { getCoordinateTrust };
    window.HGMap = {
      initMap,
      getMap,
      resize,
      setDataReady,
      setPlaces,
      setVisited,
      setCatColor,
      setOnPlaceClick,
      setUser,
      getCoordinateTrust,
      getDisplayCoordinate,
      isAreaPlace,
      getMapLod,
      badgeKeyForPlace,
      setMarkerMode,
      getMarkerMode: () => markerMode,
      setFavoriteViewOnly,
      getFavoriteViewOnly: () => favoriteViewOnly,
      setFavoriteMarkerStyle,
      getFavoriteMarkerStyle: () => favoriteMarkerStyle,
      setFavoritePlaceIcon,
      getFavoritePlaceIcon: (id) => favoritePlaceIcons[String(id || "")] || "default",
      favoriteIconOptions: () => Object.keys(FAVORITE_SYMBOLS),
      maybeDrawMarkers,
      ensureMarkers,
      refreshMarkers
    };
  })();
})();
