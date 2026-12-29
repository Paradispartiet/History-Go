// ============================================================
// CivicationTravelState – Civication-owned travel state v1
// ------------------------------------------------------------
// Owns hg_civi_travel_v1. Preview and request-only events do not
// change the clock. An explicitly confirmed map trip uses the existing
// Civication calendar. Same-day phase changes go through DayProgression.
// Travel never rolls over to another day or grants History Go progress.
// ============================================================

(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const SOURCE = "CivicationTravelState";
  // The simulated home district in phaseLocations.json is Sagene. This is a
  // public neighbourhood anchor, not the player's GPS or private address.
  const MAP_HOME = Object.freeze({ id: "civi_home_sagene", name: "Hjemmet på Sagene",
    category: "bolig", lat: 59.9379, lon: 10.7516, placeName: "Sagene" });
  const WALK_METERS_PER_MINUTE = 75; // 4.5 km/h in the simulation
  let mapTripInFlight = false;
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
    const origin = placeId === MAP_HOME.id ? "simulated_home" : source === "CivicationFriendVisit"
      ? "simulated_friend_home" : place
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
    const location = getState().currentLocation;
    const clock = root.CivicationCalendar?.getClock?.();
    // The last stop is not where the player sleeps. In the absence of an
    // explicit overnight stay, a new day begins at home. Keep the real
    // arrival in storage and never record an off-screen journey.
    if (Number.isInteger(location?.dayIndex) && Number.isInteger(clock?.dayIndex)
        && location.dayIndex > 0 && location.dayIndex < clock.dayIndex) {
      const stay=clock.friendOvernight;
      if (stay?.dayIndex===clock.dayIndex-1 && location.dayIndex===stay.dayIndex
          && location.origin==="simulated_friend_home" && location.placeId===stay.placeId
          && location.arrivedAt===stay.arrivedAt && mapCoordinates(location.mapCoordinates)
          && clock.leisureHistory?.some(r=>r.kind==="shared_home_visit" && r.id===stay.receiptId
            && r.dayIndex===stay.dayIndex && r.placeId===stay.placeId && r.friendId===stay.friendId)) {
        return {...location, phase:"morning",dayIndex:clock.dayIndex,
          calendarMinute:0,overnight:true};
      }
      return { placeId: MAP_HOME.id, placeName: MAP_HOME.placeName,
        category: MAP_HOME.category, origin: "simulated_home", status: "arrived",
        phase: "morning", dayIndex: clock.dayIndex, calendarMinute: 0,
        mapCoordinates: mapCoordinates(MAP_HOME) };
    }
    return location || null;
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
    const previousLocation = getCurrentLocation();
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
    const quote = previewMapTravel(catalogMapPlace(id));
    // For forecasts retain the duration when today's phase is too short.
    // Callers independently check the relevant deadline/phase boundary.
    return Number.isInteger(quote?.durationMinutes)?quote.durationMinutes:null;
  }

  function catalogMapPlace(id) {
    if (id === MAP_HOME.id) return MAP_HOME;
    const guest=root.CivicationSpatialDayBridge?.acceptedHomeVisitTarget?.(id);
    if (guest) return guest;
    const catalog = root.CivicationHistoryGoPlaceLayer;
    return catalog?.getCatalogPlace?.(id) || catalog?.getPlaces?.()?.find(p=>String(p.id)===id)
      || (Array.isArray(root.PLACES)?root.PLACES.find(p=>String(p.id)===id):null);
  }

  // Forecast an onward leg from a proposed stop, never move the player.
  function estimateWalkBetweenPlaces(fromId, toId) {
    const from = mapCoordinates(catalogMapPlace(fromId));
    const to = mapCoordinates(catalogMapPlace(toId));
    if (!from || !to) return null;
    return fromId === toId ? 0 : estimateWalk(from, to).durationMinutes;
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

  function getActiveMapTrip() {
    const trip = getState().activeTrip;
    return trip?.kind === "map_walk" &&
      trip.quote?.dayIndex === root.CivicationCalendar?.getClock?.()?.dayIndex ? trip : null;
  }

  function mapTransition() {
    const progression = root.CivicationDayProgression;
    return progression?.advancePhaseIfReady ? progression : null;
  }

  function mapPhaseBoundary(placeId, clock) {
    // Only the explicit walk home can use the last waking hour. Ordinary map
    // trips and day settlement keep their existing end-of-day permissions.
    return placeId === MAP_HOME.id && clock?.phase === "day_end" ? 1440
      : root.CivicationCalendar?.getCurrentPhaseEndMinute?.();
  }

  function tripQuoteAtClock(quote, clock, phaseEndMinute) {
    const crossesPhase = quote.arrivalMinute >= phaseEndMinute;
    const home = quote.placeId === MAP_HOME.id;
    const dayEnd = home ? 1440 : root.CivicationCalendar?.getMapTravelDayEndMinute?.() ?? 1440;
    const output = { ...quote, phase: clock.phase, phaseEndMinute, crossesPhase };
    if (home && quote.arrivalMinute >= dayEnd) return { ...output, ok: false, reason: "after_midnight" };
    if (!Number.isFinite(phaseEndMinute) || quote.arrivalMinute >= dayEnd) return { ...output, ok: false, reason: "phase" };
    if (crossesPhase && !mapTransition()) return { ...output, ok: false, reason: "phase", loading: true };
    if (crossesPhase && !mapTransition().inspect?.()?.canAdvance) {
      return { ...output, ok: false, reason: "phase_tasks" };
    }
    return { ...output, ok: true };
  }

  function pendingMinutes(trip, clock) {
    const leg = trip.leg;
    return leg && clock.phase !== leg.phase && clock.currentMinutes >= leg.boundary
      ? trip.remaining - leg.minutes : trip.remaining;
  }

  function resumeQuote(trip, clock, phaseEndMinute) {
    const remaining = pendingMinutes(trip, clock);
    return tripQuoteAtClock({ ...trip.quote, departureMinute: clock.currentMinutes,
      arrivalMinute: clock.currentMinutes + remaining, durationMinutes: remaining,
      resume: true }, clock, phaseEndMinute);
  }

  function sameQuote(quoted, quote) {
    return quoted && ["placeId", "dayIndex", "departureMinute", "arrivalMinute", "fromId",
      "phase", "phaseEndMinute", "routeKey", "resume"].every(key => quoted[key] === quote[key]);
  }

  function previewMapTravel(place) {
    const calendar = root.CivicationCalendar;
    const clock = calendar?.getClock?.();
    const placeId = place?.id == null ? "" : String(place.id).trim();
    const dayIndex = Number(clock?.dayIndex);
    const departureMinute = Number(clock?.currentMinutes);
    if (!calendar?.getCurrentPhaseEndMinute) return { ok: false, reason: "route_loading" };
    const phaseEnd = mapPhaseBoundary(placeId, clock);
    // The approved commute itself is the morning obligation. Capture arrival
    // on the same clock without answering its mail or starting the shift.
    // Keep other map destinations on the normal phase boundary.
    const commuteEnd = root.CivicationDayFlow?.isMorningWorkCommute?.(placeId)
      ? calendar?.getPhaseEndMinute?.("forenoon") : null;
    const phaseEndMinute = Number.isFinite(commuteEnd) ? commuteEnd : phaseEnd;
    if (!placeId || !Number.isInteger(dayIndex) || dayIndex < 1 ||
      !Number.isInteger(departureMinute) || departureMinute < 0 ||
      !Number.isFinite(phaseEndMinute) || !calendar?.advanceByMinutes || !calendar?.setClock) {
      return { ok: false, reason: phaseEndMinute === null ? "phase" : "unavailable" };
    }
    const active = getActiveMapTrip();
    if (mapTripInFlight) return { ok: false, reason: "in_flight" };
    if (active) return active.quote.placeId === placeId ? resumeQuote(active, clock, phaseEndMinute)
      : { ok: false, reason: "other_trip" };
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
    return tripQuoteAtClock(quote, clock, phaseEndMinute);
  }

  function takeMapTravel(place, quoted) {
    const quote = previewMapTravel(place);
    if (!quote.ok) return quote;
    if (!sameQuote(quoted, quote)) return { ...quote, ok: false, reason: "stale" };
    if (quote.crossesPhase || quote.resume) return { ...quote, ok: false, reason: "use_day_progression" };
    return finishMapTravel(quote, place);
  }

  function finishMapTravel(quote, place, trip) {
    const calendar = root.CivicationCalendar;
    const before = calendar.getClock();
    const state = getState();
    let movedClock = false;
    try {
      const arrival = quote.durationMinutes ? calendar.advanceByMinutes(quote.durationMinutes) : before;
      movedClock = quote.durationMinutes > 0;
      if (arrival.dayIndex !== quote.dayIndex || arrival.currentMinutes !== quote.arrivalMinute) {
        throw new Error("Map travel crossed its quoted clock window");
      }
      const { destination } = normalizeTravelRequest({
        placeId: quote.placeId, place, source: quote.placeId === MAP_HOME.id ? SOURCE
          : root.CivicationSpatialDayBridge?.acceptedHomeVisitTarget?.(quote.placeId)
            ? "CivicationFriendVisit" : "CivicationHistoryGoPlaceLayer"
      });
      const original = trip?.quote || quote;
      const next = commitArrival(state, { ...destination, dayIndex: quote.dayIndex,
        calendarMinute: quote.arrivalMinute, departureMinute: original.departureMinute,
        durationMinutes: original.durationMinutes, distanceMeters: original.distanceMeters,
        mapCoordinates: mapCoordinates(place) }, trip?.tripId);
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

  function storeMapTrip(trip) {
    const state = getState();
    return writeStoredState({ ...state, activeTrip: trip, updatedAt: nowIso() }) !== false;
  }

  async function travelAcrossDayPhase(place, quoted, appointmentId = "") {
    const quote = previewMapTravel(place);
    if (!quote.ok) return quote;
    if (!sameQuote(quoted, quote)) return { ...quote, ok: false, reason: "stale" };
    if (!quote.crossesPhase && !quote.resume) return takeMapTravel(place, quote);

    const calendar = root.CivicationCalendar;
    const progression = mapTransition();
    let trip = getActiveMapTrip() || {
      kind: "map_walk", tripId: `walk-${quote.dayIndex}-${quote.departureMinute}-${quote.placeId}`,
      quote, remaining: quote.durationMinutes,
      appointmentId: typeof appointmentId === "string" ? appointmentId : "",
      place: { id: quote.placeId, name: placeName(place, quote.placeId),
        category: placeCategory(place), ...mapCoordinates(place) },
      leg: null
    };
    mapTripInFlight = true;
    const fail = reason => ({ ok: false, reason, paused: !!getActiveMapTrip() });
    try {
      if (!storeMapTrip(trip)) return fail("storage");
      // Each reached boundary must use the existing day controller. It can
      // expose a required choice in the next phase, before we may cross again.
      for (let n = 0; n <= (calendar.DAY_PHASES?.length || 8); n += 1) {
        const clock = calendar.getClock();
        if (clock.dayIndex !== trip.quote.dayIndex) return fail("phase");
        if (trip.leg) {
          trip = { ...trip, remaining: pendingMinutes(trip, clock), leg: null };
          if (!storeMapTrip(trip)) return fail("storage");
        }
        const boundary = mapPhaseBoundary(trip.quote.placeId, clock);
        const next = resumeQuote(trip, clock, boundary);
        if (!next.ok) return fail(next.reason);
        if (!next.crossesPhase) {
          const result = finishMapTravel(next, trip.place, trip);
          return result.ok ? result : fail(result.reason);
        }

        // Keep a single checkpoint before the awaited phase change. If
        // reloaded, the calendar phase says whether these minutes were used.
        trip = { ...trip, leg: { phase: clock.phase, boundary,
          minutes: Math.min(trip.remaining, Math.max(0, boundary - clock.currentMinutes)) } };
        if (!storeMapTrip(trip)) return fail("storage");
        const moved = await progression.advancePhaseIfReady();
        if (!moved?.advanced || calendar.getClock().phase === clock.phase) {
          if (calendar.getClock().phase === clock.phase) storeMapTrip({ ...trip, leg: null });
          return fail("phase_tasks");
        }
      }
      return fail("phase");
    } catch {
      return fail("storage");
    } finally {
      mapTripInFlight = false;
      dispatch("civi:travelStateUpdated", { state: getState(), source: SOURCE, reason: "map_trip_progress" });
    }
  }

  function recoverMapTripCheckpoint() {
    const trip = getActiveMapTrip();
    if (mapTripInFlight || !trip?.leg) return;
    const clock = root.CivicationCalendar.getClock();
    storeMapTrip({ ...trip, remaining: pendingMinutes(trip, clock), leg: null });
  }

  function cancelMapTrip() {
    const trip = getActiveMapTrip();
    if (mapTripInFlight || !trip || trip.quote.placeId === MAP_HOME.id || !storeMapTrip(null)) return false;
    dispatch("civi:travelStateUpdated", { state: getState(), source: SOURCE, reason: "map_trip_cancelled" });
    return true;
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
    estimateWalkBetweenPlaces,
    takeMapTravel,
    travelAcrossDayPhase,
    getActiveMapTrip,
    cancelMapTrip,
    setPendingTravelRequest,
    setCurrentDestination,
    clearPendingTravelRequest,
    getCurrentDestination,
    getCurrentLocation,
    getMapHome: () => MAP_HOME,
    appendTravelLog,
    completeCurrentTravel
  };

  root.CivicationTravelState = api;
  if (typeof root.Event === "function") root.dispatchEvent?.(new root.Event("civi:travelReady"));

  if (typeof root.addEventListener === "function") {
    root.addEventListener("civi:historyGoPlaceTravelRequested", handleTravelRequest);
    root.addEventListener("civi:dayCalendarReady", recoverMapTripCheckpoint);
  }
})();
