// ============================================================
// CivicationTravelState – Civication-owned travel state v1
// ------------------------------------------------------------
// Owns hg_civi_travel_v1. Request-only events never change time.
// Explicitly confirmed, same-phase walks from a verified public arrival
// use the existing calendar. They never grant History Go progression or
// change home, jobs, mail, active position or the day-phase owner.
// ============================================================

(function () {
  "use strict";

  const root = typeof window !== "undefined" ? window : globalThis;
  const SOURCE = "CivicationTravelState";
  // Same walking policy as the previously tested Civication map pilot.
  // This is an estimate, not a calculated road route.
  const WALK_METERS_PER_MINUTE = 75;
  const WALK_DETOUR_FACTOR = 1.25;
  let confirmingWalk = false;
  const privateHomeQuotes = new WeakMap();
  const hostWalkQuotes = new WeakMap();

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

  function mapCoordinates(value) {
    const { lat, lon } = value || {};
    return Number.isFinite(lat) && Number.isFinite(lon) &&
      lat >= 59.75 && lat <= 60.10 && lon >= 10.45 && lon <= 11.00 ? { lat, lon } : null;
  }

  function canonicalCoordinates(place) {
    const status = String(place?.raw?.coordStatus || place?.coordStatus || "");
    return /^verified(?:_|$)/.test(status) ? mapCoordinates(place) : null;
  }

  function catalogPlace(id) {
    const layerPlace = root.CivicationHistoryGoPlaceLayer?.getCatalogPlace?.(id);
    if (layerPlace) return layerPlace;
    const globalPlace = Array.isArray(root.PLACES) && root.PLACES.find(p => String(p?.id) === id);
    if (globalPlace) return globalPlace;
    for (const renderer of [root.CivicationThreeMap, root.CivicationCanvasMap]) {
      const targets = renderer?.getHitTargets?.();
      const hit = Array.isArray(targets) ? targets.find(p => String(p?.id) === id) : null;
      if (hit?.place) return hit.place;
    }
    return null;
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

  // The existing road router stores verified, mode-specific planned
  // routes. Use one only when both public place coordinates match its
  // exact endpoints and its evidence is still valid. Never copy addresses.
  function matchingWalkRoute(from, to) {
    let routes = [];
    try { const existing = root.CivicationPersonalRoutes?.listRoutes?.(); if (Array.isArray(existing)) routes = existing; }
    catch (_) {}
    const pointsMatch = (point, coordinates) => point?.latitude === coordinates.lat && point?.longitude === coordinates.lon;
    const route = routes.find(r => r?.travelMode === "walking" && r.routingStatus === "verified_route" &&
      Array.isArray(r.waypoints) && r.waypoints.length === 2 &&
      pointsMatch(r.waypoints[0], from) && pointsMatch(r.waypoints[1], to) &&
      /^https:\/\/api\.openrouteservice\.org\/v2\/directions\/foot-walking\/geojson$/.test(r.routeEvidence?.sourceUrl || "") &&
      Date.parse(r.routeEvidence?.checkedAt || "") <= Date.now() && Date.parse(r.routeEvidence?.validUntil || "") > Date.now() &&
      /^ors-geometry-v1-[a-f0-9]{8}$/.test(r.geometryRevision || "") &&
      r.roadGeometry?.type === "LineString" && Array.isArray(r.roadGeometry.coordinates) &&
      r.roadGeometry.coordinates.length >= 2 &&
      r.roadGeometry.coordinates.every(pair => Array.isArray(pair) && pair.length === 2 &&
        Number.isFinite(pair[0]) && Math.abs(pair[0]) <= 180 && Number.isFinite(pair[1]) && Math.abs(pair[1]) <= 90) &&
      Number.isFinite(r.distanceMeters) && r.distanceMeters > 0 &&
      Number.isFinite(r.durationMinutes) && r.durationMinutes > 0);
    return route ? { distanceMeters: Math.round(route.distanceMeters),
      durationMinutes: Math.max(1, Math.ceil(route.durationMinutes)),
      estimateMethod: "verified_walking_route_v1", revision: route.geometryRevision } : null;
  }

  function walkingEstimate(from, to) {
    return matchingWalkRoute(from, to) || { ...estimateWalk(from, to),
      estimateMethod: "walking_detour_estimate_v1", revision: "walk-75m-1.25" };
  }

  function wouldConflictWithAppointment(quote, target, clock) {
    // Existing day plan marks a required current map action. Do not let an
    // unrelated walk silently displace it. Ordinary optional activities stay free.
    const plan = root.CivicationSpatialDayBridge?.getDayPlan?.();
    const nowAction = Array.isArray(plan) ? plan.find(row => row.state === "now") : null;
    const required = nowAction?.map_context;
    if (nowAction?.phase === clock.phase && required?.relevance === "required" && required.place_id &&
        String(required.place_id) !== quote.placeId) return true;

    // Preserve exact authored deadlines when present in the existing
    // runtime mail (including saves from earlier production candidates).
    const runtime = root.CivicationDailyMailBuilder?.inspect?.()?.runtime;
    if (runtime?.calendar_day != null && runtime.calendar_day !== clock.dayIndex) return false;
    for (const row of Array.isArray(runtime?.items) ? runtime.items : []) {
      const event = row?.event || row;
      const status = String(row?.status || event?.status || "queued").toLowerCase();
      if (!["queued", "pending", "delivered", "open"].includes(status)) continue;
      const appointment = event?.spatial_appointment;
      const deadline = appointment?.deadline_minute;
      const placeId = String(appointment?.place_id || "");
      if (appointment?.day_index !== clock.dayIndex || !placeId || !Number.isInteger(deadline) ||
          deadline < clock.currentMinutes || deadline >= 1440) continue;
      if (quote.placeId === placeId) {
        if (quote.arrivalMinute > deadline) return true;
      } else {
        const next = canonicalCoordinates(catalogPlace(placeId));
        // When another appointment is soon, unknown route data cannot certify
        // that the player makes it. Never silently invent an arrival.
        if (!next) {
          if (deadline <= quote.phaseEndMinute) return true;
        } else if (quote.arrivalMinute + walkingEstimate(target, next).durationMinutes > deadline) return true;
      }
    }
    return false;
  }

  // Start the game at a home the player actually selected, only on day one.
  // The private route planner's coordinates are never copied into a public place,
  // quote payload or stored travel receipt. The explicit UI action is the assertion
  // of a simulated departure, not an observation of real-world GPS.
  function initialPrivateHome(clock, state) {
    if (clock.dayIndex !== 1 || clock.phase !== "morning" || state.currentLocation ||
        state.travelLog.length || state.activeTrip) return null;
    let home, privateHome;
    try {
      home = root.CivicationHome?.getState?.();
      privateHome = root.CivicationPersonalRoutes?.getGameHome?.();
    } catch (_) { return null; }
    const district = home?.currentDistrictId || home?.home?.district;
    if (!district || home?.home?.status !== "settled" ||
        !["stable", "strained", "at_risk"].includes(home?.housingStatus)) return null;
    if (!privateHome && root.CivicationPersonalRoutes?.getGameHomeStatus?.() === "reconfirm") return { needsReconfirm: true };
    if (privateHome?.kind !== "home" ||
        privateHome?.geocoded !== true || privateHome?.source !== "player_entered") return null;
    const coordinates = mapCoordinates({lat: privateHome.latitude, lon: privateHome.longitude});
    return coordinates ? { coordinates, district: String(district), binding: privateHome.gameHomeBinding } : null;
  }

  function hostPilotEnabled() { return root.CIVICATION_SIMULATED_OVERNIGHT_PILOT === true; }
  function hostPermission(visitId, clock) {
    if (!hostPilotEnabled()) return null;
    const v = root.CivicationFriendMessages?.getHostVisitPermission?.(visitId);
    return v?.kind === "simulated_host_visit_v1" && v.status === "accepted" && v.isSimulated === true &&
      v.hostAccepted === true && v.householdAccepted === true && v.overnightAccepted === true &&
      v.actorId === "friend_demo_04" && v.homeId === "friend_home_demo_01" &&
      v.referencePlaceId === "deichman_grunerlokka" && v.dayIndex === clock.dayIndex &&
      clock.phase === "evening" && v.acceptedMinute <= clock.currentMinutes ? v : null;
  }
  function typedHostReceipt(state, location) {
    if (location?.origin !== "simulated_friend_home" || location.status !== "arrived" || location.simulated !== true ||
        location.hostActorId !== "friend_demo_04" || location.placeId !== "friend_home_demo_01" ||
        location.referencePlaceId !== "deichman_grunerlokka") return null;
    return state.travelLog.find(t => t.status === "completed" && t.source === SOURCE && t.tripId === location.hostArrivalTripId &&
      t.currentLocation?.origin === "simulated_friend_home" && t.currentLocation?.hostVisitId === location.hostVisitId &&
      t.currentLocation?.hostArrivalTripId === location.hostArrivalTripId && t.currentLocation?.placeId === location.placeId &&
      t.currentLocation?.estimateMethod === "approximate_simulated_neighborhood_walk_v1" &&
      Number.isInteger(t.currentLocation.durationMinutes) && t.currentLocation.durationMinutes > 0 &&
      t.currentLocation.calendarMinute - t.currentLocation.departureMinute === t.currentLocation.durationMinutes) || null;
  }
  function typedHostArrival(state, location) { return !!typedHostReceipt(state, location); }
  function hostOriginFor(state, clock) {
    const receipt = hostPilotEnabled() && typedHostReceipt(state, state.currentLocation);
    if (!receipt) return null;
    const loc = state.currentLocation;
    const afterSleep = state.hostOvernight?.status === "completed" && state.hostOvernight.visitId === loc.hostVisitId &&
      state.hostOvernight.arrivalTripId === loc.hostArrivalTripId && state.hostOvernight.wakeDayIndex === clock.dayIndex;
    if (!(loc.dayIndex === clock.dayIndex && receipt.currentLocation.dayIndex === clock.dayIndex) && !afterSleep) return null;
    const coordinates = canonicalCoordinates(catalogPlace(loc.referencePlaceId));
    return coordinates ? { coordinates, referencePlaceId: loc.referencePlaceId, visitId: loc.hostVisitId } : null;
  }

  function previewMapWalk(placeId, options = {}) {
    const id = String(placeId || "").trim();
    const calendar = root.CivicationCalendar;
    const clock = calendar?.getClock?.();
    let phaseEndMinute = calendar?.getCurrentPhaseEndMinute?.();
    recoverHostOvernight();
    const state = getState();
    const from = state.currentLocation;
    if (!id || !clock || !Number.isInteger(clock.dayIndex) || clock.dayIndex < 1 ||
        !Number.isInteger(clock.currentMinutes) || clock.currentMinutes < 0 || clock.currentMinutes >= 1440 || typeof clock.phase !== "string")
      return { ok: false, reason: "clock_unavailable" };
    if (confirmingWalk || state.activeTrip) return { ok: false, reason: "active_trip" };
    const initialHome = initialPrivateHome(clock, state);
    if (initialHome?.needsReconfirm) return { ok: false, reason: "home_reconfirm_required" };
    const hostVisitId = String(options.hostVisitId || "");
    const hostTarget = hostVisitId ? hostPermission(hostVisitId, clock) : null;
    if (hostVisitId && (!hostTarget || id !== hostTarget.homeId)) return { ok: false, reason: "host_permission_required" };
    const hostOrigin = hostOriginFor(state, clock);
    // A deliberate exit from a verified game-only host stay may use the
    // remaining minutes before midnight; never relax ordinary public travel.
    if (hostOrigin && clock.phase === "day_end" && phaseEndMinute == null) phaseEndMinute = 1440;
    // Outside explicit first-day departure or verified game-only host arrival, require same-day public arrival.
    if (!initialHome && !hostOrigin && (!from || from.status !== "arrived" || from.origin !== "history_go_place" ||
        from.dayIndex !== clock.dayIndex || !from.placeId || !Number.isFinite(Date.parse(from.arrivedAt || "")) ||
        !Number.isInteger(from.calendarMinute) || from.calendarMinute < 0 || from.calendarMinute > clock.currentMinutes))
      return { ok: false, reason: "origin_unverified" };
    if (!initialHome && from.placeId === id) return { ok: false, reason: "already_here" };
    const origin = initialHome ? initialHome.coordinates : hostOrigin ? hostOrigin.coordinates :
      mapCoordinates(from.mapCoordinates) || canonicalCoordinates(catalogPlace(String(from.placeId)));
    const target = canonicalCoordinates(catalogPlace(hostTarget ? hostTarget.referencePlaceId : id));
    if (!origin || !target) return { ok: false, reason: "coordinates_unverified" };
    const estimate = walkingEstimate(origin, target);
    // A verified plan never means an exact home route: use only approximate
    // game-neighborhood distance for any host leg.
    if (hostTarget || hostOrigin) {
      const approximate = estimateWalk(origin, target);
      if (approximate.distanceMeters <= 0) return { ok: false, reason: "approximate_reference_coincident" };
      Object.assign(estimate, approximate, { estimateMethod: "approximate_simulated_neighborhood_walk_v1", revision: "walk-75m-1.25-host-reference-v1" });
    }
    const quote = {
      ...estimate, placeId: id, fromId: initialHome ? "private-home" : String(from.placeId),
      fromName: initialHome ? "Hjem" : from.placeName,
      initialHome: !!initialHome,
      ...(hostTarget ? {hostVisitId, hostTarget: true, referencePlaceId: hostTarget.referencePlaceId} : {}),
      ...(hostOrigin ? {hostOrigin: true} : {}),
      dayIndex: clock.dayIndex, phase: clock.phase, phaseEndMinute,
      departureMinute: clock.currentMinutes,
      arrivalMinute: clock.currentMinutes + estimate.durationMinutes,
      routeKey: hostTarget || hostOrigin ? "approximate-game-host:" + estimate.revision : initialHome ? "private-home:" + estimate.revision :
        [origin.lat, origin.lon, target.lat, target.lon, estimate.revision].join(","),
      estimateMethod: estimate.estimateMethod
    };
    if (clock.isLoggedIn === true) return { ...quote, ok: false, reason: "work_shift" };
    if (!calendar?.advanceByMinutes || !calendar?.setClock || !Number.isFinite(phaseEndMinute) ||
        quote.arrivalMinute >= phaseEndMinute || quote.arrivalMinute >= 1440)
      return { ...quote, ok: false, reason: "phase_boundary" };
    try {
      if (wouldConflictWithAppointment(quote, target, clock)) return { ...quote, ok: false, reason: "appointment_conflict" };
    } catch (_) { return { ...quote, ok: false, reason: "appointment_unavailable" }; }
    const approved = { ...quote, ok: true, reason: null };
    if (initialHome) privateHomeQuotes.set(approved, initialHome);
    if (hostTarget || hostOrigin) hostWalkQuotes.set(approved, {hostTarget, hostOrigin, origin, target});
    return approved;
  }

  function confirmMapWalk(placeId, displayedQuote, options = {}) {
    const quote = previewMapWalk(placeId, options);
    if (!quote.ok || !("placeId" in quote)) return quote;
    const same = displayedQuote && ["placeId", "fromId", "dayIndex", "phase", "phaseEndMinute", "departureMinute",
      "arrivalMinute", "routeKey", "distanceMeters", "durationMinutes", "initialHome", "hostVisitId", "hostTarget", "hostOrigin", "referencePlaceId"].every(k => quote[k] === displayedQuote[k]) &&
      (!quote.initialHome || (privateHomeQuotes.has(displayedQuote) &&
        JSON.stringify(privateHomeQuotes.get(displayedQuote)) === JSON.stringify(privateHomeQuotes.get(quote)))) &&
      (!(quote.hostTarget || quote.hostOrigin) || (hostWalkQuotes.has(displayedQuote) &&
        JSON.stringify(hostWalkQuotes.get(displayedQuote)) === JSON.stringify(hostWalkQuotes.get(quote))));
    if (!same) return { ...quote, ok: false, reason: "stale_quote" };

    const calendar = root.CivicationCalendar;
    const before = calendar.getClock();
    const state = getState();
    const place = catalogPlace(quote.placeId);
    const tripId = `walk-${quote.dayIndex}-${quote.departureMinute}-${quote.fromId}-${quote.placeId}`;
    confirmingWalk = true;
    try {
      const arrival = calendar.advanceByMinutes(quote.durationMinutes);
      if (arrival.dayIndex !== quote.dayIndex || arrival.currentMinutes !== quote.arrivalMinute ||
          arrival.phase !== quote.phase) throw new Error("Travel crossed the existing clock window");
      const destination = quote.hostTarget ? { placeId: quote.placeId, placeName: "Odas simulerte hjem", origin: "simulated_friend_home",
        phase: quote.phase, dayIndex: quote.dayIndex, source: SOURCE, simulated: true,
        hostActorId: "friend_demo_04", hostVisitId: quote.hostVisitId, hostArrivalTripId: tripId,
        referencePlaceId: quote.referencePlaceId, approximateNeighborhood: true } :
        normalizeTravelRequest({ placeId: quote.placeId, place, source: "CivicationHistoryGoPlaceLayer" }).destination;
      const sourceState = quote.initialHome ? { ...state, currentLocation: {
        placeId: "private-home", placeName: "Hjem", origin: "private_simulated_home",
        dayIndex: quote.dayIndex, calendarMinute: quote.departureMinute,
        status: "departed", simulated: true
      }} : state;
      const next = commitArrival(sourceState, {...destination, calendarMinute: quote.arrivalMinute,
        departureMinute: quote.departureMinute, durationMinutes: quote.durationMinutes,
        distanceMeters: quote.distanceMeters, estimateMethod: quote.estimateMethod,
        ...(quote.hostTarget ? {} : {mapCoordinates: canonicalCoordinates(place)})}, tripId);
      if (!next) throw new Error("Unable to persist walk arrival");
      return { ...quote, location: next.currentLocation };
    } catch (_) {
      // Calendar writes and route commits belong to existing storage owners.
      // Do not leave a paid journey without its arrival if storage rejects it.
      try {
        const restored = calendar.setClock(before);
        if (restored.dayIndex !== before.dayIndex || restored.currentMinutes !== before.currentMinutes ||
            restored.phase !== before.phase) return { ...quote, ok: false, reason: "rollback_failed" };
      } catch (_) { return { ...quote, ok: false, reason: "rollback_failed" }; }
      return { ...quote, ok: false, reason: "storage_failed" };
    } finally { confirmingWalk = false; }
  }

  function previewSimulatedHostWalk(visitId) {
    return previewMapWalk("friend_home_demo_01", { hostVisitId: visitId });
  }
  function confirmSimulatedHostWalk(visitId, quote) {
    return confirmMapWalk("friend_home_demo_01", quote, { hostVisitId: visitId });
  }
  function inspectHostOvernight() {
    if (!hostPilotEnabled()) return null;
    recoverHostOvernight();
    const clock = root.CivicationCalendar?.getClock?.(), state = getState(), loc = state.currentLocation;
    if (!typedHostArrival(state, loc) || loc.dayIndex !== clock?.dayIndex) return null;
    const permission = root.CivicationFriendMessages?.getHostVisitPermission?.(loc.hostVisitId);
    const arrivedToday = typedHostReceipt(state, loc)?.currentLocation.dayIndex === clock.dayIndex;
    return { visitId: loc.hostVisitId, atHost: true, arrivedToday,
      canStay: arrivedToday && clock.phase === "day_end" && !state.activeTrip &&
        permission?.status === "accepted" && permission.dayIndex === clock.dayIndex &&
        !!(permission.hostAccepted && permission.householdAccepted && permission.overnightAccepted) };
  }
  function prepareHostOvernight(visitId) {
    if (!hostPilotEnabled()) return { ok: false, reason: "pilot_disabled" };
    const clock = root.CivicationCalendar?.getClock?.(), state = getState(), loc = state.currentLocation;
    const permission = root.CivicationFriendMessages?.getHostVisitPermission?.(visitId);
    if (clock?.phase !== "day_end" || state.activeTrip || !typedHostArrival(state, loc) || typedHostReceipt(state, loc)?.currentLocation.dayIndex !== clock.dayIndex || loc.dayIndex !== clock.dayIndex ||
        loc.hostVisitId !== visitId || permission?.status !== "accepted" || permission.dayIndex !== clock.dayIndex ||
        !permission.hostAccepted || !permission.householdAccepted || !permission.overnightAccepted) return { ok: false, reason: "host_overnight_not_verified" };
    const pending = { status: "pending", visitId, arrivalTripId: loc.hostArrivalTripId, sleepDayIndex: clock.dayIndex,
      wakeDayIndex: clock.dayIndex + 1, homeId: loc.placeId, actorId: loc.hostActorId };
    if (!writeStoredState(normalizeState({...state, hostOvernight: pending}))) return { ok: false, reason: "storage_failed" };
    return { ok: true, pending };
  }
  function abortHostOvernight(visitId) {
    const clock = root.CivicationCalendar?.getClock?.(), state = getState(), pending = state.hostOvernight;
    if (!hostPilotEnabled() || pending?.status !== "pending" || pending.visitId !== visitId || clock?.dayIndex !== pending.sleepDayIndex) return false;
    const next = {...state}; delete next.hostOvernight;
    return writeStoredState(normalizeState(next));
  }
  function completeHostOvernight(visitId) {
    if (!hostPilotEnabled()) return { ok: false, reason: "pilot_disabled" };
    const clock = root.CivicationCalendar?.getClock?.(), state = getState(), pending = state.hostOvernight, loc = state.currentLocation;
    const permission = root.CivicationFriendMessages?.getHostVisitPermission?.(visitId);
    if (pending?.status !== "pending" || pending.visitId !== visitId || clock?.dayIndex !== pending.wakeDayIndex || clock.phase !== "morning" ||
        !typedHostArrival(state, loc) || loc.hostArrivalTripId !== pending.arrivalTripId || permission?.status !== "accepted" ||
        permission.dayIndex !== pending.sleepDayIndex || !permission.hostAccepted || !permission.householdAccepted || !permission.overnightAccepted) return { ok: false, reason: "overnight_transition_unverified" };
    const next = normalizeState({...state, hostOvernight: {...pending, status:"completed"}, currentLocation: {...loc,
      dayIndex: clock.dayIndex, phase: clock.phase, calendarMinute: clock.currentMinutes}});
    if (!writeStoredState(next)) return { ok: false, reason: "storage_failed" };
    dispatch("civi:travelStateUpdated", {state: next, reason: "simulated_host_overnight", source: SOURCE});
    return { ok: true, location: next.currentLocation };
  }
  function recoverHostOvernight() {
    if (!hostPilotEnabled()) return null;
    const state = getState(), pending = state.hostOvernight;
    const clock = root.CivicationCalendar?.getClock?.();
    if (pending?.status !== "pending" || clock?.dayIndex !== pending.wakeDayIndex || clock.phase !== "morning") return null;
    return completeHostOvernight(pending.visitId);
  }

  function handleTravelRequest(eventOrDetail) {
    // A queued map action must not cancel an already-started trip, including
    // a home return restored from an existing private gameplay save.
    const current = getState();
    if (confirmingWalk || current.activeTrip) return current;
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
    setPendingTravelRequest,
    setCurrentDestination,
    clearPendingTravelRequest,
    getCurrentDestination,
    getCurrentLocation,
    appendTravelLog,
    completeCurrentTravel,
    previewMapWalk,
    confirmMapWalk, previewSimulatedHostWalk, confirmSimulatedHostWalk, inspectHostOvernight, prepareHostOvernight, abortHostOvernight, completeHostOvernight, recoverHostOvernight
  };

  root.CivicationTravelState = api;

  if (typeof root.addEventListener === "function") {
    root.addEventListener("civi:historyGoPlaceTravelRequested", handleTravelRequest);
    root.addEventListener("civi:booted", recoverHostOvernight);
  }
})();
