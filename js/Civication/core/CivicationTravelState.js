// ============================================================
// CivicationTravelState – Civication-owned travel state v1
// ------------------------------------------------------------
// Owns hg_civi_travel_v1. Preview and request-only events do not
// change the clock. An explicitly confirmed map trip uses the existing
// Civication calendar; it never advances a phase/day or History Go progress.
// ============================================================

(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const SOURCE = "CivicationTravelState";
  // The simulated home district in phaseLocations.json is Sagene. This is a
  // public neighbourhood anchor, not the player's GPS or private address.
  const MAP_HOME = Object.freeze({ lat: 59.9379, lon: 10.7516, placeName: "Sagene" });
  const WALK_METERS_PER_MINUTE = 75; // 4.5 km/h in the simulation
  const WALK_DETOUR_FACTOR = 1.25; // street detours; not a calculated footpath

  const DEFAULT_STATE = Object.freeze({
    version: 1,
    currentLocation: null,
    currentDestination: null,
    activeTrip: null,
    pendingTravelRequest: null,
    travelLog: [],
    lastTravelAt: null,
    updatedAt: null
  });

  function nowIso() {
    return new Date().toISOString();
  }

  function adapter() {
    return root.CivicationStorageAdapter || null;
  }

  function cloneDefault() {
    return {
      ...DEFAULT_STATE,
      travelLog: []
    };
  }

  function normalizeState(value) {
    const raw = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return {
      ...cloneDefault(),
      ...raw,
      version: 1,
      travelLog: Array.isArray(raw.travelLog) ? raw.travelLog.slice() : []
    };
  }

  function readStoredState() {
    const store = adapter();
    if (store && typeof store.readTravelState === "function") {
      return store.readTravelState();
    }
    try {
      const raw = root.localStorage && root.localStorage.getItem("hg_civi_travel_v1");
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function writeStoredState(state) {
    const store = adapter();
    if (store && typeof store.writeTravelState === "function") {
      return store.writeTravelState(state);
    }
    try {
      if (!root.localStorage) return false;
      root.localStorage.setItem("hg_civi_travel_v1", JSON.stringify(state));
      return true;
    } catch (_) {
      return false;
    }
  }

  function getState() {
    return normalizeState(readStoredState());
  }

  function setState(value) {
    const next = normalizeState(value);
    writeStoredState(next);
    return next;
  }

  function dispatch(name, detail) {
    try {
      if (typeof root.dispatchEvent !== "function") return;
      if (typeof root.CustomEvent === "function") {
        root.dispatchEvent(new root.CustomEvent(name, { detail }));
      } else if (typeof CustomEvent === "function") {
        root.dispatchEvent(new CustomEvent(name, { detail }));
      }
    } catch (_) {}
  }

  function updateState(patch, reason) {
    const updatedAt = nowIso();
    const safePatch = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {};
    const next = normalizeState({
      ...getState(),
      ...safePatch,
      updatedAt
    });

    writeStoredState(next);
    dispatch("civi:travelStateUpdated", {
      state: next,
      patch: safePatch,
      reason: reason || "updateState",
      source: SOURCE,
      updatedAt
    });
    return next;
  }

  function readCalendarSnapshot() {
    let clock = null;

    try {
      if (root.CivicationCalendar && typeof root.CivicationCalendar.getClock === "function") {
        clock = root.CivicationCalendar.getClock() || null;
      }
    } catch (_) {
      clock = null;
    }

    if (!clock) {
      try {
        const store = adapter();
        if (store && typeof store.readCalendar === "function") {
          clock = store.readCalendar() || null;
        }
      } catch (_) {
        clock = null;
      }
    }

    const rawPhase = clock && clock.phase != null ? clock.phase : null;
    let phase = rawPhase == null ? null : String(rawPhase);
    if (phase == null) {
      try {
        if (root.CivicationCalendar && typeof root.CivicationCalendar.getPhase === "function") {
          const calendarPhase = root.CivicationCalendar.getPhase();
          phase = calendarPhase == null ? null : String(calendarPhase);
        }
      } catch (_) {}
    }

    return {
      phase,
      dayIndex: clock && Number.isFinite(Number(clock.dayIndex)) ? Number(clock.dayIndex) : null,
      calendarMinute: clock && Number.isFinite(Number(clock.currentMinutes)) ? Number(clock.currentMinutes) : null
    };
  }

  function detailFromEvent(eventOrDetail) {
    if (eventOrDetail && typeof eventOrDetail === "object" && "detail" in eventOrDetail) {
      return eventOrDetail.detail || {};
    }
    return eventOrDetail || {};
  }

  function placeName(place, placeId) {
    return String(
      place && (place.name || place.title || place.label || place.id) ||
      placeId ||
      "Ukjent sted"
    );
  }

  function placeCategory(place) {
    if (!place || typeof place !== "object") return null;
    const raw = place.raw && typeof place.raw === "object" ? place.raw : {};
    const value = place.category || raw.category || raw.emne || raw.topic || null;
    return value == null ? null : String(value);
  }

  function normalizeTravelRequest(eventOrDetail) {
    const detail = detailFromEvent(eventOrDetail);
    const place = detail && detail.place && typeof detail.place === "object" ? detail.place : null;
    const placeId = detail && detail.placeId != null
      ? String(detail.placeId)
      : place && place.id != null
        ? String(place.id)
        : null;
    const calendar = readCalendarSnapshot();
    const requestedAt = nowIso();
    const source = detail && detail.source ? String(detail.source) : null;
    const origin = place
      ? source === "CivicationHistoryGoPlaceLayer" ? "history_go_place" : "unknown"
      : "unknown";
    const base = {
      source,
      placeId,
      placeName: placeName(place, placeId),
      category: placeCategory(place),
      origin,
      phase: calendar.phase,
      dayIndex: calendar.dayIndex,
      calendarMinute: calendar.calendarMinute,
      requestedAt
    };

    return {
      request: {
        ...base,
        status: "pending"
      },
      destination: {
        ...base,
        status: "requested"
      }
    };
  }

  function setPendingTravelRequest(request) {
    return updateState({ pendingTravelRequest: request || null }, "setPendingTravelRequest");
  }

  function setCurrentDestination(destination) {
    return updateState({ currentDestination: destination || null }, "setCurrentDestination");
  }

  function clearPendingTravelRequest() {
    const updatedAt = nowIso();
    const store = adapter();
    let next;
    if (store && typeof store.clearPendingTravelRequest === "function") {
      next = normalizeState(store.clearPendingTravelRequest());
      next.updatedAt = updatedAt;
    } else {
      next = normalizeState({ ...getState(), pendingTravelRequest: null });
      next.updatedAt = updatedAt;
    }
    writeStoredState(next);
    dispatch("civi:travelStateUpdated", {
      state: next,
      patch: { pendingTravelRequest: null },
      reason: "clearPendingTravelRequest",
      source: SOURCE,
      updatedAt
    });
    return next;
  }

  function getCurrentDestination() {
    return getState().currentDestination || null;
  }

  function getCurrentLocation() {
    return getState().currentLocation || null;
  }

  function appendTravelLog(entry) {
    const state = getState();
    const travelLog = Array.isArray(state.travelLog) ? state.travelLog.slice() : [];
    travelLog.push(entry);
    return updateState({ travelLog }, "appendTravelLog");
  }

  function completeCurrentTravel(options) {
    const state = getState();
    const destination = state.currentDestination || state.pendingTravelRequest;
    if (!destination || typeof destination !== "object") return state;
    const safeOptions = options && typeof options === "object" && !Array.isArray(options) ? options : {};
    return commitArrival(state, destination, safeOptions.tripId) || state;
  }

  function commitArrival(state, destination, requestedTripId) {
    const completedAt = nowIso();
    const tripId = String(
      requestedTripId ||
      destination.tripId ||
      `travel-${destination.placeId || "destination"}-${completedAt}`
    );
    const previousLocation = state.currentLocation || null;
    const currentLocation = {
      ...destination,
      status: "arrived",
      arrivedAt: completedAt
    };
    const completedTrip = {
      tripId,
      currentLocation,
      previousLocation,
      completedAt,
      status: "completed",
      source: SOURCE
    };
    const travelLog = state.travelLog.slice();
    travelLog.push(completedTrip);
    const patch = {
      currentLocation,
      currentDestination: null,
      pendingTravelRequest: null,
      activeTrip: null,
      travelLog,
      lastTravelAt: completedAt
    };
    const next = normalizeState({
      ...state,
      ...patch,
      updatedAt: completedAt
    });

    if (writeStoredState(next) === false) return null;
    dispatch("civi:travelCompleted", {
      tripId,
      currentLocation,
      previousLocation,
      completedAt,
      source: SOURCE
    });
    dispatch("civi:travelStateUpdated", {
      state: next,
      patch,
      reason: "completeCurrentTravel",
      source: SOURCE,
      updatedAt: completedAt
    });
    dispatch("updateProfile", {
      source: SOURCE,
      updatedAt: completedAt
    });

    return next;
  }

  // Shared duration policy for forecasts only. This is not a travel
  // authorization: the actual phase and quote checks still apply on departure.
  function estimateMapTravelMinutes(placeId) {
    const clock = root.CivicationCalendar?.getClock?.();
    const id = String(placeId || "").trim();
    if (!id || !Number.isInteger(clock?.dayIndex) || clock.dayIndex < 1
        || !Number.isInteger(clock?.currentMinutes)) return null;
    const from = getCurrentLocation();
    const here = from?.status === "arrived" && from.dayIndex === clock.dayIndex
      && from.placeId === id && Number.isInteger(from.calendarMinute)
      && from.calendarMinute <= clock.currentMinutes;
    if (here) return 0;
    const catalog = root.CivicationHistoryGoPlaceLayer;
    const target = catalog?.getCatalogPlace?.(id) || catalog?.getPlaces?.()?.find(p=>String(p.id)===id)
      || (Array.isArray(root.PLACES)?root.PLACES.find(p=>String(p.id)===id):null);
    const quote = previewMapTravel(target);
    // For forecasts retain the duration when today's phase is too short.
    // Callers independently check the relevant deadline/phase boundary.
    return Number.isInteger(quote?.durationMinutes)?quote.durationMinutes:null;
  }

  function mapCoordinates(place) {
    const { lat, lon } = place || {};
    // This layer models Oslo. Reject missing coordinates and points from an
    // unrelated city, even if a catalog entry carries an Oslo tag.
    return Number.isFinite(lat) && Number.isFinite(lon) &&
      lat >= 59.75 && lat <= 60.10 && lon >= 10.45 && lon <= 11.00 ? { lat, lon } : null;
  }

  function estimateWalk(from, to) {
    const rad = Math.PI / 180;
    const a = Math.sin((to.lat - from.lat) * rad / 2) ** 2 +
      Math.cos(from.lat * rad) * Math.cos(to.lat * rad) *
      Math.sin((to.lon - from.lon) * rad / 2) ** 2;
    const directMeters = 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
    const distanceMeters = Math.round(directMeters * WALK_DETOUR_FACTOR);
    return { distanceMeters, durationMinutes: Math.max(1, Math.ceil(distanceMeters / WALK_METERS_PER_MINUTE)) };
  }

  function previewMapTravel(place) {
    const calendar = root.CivicationCalendar;
    const clock = calendar?.getClock?.();
    const placeId = place?.id == null ? "" : String(place.id).trim();
    const dayIndex = Number(clock?.dayIndex);
    const departureMinute = Number(clock?.currentMinutes);
    const phaseEndMinute = calendar?.getCurrentPhaseEndMinute?.();
    if (!placeId || !Number.isInteger(dayIndex) || dayIndex < 1 ||
      !Number.isInteger(departureMinute) || departureMinute < 0 ||
      !Number.isFinite(phaseEndMinute) || !calendar?.advanceByMinutes || !calendar?.setClock) {
      return { ok: false, reason: phaseEndMinute === null ? "phase" : "unavailable" };
    }
    const location = getCurrentLocation();
    const from = location?.dayIndex === dayIndex && location.placeId ? location : null;
    if (from?.placeId === placeId) return { ok: false, reason: "already_here" };
    const origin = from
      ? mapCoordinates(from.mapCoordinates) ||
        mapCoordinates(root.CivicationHistoryGoPlaceLayer?.getCatalogPlace?.(from.placeId))
      : MAP_HOME;
    if (!origin) return { ok: false, reason: "origin_coordinates" };
    const target = mapCoordinates(place);
    if (!target) return { ok: false, reason: "destination_coordinates" };
    const { distanceMeters, durationMinutes } = estimateWalk(origin, target);
    const arrivalMinute = departureMinute + durationMinutes;
    const quote = { placeId, dayIndex, departureMinute, arrivalMinute, distanceMeters,
      durationMinutes, fromId: from?.placeId || null, fromName: from?.placeName || MAP_HOME.placeName,
      phaseEndMinute, routeKey: [origin.lat, origin.lon, target.lat, target.lon].join(",") };
    if (arrivalMinute >= Math.min(1440, phaseEndMinute)) {
      return { ...quote, ok: false, reason: "phase" };
    }
    return { ...quote, ok: true };
  }

  function takeMapTravel(place, quoted) {
    const quote = previewMapTravel(place);
    if (!quote.ok) return quote;
    if (!quoted || !["placeId", "dayIndex", "departureMinute", "arrivalMinute", "fromId", "phaseEndMinute", "routeKey"]
      .every(key => quoted[key] === quote[key])) return { ...quote, ok: false, reason: "stale" };

    const calendar = root.CivicationCalendar;
    const before = calendar.getClock();
    const state = getState();
    let movedClock = false;
    try {
      const arrival = calendar.advanceByMinutes(quote.durationMinutes);
      movedClock = true;
      if (arrival.dayIndex !== quote.dayIndex || arrival.currentMinutes !== quote.arrivalMinute) {
        throw new Error("Map travel crossed its quoted clock window");
      }
      const { destination } = normalizeTravelRequest({
        placeId: quote.placeId, place, source: "CivicationHistoryGoPlaceLayer"
      });
      const next = commitArrival(state, { ...destination, dayIndex: quote.dayIndex,
        calendarMinute: quote.arrivalMinute, departureMinute: quote.departureMinute,
        durationMinutes: quote.durationMinutes, distanceMeters: quote.distanceMeters,
        mapCoordinates: mapCoordinates(place) }, null);
      if (!next) throw new Error("Unable to store map arrival");
      return { ...quote, location: next.currentLocation };
    } catch {
      if (movedClock) {
        try { calendar.setClock({ dayIndex: before.dayIndex, currentMinutes: before.currentMinutes,
          lastAdvancedAt: before.lastAdvancedAt }); } catch {}
      }
      return { ...quote, ok: false, reason: "storage" };
    }
  }

  function handleTravelRequest(eventOrDetail) {
    const normalized = normalizeTravelRequest(eventOrDetail);
    const updatedAt = nowIso();
    const patch = {
      pendingTravelRequest: normalized.request,
      currentDestination: normalized.destination,
      lastTravelAt: null
    };
    const next = normalizeState({
      ...getState(),
      ...patch,
      updatedAt
    });

    writeStoredState(next);
    dispatch("civi:travelStateUpdated", {
      state: next,
      patch,
      reason: "historyGoPlaceTravelRequested",
      source: SOURCE,
      updatedAt
    });
    dispatch("civi:travelDestinationSet", {
      destination: normalized.destination,
      request: normalized.request,
      source: SOURCE,
      updatedAt
    });
    dispatch("updateProfile", {
      source: SOURCE,
      updatedAt
    });

    return next;
  }

  const api = {
    getState,
    setState,
    updateState,
    handleTravelRequest,
    previewMapTravel,
    estimateMapTravelMinutes,
    takeMapTravel,
    setPendingTravelRequest,
    setCurrentDestination,
    clearPendingTravelRequest,
    getCurrentDestination,
    getCurrentLocation,
    appendTravelLog,
    completeCurrentTravel
  };

  root.CivicationTravelState = api;

  if (typeof root.addEventListener === "function") {
    root.addEventListener("civi:historyGoPlaceTravelRequested", handleTravelRequest);
  }
})();
