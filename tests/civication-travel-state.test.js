#!/usr/bin/env node
// Verifies the narrow CivicationTravelState skeleton.

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function createLocalStorage() {
  const store = new Map();
  const writes = [];
  return {
    writes,
    getItem(key) {
      key = String(key);
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      writes.push(String(key));
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
    clear() {
      store.clear();
      writes.length = 0;
    }
  };
}

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      const key = String(type);
      if (!listeners.has(key)) listeners.set(key, []);
      listeners.get(key).push(listener);
    },
    removeEventListener(type, listener) {
      const list = listeners.get(String(type)) || [];
      const idx = list.indexOf(listener);
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(event) {
      const list = (listeners.get(String(event.type)) || []).slice();
      for (const listener of list) listener.call(global.window, event);
      return true;
    }
  };
}

class CustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
}

const events = createEventTarget();
global.window = global;
global.addEventListener = events.addEventListener;
global.removeEventListener = events.removeEventListener;
global.dispatchEvent = events.dispatchEvent;
global.CustomEvent = CustomEvent;
global.localStorage = createLocalStorage();
global.console = { ...console, warn() {} };

vm.runInThisContext(read("js/Civication/core/CivicationStorageAdapter.js"), {
  filename: "js/Civication/core/CivicationStorageAdapter.js"
});
vm.runInThisContext(read("js/Civication/core/CivicationTravelState.js"), {
  filename: "js/Civication/core/CivicationTravelState.js"
});

const adapter = global.CivicationStorageAdapter;
const travel = global.CivicationTravelState;

assert(travel, "window.CivicationTravelState is exported");
assert.strictEqual(typeof travel.getState, "function", "getState API exists");
assert.strictEqual(typeof travel.completeCurrentTravel, "function", "completeCurrentTravel API exists");

assert.deepStrictEqual(
  travel.getState(),
  {
    version: 1,
    currentLocation: null,
    currentDestination: null,
    activeTrip: null,
    pendingTravelRequest: null,
    travelLog: [],
    lastTravelAt: null,
    updatedAt: null
  },
  "default state has the expected shape"
);

const originalVisited = [{ id: "vigelandsparken" }];
const originalMerits = { historie: { points: 4 } };
const originalQuiz = { oslo_quiz: { completed: true } };
const originalCalendar = {
  dayIndex: 7,
  currentMinutes: 615,
  phase: "afternoon",
  shiftStartMinutes: 480
};

localStorage.setItem("visited_places", JSON.stringify(originalVisited));
localStorage.setItem("merits_by_category", JSON.stringify(originalMerits));
localStorage.setItem("quiz_progress", JSON.stringify(originalQuiz));
localStorage.setItem("hg_civi_calendar_v1", JSON.stringify(originalCalendar));
localStorage.writes.length = 0;

let updatedEvent = null;
let destinationEvent = null;
let completedEvent = null;
let updatedEventCount = 0;
let profileEventCount = 0;
window.addEventListener("civi:travelStateUpdated", (event) => {
  updatedEvent = event.detail;
  updatedEventCount += 1;
});
window.addEventListener("civi:travelDestinationSet", (event) => { destinationEvent = event.detail; });
window.addEventListener("civi:travelCompleted", (event) => { completedEvent = event.detail; });
window.addEventListener("updateProfile", () => { profileEventCount += 1; });

window.dispatchEvent(new CustomEvent("civi:historyGoPlaceTravelRequested", {
  detail: {
    placeId: "akershus_festning",
    place: {
      id: "akershus_festning",
      name: "Akershus festning",
      category: "historie"
    },
    source: "CivicationHistoryGoPlaceLayer"
  }
}));

const state = travel.getState();
assert(state.pendingTravelRequest, "travel request creates pendingTravelRequest");
assert.strictEqual(state.pendingTravelRequest.placeId, "akershus_festning", "pendingTravelRequest keeps placeId");
assert.strictEqual(state.pendingTravelRequest.placeName, "Akershus festning", "pendingTravelRequest keeps placeName");
assert.strictEqual(state.pendingTravelRequest.origin, "history_go_place", "History Go menu payload sets origin");
assert.strictEqual(state.pendingTravelRequest.status, "pending", "pendingTravelRequest status is pending");
assert.strictEqual(state.pendingTravelRequest.phase, "afternoon", "calendar phase is read defensively");
assert.strictEqual(state.pendingTravelRequest.dayIndex, 7, "calendar dayIndex is read defensively");
assert.strictEqual(state.pendingTravelRequest.calendarMinute, 615, "calendar minute is read defensively");

assert(state.currentDestination, "travel request sets currentDestination");
assert.strictEqual(state.currentDestination.placeId, "akershus_festning", "currentDestination keeps placeId");
assert.strictEqual(state.currentDestination.status, "requested", "currentDestination status is requested");
assert.strictEqual(state.currentLocation, null, "travel request does not set currentLocation");
assert.strictEqual(state.activeTrip, null, "travel request does not start activeTrip");
assert.deepStrictEqual(state.travelLog, [], "travel request does not write travelLog by default");

assert.deepStrictEqual([...new Set(localStorage.writes)], ["hg_civi_travel_v1"], "travel request writes only hg_civi_travel_v1");
assert.deepStrictEqual(JSON.parse(localStorage.getItem("visited_places")), originalVisited, "visited_places is unchanged");
assert.deepStrictEqual(JSON.parse(localStorage.getItem("merits_by_category")), originalMerits, "merits_by_category is unchanged");
assert.deepStrictEqual(JSON.parse(localStorage.getItem("quiz_progress")), originalQuiz, "quiz_progress is unchanged");
assert.strictEqual(localStorage.getItem("hg_civi_calendar_v1"), JSON.stringify(originalCalendar), "calendar storage is not mutated");

assert(updatedEvent, "civi:travelStateUpdated is dispatched");
assert.strictEqual(updatedEvent.source, "CivicationTravelState", "updated event source is travel state");
assert.strictEqual(updatedEvent.reason, "historyGoPlaceTravelRequested", "updated event includes reason");
assert(destinationEvent, "civi:travelDestinationSet is dispatched");
assert.strictEqual(destinationEvent.destination.placeName, "Akershus festning", "destination event includes destination");
assert.strictEqual(destinationEvent.request.status, "pending", "destination event includes request");
assert.strictEqual(profileEventCount, 1, "updateProfile is dispatched");

localStorage.writes.length = 0;
const updatedEventsBeforeCompletion = updatedEventCount;
const completedState = travel.completeCurrentTravel({ tripId: "trip-akershus-1" });

assert(completedState.currentLocation, "completion sets currentLocation");
assert.strictEqual(completedState.currentLocation.placeId, "akershus_festning", "currentLocation keeps destination placeId");
assert.strictEqual(completedState.currentLocation.status, "arrived", "currentLocation status is arrived");
assert.match(completedState.currentLocation.arrivedAt, /^\d{4}-\d{2}-\d{2}T/, "currentLocation has an ISO arrivedAt timestamp");
assert.strictEqual(completedState.currentDestination, null, "completion clears currentDestination");
assert.strictEqual(completedState.pendingTravelRequest, null, "completion clears pendingTravelRequest");
assert.strictEqual(completedState.activeTrip, null, "completion clears activeTrip");
assert.strictEqual(completedState.lastTravelAt, completedState.currentLocation.arrivedAt, "lastTravelAt records completion time");
assert.strictEqual(completedState.updatedAt, completedState.currentLocation.arrivedAt, "updatedAt records completion time");
assert.strictEqual(completedState.travelLog.length, 1, "completion appends one travelLog entry");
assert.strictEqual(completedState.travelLog[0].status, "completed", "travelLog entry is completed");
assert.strictEqual(completedState.travelLog[0].tripId, "trip-akershus-1", "travelLog entry keeps tripId");

assert(completedEvent, "civi:travelCompleted is dispatched");
assert.strictEqual(completedEvent.tripId, "trip-akershus-1", "completed event includes tripId");
assert.strictEqual(completedEvent.currentLocation.placeId, "akershus_festning", "completed event includes currentLocation");
assert.strictEqual(completedEvent.previousLocation, null, "completed event includes previousLocation");
assert.strictEqual(completedEvent.completedAt, completedState.currentLocation.arrivedAt, "completed event includes completion timestamp");
assert.strictEqual(completedEvent.source, "CivicationTravelState", "completed event identifies its source");
assert.strictEqual(updatedEventCount, updatedEventsBeforeCompletion + 1, "completion dispatches civi:travelStateUpdated");
assert.strictEqual(updatedEvent.reason, "completeCurrentTravel", "completion state event includes reason");
assert.strictEqual(profileEventCount, 2, "completion dispatches updateProfile");

assert.deepStrictEqual([...new Set(localStorage.writes)], ["hg_civi_travel_v1"], "completion writes only hg_civi_travel_v1");
assert.deepStrictEqual(JSON.parse(localStorage.getItem("visited_places")), originalVisited, "completion leaves visited_places unchanged");
assert.deepStrictEqual(JSON.parse(localStorage.getItem("merits_by_category")), originalMerits, "completion leaves merits_by_category unchanged");
assert.deepStrictEqual(JSON.parse(localStorage.getItem("quiz_progress")), originalQuiz, "completion leaves quiz_progress unchanged");
assert.strictEqual(localStorage.getItem("hg_civi_calendar_v1"), JSON.stringify(originalCalendar), "completion leaves calendar storage unchanged");

localStorage.removeItem("hg_civi_travel_v1");
localStorage.writes.length = 0;
completedEvent = null;
const noOpState = travel.completeCurrentTravel();
assert.deepStrictEqual(noOpState, travel.getState(), "completion without a destination is a stable no-op");
assert.strictEqual(completedEvent, null, "no-op completion does not dispatch civi:travelCompleted");
assert.deepStrictEqual(localStorage.writes, [], "no-op completion does not write storage");

assert.strictEqual(adapter.writeVisitedPlaces, undefined, "writeVisitedPlaces does not exist");
assert.strictEqual(adapter.writeMeritsByCategory, undefined, "writeMeritsByCategory does not exist");
assert.strictEqual(adapter.writeQuizProgress, undefined, "writeQuizProgress does not exist");

console.log("CivicationTravelState checks passed.");

// Confirmed map trip: real canonical clock + phase bridge, not a mocked clock.
global.document = { readyState: "complete" };
vm.runInThisContext(read("js/Civication/core/civicationCalendar.js"));
vm.runInThisContext(read("js/Civication/systems/day/dayCalendarBridge.js"));
const cal = global.CivicationCalendar;
cal.setClock({dayIndex:7, currentMinutes:480, phase:"morning", shiftStartMinutes:480});
const station = {id:"jernbanetorget",name:"Jernbanetorget",lat:59.91094,lon:10.75034};
const museum = {id:"munch_museet",name:"MUNCH",lat:59.906106,lon:10.755350};
const library = {id:"deichman_bjorvika",name:"Deichman Bjørvika",lat:59.908689,lon:10.752129};
const park = {id:"vigelandsparken",name:"Vigelandsparken",lat:59.9269,lon:10.7003};
const ski = {id:"holmenkollen_nasjonalanlegg",name:"Holmenkollen",lat:59.965034,lon:10.671599};
localStorage.writes.length = 0;
const quote = travel.previewMapTravel(station);
assert.equal(quote.ok, true);
assert.equal(quote.arrivalMinute,530);
assert.equal(quote.distanceMeters,3748);
assert.equal(travel.previewMapTravel(library).durationMinutes,55);
assert.equal(travel.previewMapTravel(ski).durationMinutes,90);
assert.equal(travel.previewMapTravel({id:"missing",lat:null,lon:station.lon}).reason,"destination_coordinates");
assert.equal(travel.previewMapTravel({id:"bad",lat:0,lon:0}).reason,"destination_coordinates");
assert.deepEqual(localStorage.writes,[], "reading a quote costs no time and makes no writes");
const actual = travel.takeMapTravel(station,quote);
assert.equal(actual.ok,true);
assert.equal(actual.location.placeId,station.id);
assert.equal(actual.location.calendarMinute,530);
assert.equal(travel.getState().travelLog.length,1);
assert.equal(cal.getClock().currentMinutes,530);
assert.equal(cal.getPhase(),"morning");
assert.equal(travel.takeMapTravel(station,quote).reason,"already_here");
assert.equal(cal.getClock().currentMinutes,530);
assert.equal(travel.getState().travelLog.length,1);
assert.equal(cal.getClock().dayIndex,7);
for(const [k,value] of [["visited_places",originalVisited],["merits_by_category",originalMerits],["quiz_progress",originalQuiz]]) {
  assert.deepEqual(JSON.parse(localStorage.getItem(k)),value);
}
assert.deepEqual(travel.getCurrentLocation().mapCoordinates,{lat:station.lat,lon:station.lon});
assert.equal(travel.previewMapTravel(library).durationMinutes,5);
assert.equal(travel.previewMapTravel(library).distanceMeters,337);
assert.equal(travel.previewMapTravel(park).durationMinutes,56);
assert.equal(travel.previewMapTravel(park).reason,"phase");
assert.equal(travel.previewMapTravel(park).loading,true,"cross-phase travel waits for the progression controller");
const current = travel.getState();
const {mapCoordinates, ...legacyLocation} = current.currentLocation;
travel.setState({...current,currentLocation:legacyLocation});
assert.equal(travel.previewMapTravel(library).reason,"origin_coordinates");
global.CivicationHistoryGoPlaceLayer = {getCatalogPlace: id => id === station.id ? station : null};
assert.equal(travel.previewMapTravel(library).durationMinutes,5,"old saves use the exact public catalog place");
travel.setState(current);
assert.equal(travel.takeMapTravel({...library,lat:library.lat+0.00001},travel.previewMapTravel(library)).reason,"stale",
  "a changed route needs a fresh confirmation even if rounded arrival is still the same");
cal.setClock({phase:"lunch",currentMinutes:720});
const old = travel.previewMapTravel(museum);
cal.advanceByMinutes(5);
assert.equal(travel.takeMapTravel(museum,old).reason,"stale");
assert.equal(cal.getClock().currentMinutes,725);
const savedWrite = adapter.writeTravelState;
adapter.writeTravelState = () => false;
assert.equal(travel.takeMapTravel(museum,travel.previewMapTravel(museum)).reason,"storage");
adapter.writeTravelState = savedWrite;
assert.equal(cal.getClock().currentMinutes,725,"failed arrival rolls back its clock charge");
assert.equal(travel.getCurrentLocation().placeId,station.id);
cal.setClock({currentMinutes:895});
assert.equal(travel.previewMapTravel(library).arrivalMinute,900);
assert.equal(travel.previewMapTravel(library).reason,"phase","arrival on a phase anchor must go through ordinary day progression");
assert.equal(travel.takeMapTravel(library,travel.previewMapTravel(library)).reason,"phase");
assert.equal(cal.getClock().currentMinutes,895);
cal.setClock({dayIndex:8,currentMinutes:480,phase:"morning"});
assert.equal(travel.getCurrentLocation().placeId,travel.getMapHome().id,
  "a public place visited yesterday does not become an overnight stay");
assert.equal(travel.previewMapTravel(library).durationMinutes,55,"morning travel starts at home");
assert.equal(travel.previewMapTravel(library).fromId,travel.getMapHome().id);
assert.equal(travel.getState().currentLocation.dayIndex,7,"the recorded arrival is not rewritten");
assert.equal(travel.getState().travelLog.length,1,"a morning rollover is not another trip");
{
  const home = travel.getMapHome();
  assert.notEqual(home.id,"sagene","the home anchor is not the public History Go place");
  cal.setClock({ dayIndex:7, currentMinutes:1140, phase:"evening" });
  const walk = travel.previewMapTravel(home);
  assert.equal(walk.durationMinutes,50);
  assert.equal(travel.takeMapTravel(home,walk).ok,true);
  assert.equal(travel.getCurrentLocation().origin,"simulated_home");
  assert.equal(cal.getClock().currentMinutes,1190);
  assert.equal(travel.takeMapTravel(home,walk).reason,"already_here");
  cal.setClock({ dayIndex:8, currentMinutes:480, phase:"morning" });
  assert.equal(travel.previewMapTravel(library).durationMinutes,55);
  assert.equal(travel.previewMapTravel(library).fromId,home.id);
  assert.equal(travel.getState().travelLog.length,2);
  travel.setState(current);
}
cal.setClock({dayIndex:7,phase:"lunch",currentMinutes:895});
cal.setPhase("day_end");
assert.equal(travel.previewMapTravel(museum).reason,"phase");
assert.equal(cal.getClock().dayIndex,7);

// Reopening an inbox mail in the same phase MUST NOT undo a journey.
cal.setClock({ dayIndex: 7, phase: "lunch", currentMinutes: 735 });
localStorage.writes.length = 0;
assert.equal(cal.setPhase("lunch").currentMinutes, 735);
assert.deepEqual(localStorage.writes, [], "re-entering the same phase is read-only");
cal.setClock({ currentMinutes: 906 });
assert.equal(cal.setPhase("afternoon").currentMinutes, 906, "a late transition never rewinds the clock");
assert.equal(cal.setPhase("dinner").currentMinutes, 1020, "an early transition goes forward to its scheduled phase");
assert.equal(cal.getClock().dayIndex, 7);

// A free-morning suggestion is a read-only map preview, not leisure credit.
{
  cal.setClock({ dayIndex: 8, phase: "morning", currentMinutes: 490 });
  const home = travel.getMapHome();
  const places = [
    { id: "park_near", name: "Park A", lat: home.lat - 0.004, lon: home.lon },
    { id: "park_second", name: "Park B", lat: home.lat - 0.005, lon: home.lon },
    { id: "park_far", name: "Park C", lat: home.lat - 0.021, lon: home.lon },
    { id: "shop", name: "Butikk", lat: home.lat - 0.001, lon: home.lon }
  ];
  let free = true, canAdvance = true, job = null, meetingConflict = false;
  const scope = { CivicationCalendar: cal, CivicationTravelState: travel,
    CivicationState: { getActivePosition: () => job },
    CivicationDayProgression: { inspect: () => ({ canAdvance }) },
    CivicationCityMap: { get: id => id.startsWith("park_")
      ? { mapFunction: "urban_nature_place", buildingTypeId: "building_urban_hill_park" } : null },
    CivicationHistoryGoPlaceLayer: { getPlaces: () => places },
    CivicationPlayerMeetForecast: { leisureArrivalWarning: (_arrival, placeId) => meetingConflict && placeId === "park_near" }
  };
  const document = { readyState: "loading", addEventListener() {}, querySelector: selector => free && selector.includes("[data-civi-free-morning]") };
  vm.runInNewContext(read("js/Civication/systems/civicationSpatialDayBridge.js"), { window: scope, document });
  const bridge = scope.CivicationSpatialDayBridge;
  const names = () => bridge.morningWalkSuggestions().map(p => p.id).join(",");
  localStorage.writes.length = 0;
  assert.equal(names(), "park_near,park_second");
  assert.equal(bridge.morningWalkSuggestions()[0].travelMinutes, travel.previewMapTravel(places[0]).durationMinutes);
  assert.equal(bridge.outdoorActivityQuote("park_near"), null);
  meetingConflict = true;
  assert.equal(names(), "park_second");
  canAdvance = false;
  assert.equal(names(), "");
  canAdvance = true;
  job = { career_id: "employed_fixture" };
  assert.equal(names(), "");
  job = null;
  free = false;
  assert.equal(names(), "");
  free = true;
  assert.deepEqual(localStorage.writes, []);
  cal.setClock({ currentMinutes: 534 });
  assert.equal(names(), "", "a walk needs time to arrive before the ordinary phase boundary");
}

// Activity forecast uses the real calendar and travel policy, but never
// registers an activity, trip, appointment answer or calendar write.
{
  cal.setClock({ dayIndex: 8, phase: "lunch", currentMinutes: 730 });
  travel.setState({...travel.getState(),currentLocation:null}); // Separate, fresh home-origin forecast.
  // Synthetic coordinates intentionally give 15 minutes from the simulated home.
  const destination = { id:"deichman_bjorvika",name:"Deichman Bjørvika",lat:59.9299,lon:10.7516 };
  global.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>id===destination.id?destination:null};
  const activity = { id: "private_time_fixture", source_type: "daily_private_phase",
    phase_tag: "lunch", choices: [
      { id: "A", duration_minutes: 10 }, { id: "B", duration_minutes: 5 },
      { id: "C" }
    ] };
  const appointment = { id: "appointment_fixture", phase_tag: "lunch",
    spatial_appointment: { place_id: "deichman_bjorvika",
      place_name: "Deichman Bjørvika", deadline_minute: 750, day_index: 8 } };
  const rows = [{ status: "delivered", event: activity }, { status: "queued", event: appointment }];
  const scope = { CivicationCalendar: cal, CivicationTravelState: travel,
    CivicationNextActionSelector: { getCurrent: () => ({ id: activity.id, map_context: {} }) },
    CivicationDailyMailBuilder: { inspect: () => ({ runtime: { items: rows } }) } };
  const ctx = { window: scope, setTimeout: () => 0 };
  vm.runInNewContext(read("js/Civication/systems/civicationSpatialDayBridge.js"), ctx);
  const preview = choiceId => scope.CivicationSpatialDayBridge.previewActivityTime(activity.id, choiceId);
  localStorage.writes.length = 0;
  assert.equal(preview("A").end, 740);
  assert.equal(preview("A").appointment.travelMinutes, 15);
  assert.equal(preview("A").appointment.arrival, 755);
  assert.equal(preview("A").appointment.latestDeparture, 735);
  assert.equal(preview("A").appointment.conflict, true);
  assert.equal(preview("B").appointment.arrival, 750);
  assert.equal(preview("B").appointment.conflict, false);
  assert.equal(preview("C"), null);
  assert.equal(cal.getClock().currentMinutes, 730);
  assert.deepEqual(localStorage.writes, []);
  // A confirmed arrival at the meeting place eliminates the extra travel.
  cal.setClock({ currentMinutes: 715 });
  assert.equal(travel.takeMapTravel(destination, travel.previewMapTravel(destination)).ok, true);
  assert.equal(cal.getClock().currentMinutes, 730);
  localStorage.writes.length = 0;
  assert.equal(preview("A").appointment.travelMinutes, 0);
  assert.equal(preview("A").appointment.arrival, 740);
  assert.equal(preview("A").appointment.conflict, false);
  assert.deepEqual(localStorage.writes, []);
  // Resolved and previous-day appointments must not produce warnings.
  rows[1].status = "answered";
  assert.equal(preview("A").appointment, null);
  rows[1].status = "queued";
  appointment.spatial_appointment.day_index = 7;
  assert.equal(preview("A").appointment, null);
  appointment.spatial_appointment.day_index = 8;
  scope.CivicationTravelState = {};
  assert.equal(preview("A").appointment.travelMinutes, null);
  assert.equal(preview("A").appointment.latestDeparture, null);
  assert.deepEqual(localStorage.writes, []);

  // Read-only leisure suggestions from the same simulated arrival.
  // Coordinates are test fixtures, not production locations.
  scope.CivicationTravelState = travel;
  scope.CivicationHistoryGoPlaceLayer = { getPlaces: () => [
    { ...destination, name:"Bibliotek",category:"litteratur" },
    { id:"park_fixture",name:"Park",category:"natur",lat:59.9219,lon:10.7516 },
    { id:"museum_fixture",name:"Museum",category:"kunst",lat:59.9210,lon:10.7516 },
    { id: "remote_fixture", name: "Museum langt unna", category: "kunst", lat: 60.1, lon: 10.75 },
    { id:"shop_fixture",name:"Butikk",category:"naeringsliv",lat:59.9298,lon:10.7516 },
    { id: "unknown_fixture", name: "Ukjent sted", category: "natur", lat: null, lon: null }
  ] };
  global.CivicationHistoryGoPlaceLayer=scope.CivicationHistoryGoPlaceLayer;
  const leisure = () => scope.CivicationSpatialDayBridge.nearbyLeisurePlaces();
  assert.equal(leisure().length, 0, "an unresolved appointment in the same phase holds suggestions back");
  rows[1].status = "answered";
  assert.equal(leisure().map(p => p.id).join(","), "deichman_bjorvika,park_fixture,museum_fixture");
  assert.equal(leisure()[0].travelMinutes, 0);
  assert.equal(leisure()[1].travelMinutes, 15);
  assert.equal(leisure()[1].phaseMinutesAfterTravel, 155);
  assert.deepEqual(localStorage.writes, [], "reading leisure choices does not change the clock or place");
  cal.setClock({ currentMinutes: 880 });
  assert.equal(leisure().map(p => p.id).join(","), "deichman_bjorvika");
  cal.setClock({ currentMinutes: 890 });
  assert.equal(leisure().length, 0, "too little time left in the current phase");
  // A concrete outdoor activity uses one calendar write, only after arrival.
  const bridge = scope.CivicationSpatialDayBridge;
  cal.setClock({ currentMinutes: 730, dailyFlags: {} });
  assert.equal(bridge.outdoorActivityQuote("park_fixture"), null, "not yet arrived at the park");
  const quote = bridge.outdoorActivityQuote("deichman_bjorvika");
  assert.equal(quote.duration, 15);
  assert.equal(quote.costNok, 0);
  rows[1].status = "queued";
  assert.equal(bridge.completeOutdoorActivity(quote).ok, false, "a pending appointment invalidates the offer");
  rows[1].status = "answered";
  localStorage.writes.length = 0;
  const result = bridge.completeOutdoorActivity(quote);
  assert.equal(result.ok, true);
  assert.equal(cal.getClock().currentMinutes, 745);
  assert.equal(cal.getClock().phase, "lunch");
  assert.equal(cal.getClock().dayIndex, 8);
  assert.equal(cal.getClock().dailyFlags[quote.key].endMinute, 745);
  assert.equal(bridge.outdoorActivityQuote("deichman_bjorvika").completed, true);
  assert.equal(bridge.completeOutdoorActivity(quote).ok, false);
  assert.equal(cal.getClock().currentMinutes, 745);
  assert.deepEqual(localStorage.writes, ["hg_civi_calendar_v1"]);
  // Park walks need a curated park type and a separate confirmed arrival.
  scope.CivicationCityMap = { get: id => id === "park_fixture"
    ? { buildingTypeId: "building_urban_hill_park", mapFunction: "urban_nature_place" }
    : null };
  assert.equal(bridge.outdoorActivityQuote("deichman_bjorvika", "park_walk"), null);
  assert.equal(bridge.outdoorActivityQuote("park_fixture", "park_walk"), null);
  const park = scope.CivicationHistoryGoPlaceLayer.getPlaces().find(p=>p.id==="park_fixture");
  assert.equal(travel.takeMapTravel(park, travel.previewMapTravel(park)).ok, true);
  const walk = bridge.outdoorActivityQuote("park_fixture", "park_walk");
  assert.equal(walk.duration, 30);
  assert.equal(walk.costNok, 0);
  assert.equal(walk.start, 760);
  assert.equal(walk.end, 790);
  localStorage.writes.length = 0;
  assert.equal(bridge.completeOutdoorActivity(walk).ok, true);
  assert.equal(cal.getClock().currentMinutes, 790);
  assert.equal(cal.getClock().dailyFlags[walk.key].kind, "park_walk");
  assert.equal(bridge.completeOutdoorActivity(walk).ok, false);
  assert.equal(bridge.outdoorActivityQuote("park_fixture", "park_walk").completed, true);
  assert.deepEqual(localStorage.writes, ["hg_civi_calendar_v1"]);
  cal.setClock({ currentMinutes: 875 });
  assert.equal(bridge.outdoorActivityQuote("park_fixture", "park_walk"), null, "not enough phase time");
  // Library reading and project time are simulated; a historic library
  // building is not an active library, and category alone is insufficient.
  scope.CivicationCityMap = { get: id => id === "deichman_bjorvika"
    ? { buildingTypeId: "building_public_library_knowledge_house", mapFunction: "learning_and_reflection_place" }
    : id === "park_fixture" ? { buildingTypeId: "building_historic_library_building", mapFunction: "historic_memory_place" }
    : null };
  cal.setClock({ currentMinutes: 790 });
  assert.equal(bridge.outdoorActivityQuote("park_fixture", "library_read"), null);
  assert.equal(bridge.outdoorActivityQuote("deichman_bjorvika", "library_read"), null);
  assert.equal(travel.takeMapTravel(destination, travel.previewMapTravel(destination)).ok, true);
  const reading = bridge.outdoorActivityQuote("deichman_bjorvika", "library_read");
  assert.equal(reading.duration, 30);
  assert.equal(reading.costNok, 0);
  assert.equal(reading.end, 835);
  localStorage.writes.length = 0;
  assert.equal(bridge.completeOutdoorActivity(reading).ok, true);
  assert.equal(bridge.completeOutdoorActivity(reading).ok, false);
  assert.equal(cal.getClock().dailyFlags[reading.key].kind, "library_read");
  const project = bridge.outdoorActivityQuote("deichman_bjorvika", "library_project");
  assert.equal(project.duration, 45);
  assert.equal(project.end, 880);
  assert.equal(bridge.completeOutdoorActivity(project).ok, true);
  assert.equal(cal.getClock().currentMinutes, 880);
  assert.equal(cal.getClock().dailyFlags[project.key].kind, "library_project");
  assert.deepEqual(localStorage.writes, ["hg_civi_calendar_v1", "hg_civi_calendar_v1"]);
  assert.equal(bridge.outdoorActivityQuote("deichman_bjorvika", "library_read"), null);
  cal.setClock({ dayIndex: 9, currentMinutes: 730 });
  assert.equal(travel.getCurrentLocation().placeId,travel.getMapHome().id);
  assert.ok(!leisure().some(row => row.id === "deichman_bjorvika" && row.travelMinutes === 0),
    "yesterday's library visit does not grant free travel today");

  // MUNCH pilot: the canonical simulated date controls the free evening,
  // not the computer clock or a claimed real-world ticket.
  const museumPlace = { id: "munch_museet", name: "MUNCH", category: "kunst", lat: 59.906106, lon: 10.755350 };
  function arriveMuseumEarlier(){
    travel.setState({...travel.getState(),currentLocation:null}); // Independent museum-date scenario.
    cal.setClock({phase:"lunch",currentMinutes:780});
    const q=travel.previewMapTravel(museumPlace);
    assert.equal(q.ok,true);
    assert.equal(q.durationMinutes>15,true);
    assert.equal(travel.takeMapTravel(museumPlace,q).ok,true);
    assert.equal(cal.getClock().currentMinutes,780+q.durationMinutes);
    cal.setClock({phase:"evening",currentMinutes:1155});
  }
  scope.CivicationHistoryGoPlaceLayer = { getPlaces: () => [museumPlace] };
  scope.CivicationCityMap = { get: id => id === museumPlace.id
    ? { buildingTypeId: "building_highrise_art_museum", mapFunction: "cultural_landmark_place" } : null };
  cal.setClock({ startDateISO: "2026-01-01", dayIndex: 35, phase: "evening", currentMinutes: 1140, dailyFlags: {} });
  assert.equal(cal.getGameDate(35), "2026-02-04");
  assert.equal(bridge.outdoorActivityQuote(museumPlace.id, "museum_munch_free"), null);
  arriveMuseumEarlier();
  const museumVisit = bridge.outdoorActivityQuote(museumPlace.id, "museum_munch_free");
  assert.equal(museumVisit.duration, 60);
  assert.equal(museumVisit.costNok, 0);
  assert.equal(museumVisit.end, 1215);
  localStorage.writes.length = 0;
  assert.equal(bridge.completeOutdoorActivity(museumVisit).ok, true);
  assert.equal(cal.getClock().currentMinutes, 1215);
  assert.equal(bridge.completeOutdoorActivity(museumVisit).ok, false);
  assert.deepEqual(localStorage.writes, ["hg_civi_calendar_v1"]);
  cal.setClock({ dayIndex: 36, currentMinutes: 1140, dailyFlags: {} });
  arriveMuseumEarlier();
  assert.equal(bridge.outdoorActivityQuote(museumPlace.id, "museum_munch_free"), null, "Thursday");
  cal.setClock({ dayIndex: 182, currentMinutes: 1140, dailyFlags: {} });
  assert.equal(cal.getGameDate(182), "2026-07-01");
  arriveMuseumEarlier();
  assert.equal(bridge.outdoorActivityQuote(museumPlace.id, "museum_munch_free"), null, "July excluded");

  // Training alternatives share a daily completion marker; a stadium or
  // a museum is not automatically a place to train.
  const field = { id: "field_fixture", name: "Idrettspark", category: "sport", lat: 59.9299, lon: 10.7516 };
  scope.CivicationHistoryGoPlaceLayer = { getPlaces: () => [museumPlace, field] };
  scope.CivicationCityMap = { get: id => id === field.id
    ? { buildingTypeId: "building_district_sports_park", mapFunction: "sport_memory_place" }
    : null };
  travel.setState({...travel.getState(),currentLocation:null}); // Independent training scenario.
  cal.setClock({ dayIndex: 183, phase: "afternoon", currentMinutes: 900, dailyFlags: {} });
  assert.equal(bridge.outdoorActivityQuote(field.id, "training_light"), null);
  assert.equal(travel.takeMapTravel(field, travel.previewMapTravel(field)).ok, true);
  assert.equal(bridge.outdoorActivityQuote(museumPlace.id, "training_light"), null);
  assert.equal(bridge.outdoorActivityQuote(field.id,"recovery_break"),null);
  const light = bridge.outdoorActivityQuote(field.id, "training_light");
  const endurance = bridge.outdoorActivityQuote(field.id, "training_endurance");
  assert.equal(light.duration, 20);
  assert.equal(endurance.duration, 40);
  localStorage.writes.length = 0;
  assert.equal(bridge.completeOutdoorActivity(light).ok, true);
  assert.equal(cal.getClock().currentMinutes, 935);
  assert.equal(cal.getClock().dailyFlags.civi_leisure_training_day.kind, "training_light");
  assert.equal(bridge.outdoorActivityQuote(field.id, "training_endurance").completed, true);
  assert.equal(bridge.completeOutdoorActivity(endurance).ok, false);
  assert.deepEqual(localStorage.writes, ["hg_civi_calendar_v1"]);
  const rest=bridge.outdoorActivityQuote(field.id,"recovery_break");
  assert.equal(rest.duration,15);
  assert.equal(rest.costNok,0);
  assert.equal(bridge.completeOutdoorActivity(rest).ok,true);
  assert.equal(cal.getClock().currentMinutes,950);
  assert.equal(bridge.completeOutdoorActivity(rest).ok,false);
  assert.equal(bridge.outdoorActivityQuote(field.id,"recovery_break").completed,true);
  assert.equal(bridge.leisureSummary().recoveryMinutes,15);
  cal.setClock({ dayIndex: 184, phase:"lunch", currentMinutes: 740, dailyFlags: {} });
  const returnToField = travel.previewMapTravel(field);
  assert.equal(returnToField.fromId,travel.getMapHome().id);
  assert.equal(travel.takeMapTravel(field,returnToField).ok,true);
  const second = bridge.outdoorActivityQuote(field.id, "training_endurance");
  assert.equal(second.completed, false);
  assert.equal(second.end, returnToField.arrivalMinute + 40);
  assert.equal(bridge.completeOutdoorActivity(second).ok, true);
  assert.equal(cal.getClock().dailyFlags.civi_leisure_training_day.duration, 40);
}

// Shared walk: actual clock, travel, mail and invitation modules;
// fixture only for the already-resolved city model.
(async function testSharedWalk() {
  for (const file of [
    "js/Civication/systems/civicationFriendsEngine.js",
    "js/Civication/systems/civicationRelationshipEngine.js",
    "js/Civication/systems/civicationFriendMessages.js",
    "js/Civication/systems/civicationMailEngine.js"
  ]) vm.runInThisContext(read(file));
  const reloadBridge=()=>vm.runInNewContext(read("js/Civication/systems/civicationSpatialDayBridge.js"),
    {window:global,setTimeout:()=>0});
  reloadBridge();
  const engine=window.CivicationFriendsEngine, messages=window.CivicationFriendMessages;
  const mail=()=>window.CivicationMailEngine, bridge=()=>window.CivicationSpatialDayBridge;
  const park={id:"shared_park_fixture",name:"Byparken",category:"by",lat:59.9299,lon:10.7516};
  const loc={id:"place:"+park.id,sourcePlaceId:park.id,socialPlaceType:"park_public_space",label:park.name};
  const friends=JSON.parse(read("data/Civication/map/friends.json")).friends;
  const mariam=friends.find(f=>f.id==="friend_demo_01");
  const original=JSON.parse(read("data/Civication/map/friendPhaseSnapshots.json")).friendPhaseSnapshots
    .find(f=>f.friendId===mariam.id).snapshots.leisure;
  const rows=[];
  window.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:rows}})};
  window.CivicationNextActionSelector={getCurrent:()=>null};
  window.CivicationHistoryGoPlaceLayer={getPlaces:()=>[park]};
  window.CivicationCityMap={get:id=>id===park.id?{buildingTypeId:"building_urban_hill_park",mapFunction:"urban_nature_place"}:null};
  let friend=mariam, presence={...original,locationId:loc.id,source:"snapshot"};
  engine.getCityModel=async()=>({dayIndex:cal.getClock().dayIndex,phase:cal.getPhase(),snapshotPhase:"leisure",
    friends:[{friend,presence}],locations:[loc],activeLocationIds:[loc.id]});
  function begin(day,person=mariam,availability="open_to_contact",start=930,kind="park_walk") {
    travel.setState({...travel.getState(),currentLocation:null}); // Independent invitation starts at home.
    friend=person;
    presence={...original,source:"snapshot",locationId:loc.id,socialAvailability:availability};
    cal.setClock({dayIndex:day,phase:"afternoon",currentMinutes:900,dailyFlags:{}});
    assert.equal(travel.takeMapTravel(park,travel.previewMapTravel(park)).ok,true);
    const action=engine.handleFriendAction("invite",friend.id,{friend,snapshot:presence,phase:"leisure",locations:[loc]});
    const proposal={kind,placeId:park.id,placeName:park.name,dayIndex:day,phase:"afternoon",startMinute:start,endMinute:start+30};
    const invite=messages.registerWalkInvitation(action,proposal);
    assert.equal(invite.ok,true);
    assert.equal(messages.registerWalkInvitation(action,proposal).ok,false);
    assert.equal(cal.getClock().currentMinutes,915);
    assert.equal(mail().getAcceptedWalkAppointments(day).length,0);
    return invite.event.id;
  }
  const id=begin(185);
  assert.equal(mail().getMail(id).event.activityProposal.status,"proposed");
  const reply=await messages.simulateWalkInvitationResponse(id);
  assert.equal(reply.ok,true);
  assert.equal(reply.proposal.status,"accepted");
  assert.equal(cal.getClock().currentMinutes,915);
  assert.equal(bridge().acceptedSocialWalks()[0].timeState,"upcoming");
  assert.equal(bridge().homeWalkConflict(travel.getMapHome().id,15).title, "avtalen med Mariam Holt");
  assert.equal(cal.getClock().currentMinutes,915,"checking the return plus onward route is read-only");
  const privateChoice={id:"private_choice_fixture",source_type:"daily_private_phase",phase_tag:"afternoon",
    choices:[{id:"long",duration_minutes:20},{id:"short",duration_minutes:10}]};
  rows.push({status:"delivered",event:privateChoice});
  window.CivicationNextActionSelector={getCurrent:()=>({id:privateChoice.id,map_context:{}})};
  assert.equal(bridge().previewActivityTime(privateChoice.id,"long").appointment.conflict,true);
  assert.equal(bridge().previewActivityTime(privateChoice.id,"short").appointment.conflict,false);
  assert.equal(bridge().previewActivityTime(privateChoice.id,"long").appointment.deadline,930);
  rows.length=0;
  window.CivicationNextActionSelector={getCurrent:()=>null};
  assert.equal(bridge().outdoorActivityQuote(park.id,"park_walk"),null);
  assert.equal(bridge().socialWalkAction(id,"complete").ok,false);
  localStorage.writes.length=0;
  assert.equal(bridge().socialWalkAction(id,"wait").ok,true);
  assert.equal(cal.getClock().currentMinutes,930);
  assert.equal(bridge().acceptedSocialWalks()[0].timeState,"current");
  assert.equal(bridge().socialWalkAction(id,"complete").ok,true);
  assert.equal(cal.getClock().currentMinutes,960);
  assert.equal(bridge().acceptedSocialWalks()[0].completed,true);
  assert.equal(bridge().socialWalkAction(id,"complete").ok,false);
  assert.deepEqual(localStorage.writes,["hg_civi_calendar_v1","hg_civi_calendar_v1","civi.socialRelationships.v1"]);
  assert.equal(messages.getSocialRelationship(mariam.id).relationshipLevel,2);
  assert.equal(messages.getSocialRelationship(mariam.id).familiarity,1);
  assert.equal(messages.getSocialRelationship(mariam.id).socialHistory.length,1);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_walk").length,1);
  vm.runInThisContext(read("js/Civication/systems/civicationMailEngine.js"));
  reloadBridge();
  assert.equal(bridge().acceptedSocialWalks()[0].completed,true);
  assert.equal(bridge().socialWalkAction(id,"complete").ok,false);
  localStorage.writes.length=0;
  assert.equal(bridge().reconcileLeisureRelationships()[0].alreadyApplied,true);
  assert.deepEqual(localStorage.writes,[]);
  // Calendar's actual next-day transition must preserve receipts.
  cal.resetForNewDay();
  assert.equal(cal.getClock().dayIndex,186);
  assert.equal(Object.keys(cal.getClock().dailyFlags).length,0);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_walk").length,1);
  assert.equal(bridge().leisureSummary().sharedWalks,1);
  // Different profile with deliberately simulated park snapshot.
  const counter=begin(186,friends.find(f=>f.id==="friend_demo_02"));
  const counterReply=await messages.simulateWalkInvitationResponse(counter);
  assert.equal(counterReply.ok,true);
  assert.equal(counterReply.proposal.status,"counterproposed");
  assert.equal(counterReply.proposal.counterStartMinute,945);
  assert.equal(mail().getAcceptedWalkAppointments(186).length,0);
  assert.equal(mail().respondToWalkCounterproposal(counter,true).ok,true);
  assert.equal(mail().getAcceptedWalkAppointments(186)[0].startMinute,945);
  assert.equal(mail().respondToWalkCounterproposal(counter,true).ok,false);
  assert.equal(cal.getClock().currentMinutes,915);
  const declined=begin(187,friends.find(f=>f.id==="friend_demo_04"));
  assert.equal((await messages.simulateWalkInvitationResponse(declined)).proposal.status,"declined");
  assert.equal(mail().getAcceptedWalkAppointments(187).length,0);
  const noReply=begin(188,mariam,"busy");
  assert.equal((await messages.simulateWalkInvitationResponse(noReply)).reason,"no_simulated_response");
  assert.equal(mail().getMail(noReply).event.activityProposal.status,"proposed");
  cal.setClock({currentMinutes:930});
  assert.equal((await messages.simulateWalkInvitationResponse(noReply)).proposal.status,"expired");
  const blocked=begin(189);
  rows.push({status:"queued",event:{id:"other_appointment_fixture",phase_tag:"afternoon",
    spatial_appointment:{place_id:"other_place",place_name:"Annet sted",day_index:189,deadline_minute:940}}});
  assert.equal((await messages.simulateWalkInvitationResponse(blocked)).reason,"schedule_conflict");
  assert.equal(mail().getAcceptedWalkAppointments(189).length,0);
  rows.length=0;
  assert.equal((await messages.simulateWalkInvitationResponse(blocked)).ok,true);
  cal.setClock({currentMinutes:931});
  assert.equal(bridge().socialWalkAction(blocked,"complete").ok,false);
  assert.equal(bridge().acceptedSocialWalks()[0].timeState,"elapsed");
  assert.equal(messages.getSocialRelationship(mariam.id).familiarity,1,"missed walk is not rewarded");
  // The second completed meeting is durable even if the relationship
  // store fails. Reconciliation on a later render must apply it once.
  const secondId=begin(190);
  assert.equal((await messages.simulateWalkInvitationResponse(secondId)).ok,true);
  assert.equal(bridge().socialWalkAction(secondId,"wait").ok,true);
  const realWrite=localStorage.setItem;
  localStorage.setItem=function(key,value){
    if(key==="civi.socialRelationships.v1")throw Error("fixture storage error");
    return realWrite.call(this,key,value);
  };
  assert.equal(bridge().socialWalkAction(secondId,"complete").ok,true);
  assert.equal(cal.getClock().currentMinutes,960);
  assert.equal(messages.getSocialRelationship(mariam.id).familiarity,1);
  localStorage.setItem=realWrite;
  cal.resetForNewDay();
  assert.equal(bridge().reconcileLeisureRelationships().length,2);
  assert.equal(messages.getSocialRelationship(mariam.id).familiarity,2);
  bridge().reconcileLeisureRelationships();
  assert.equal(messages.getSocialRelationship(mariam.id).familiarity,2);
  const thirdId=begin(191);
  assert.equal((await messages.simulateWalkInvitationResponse(thirdId)).ok,true);
  assert.equal(bridge().socialWalkAction(thirdId,"wait").ok,true);
  assert.equal(bridge().socialWalkAction(thirdId,"complete").ok,true);
  const relationship=messages.getSocialRelationship(mariam.id);
  assert.equal(relationship.relationshipLevel,3);
  assert.equal(relationship.familiarity,3);
  assert.equal(relationship.trust,0);
  assert.equal(relationship.socialHistory.filter(h=>h.actionId==="shared_walk").length,3);
  assert.equal(bridge().leisureSummary().sharedWalks,3);
  assert.equal(bridge().leisureSummary().movementMinutes,90);
  assert.equal(bridge().leisureSummary().movementDays,3);
  assert.equal(bridge().leisureSummary(200).sharedWalks,0);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_walk").length,3);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind.startsWith("training_")).length,2);
  assert.equal(bridge().leisureSummary(184).trainingMinutes,60);
  assert.equal(bridge().leisureSummary(184).trainingDays,2);
  assert.equal(bridge().leisureSummary(184).recoveryMinutes,15);
  assert.equal(bridge().leisureSummary(184).recoveryDays,1);
  assert.equal(messages.getSocialRelationship(friends.find(f=>f.id==="friend_demo_02").id),null);
  // A preferred activity still needs an available time slot.
  const late=begin(192,mariam,"open_to_contact",975);
  const noWindow=await messages.simulateWalkInvitationResponse(late);
  assert.equal(noWindow.ok,true);
  assert.equal(noWindow.proposal.status,"declined");
  assert.match(noWindow.responseText,/ikke nok ledig tid/);
  assert.equal(mail().getAcceptedWalkAppointments(192).length,0);
  const sara=begin(193,friends.find(f=>f.id==="friend_demo_03"),"open_to_contact",930);
  const saraReply=await messages.simulateWalkInvitationResponse(sara);
  assert.equal(saraReply.proposal.status,"counterproposed");
  assert.equal(saraReply.proposal.counterStartMinute,960);
  assert.equal(mail().respondToWalkCounterproposal(sara,false).ok,true);
  assert.equal(mail().getAcceptedWalkAppointments(193).length,0);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_walk").length,3);
  const recent=bridge().getLeisureHistoryPage();
  const full=bridge().getLeisureHistoryPage(100);
  assert.equal(recent.items.length,5);
  assert.equal(recent.hasMore,true);
  assert.equal(recent.total,full.items.length);
  assert.equal(full.hasMore,false);
  assert.equal(full.items[0].dayIndex,191);
  assert.equal(full.items.every((r,i)=>i===0 || r.dayIndex<=full.items[i-1].dayIndex),true);
  assert.equal(bridge().getLeisureHistoryPage(-1).items.length,5);
  // The same appointment lifecycle supports two additional activity
  // kinds, with curated place types and character-specific preferences.
  assert.equal(bridge().socialActivityPlaceAllowed("park_training",park.id),false);
  assert.equal(bridge().socialActivityPlaceAllowed("park_art",park.id),false);
  window.CivicationCityMap={get:id=>id===park.id?{buildingTypeId:"building_urban_hill_park",mapFunction:"urban_nature_place",phaseTypes:["outdoor_training"]}:null};
  assert.equal(bridge().socialActivityPlaceAllowed("park_training",park.id),true);
  const trainingId=begin(194,mariam,"open_to_contact",930,"park_training");
  assert.equal(mail().getMail(trainingId).event.activityProposal.kind,"park_training");
  const trainingReply=await messages.simulateWalkInvitationResponse(trainingId);
  assert.equal(trainingReply.proposal.status,"counterproposed");
  assert.equal(trainingReply.proposal.counterStartMinute,945);
  assert.equal(mail().respondToWalkCounterproposal(trainingId,true).ok,true);
  assert.equal(bridge().outdoorActivityQuote(park.id,"training_light"),null);
  assert.equal(bridge().socialWalkAction(trainingId,"wait").ok,true);
  assert.equal(bridge().socialWalkAction(trainingId,"complete").ok,true);
  assert.equal(cal.getClock().currentMinutes,975);
  assert.equal(bridge().socialWalkAction(trainingId,"complete").ok,false);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_training").length,1);
  assert.equal(bridge().leisureSummary(194).trainingMinutes,30);
  assert.equal(bridge().outdoorActivityQuote(park.id,"training_light").completed,true);
  assert.equal(bridge().outdoorActivityQuote(park.id,"recovery_break").duration,15);
  assert.equal(messages.getSocialRelationship(mariam.id).familiarity,4);
  window.CivicationCityMap={get:id=>id===park.id?{buildingTypeId:"building_axial_sculpture_park",mapFunction:"urban_nature_place"}:null};
  assert.equal(bridge().socialActivityPlaceAllowed("park_art",park.id),true);
  assert.equal(bridge().socialActivityPlaceAllowed("park_training",park.id),false);
  const artId=begin(195,mariam,"open_to_contact",930,"park_art");
  assert.equal(mail().getMail(artId).event.activityProposal.kind,"park_art");
  assert.equal((await messages.simulateWalkInvitationResponse(artId)).proposal.status,"accepted");
  assert.equal(bridge().socialWalkAction(artId,"wait").ok,true);
  assert.equal(bridge().socialWalkAction(artId,"complete").ok,true);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_art").length,1);
  assert.equal(messages.getSocialRelationship(mariam.id).familiarity,5);
  assert.equal(messages.getSocialRelationship(mariam.id).relationshipLevel,3);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_walk").length,3);
  assert.equal(bridge().getLeisureHistoryPage().items[0].kind,"shared_art");
  cal.resetForNewDay();
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_training"||r.kind==="shared_art").length,2);
  assert.equal(bridge().reconcileLeisureRelationships().every(r=>r.alreadyApplied),true);
  // Verify the actual catalog entries and authored snapshots, not just
  // the synthetic park fixture used to exercise the lifecycle.
  vm.runInThisContext(read("js/Civication/systems/CivicationSocialPlaceResolver.js"));
  const resolver=window.CivicationSocialPlaceResolver;
  const realParks=["st_hanshaugen_park","vigelandsparken"].map(id=>{
    const raw=JSON.parse(read("data/places/by/oslo/places/"+id+".json"));
    return Array.isArray(raw)?raw[0]:raw.places?.[0]||raw;
  });
  const socialPlaces=realParks.map(resolver.buildSocialPlaceFromPlace);
  assert.equal(socialPlaces.every(p=>p?.socialPlaceType==="park_public_space"),true);
  const rawLocations=JSON.parse(read("data/Civication/map/phaseLocations.json"));
  const locations=resolver.mergeSocialPlacesIntoLocations(rawLocations.locations||rawLocations.phaseLocations||[],socialPlaces);
  const snapshots=JSON.parse(read("data/Civication/map/friendPhaseSnapshots.json")).friendPhaseSnapshots;
  const actual=engine.friendSnapshotRows(friends,"leisure",snapshots,1,{locations,socialPlaces});
  assert.equal(actual.find(r=>r.friend.id===mariam.id).presence.locationId,"place:vigelandsparken");
  assert.equal(actual.find(r=>r.friend.id==="friend_demo_02").presence.locationId,"place:st_hanshaugen_park");
  assert.equal(actual.slice(0,2).every(r=>r.presence.source==="snapshot"&&engine.isOpenToContact(r.presence)),true);
  assert.equal(engine.activeLocations(locations,"afternoon").filter(x=>socialPlaces.some(p=>p.locationId===x.id)).length,2);
  // Actual authored restaurant and friend profile, real invitation and
  // calendar modules. Menu response and NOK wallet are explicit fixtures.
  const venue=JSON.parse(read("data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_02/cafe_engebret.json"));
  const diningLoc=resolver.buildSocialPlaceFromPlace(venue);
  assert.equal(diningLoc.socialPlaceType,"hospitality_food");
  assert.equal(diningLoc.id,"place:cafe_engebret");
  const diningLocations=resolver.mergeSocialPlacesIntoLocations(locations,[diningLoc]);
  const diningSocial=[...socialPlaces,diningLoc];
  const oda=friends.find(f=>f.id==="friend_demo_04");
  const diningRows=engine.friendSnapshotRows(friends,"evening",snapshots,196,{locations:diningLocations,socialPlaces:diningSocial});
  const odaRow=diningRows.find(r=>r.friend.id===oda.id);
  assert.equal(odaRow.presence.locationId,diningLoc.id);
  assert.equal(odaRow.presence.source,"snapshot");
  assert.equal(engine.isOpenToContact(odaRow.presence),true);
  assert.equal(engine.getSocialEncountersForLocation("evening",diningLoc.id,{friends,snapshots,locations:diningLocations,socialPlaces:diningSocial,dayIndex:196}).some(e=>e.friendId===oda.id),true);
  window.CivicationHistoryGoPlaceLayer={getPlaces:()=>[venue]};
  engine.getCityModel=async()=>({dayIndex:cal.getClock().dayIndex,phase:cal.getPhase(),snapshotPhase:"evening",
    friends:engine.friendSnapshotRows(friends,"evening",snapshots,cal.getClock().dayIndex,{locations:diningLocations,socialPlaces:diningSocial}),
    locations:diningLocations,socialPlaces:diningSocial,activeLocationIds:engine.activeLocations(diningLocations,cal.getPhase()).map(x=>x.id)});
  vm.runInThisContext(read("js/Civication/systems/civicationMealPlan.js"));
  vm.runInThisContext(read("js/Civication/core/civicationNokBudget.js"));
  const mealPlan=window.CivicationMealPlan;
  let diningWallet={balance:240,nok_v1:{active:true,version:1,restaurantPurchases:[]}},debits=0;
  window.CivicationState={getWallet:()=>JSON.parse(JSON.stringify(diningWallet)),
    updateWallet:w=>{debits++;diningWallet=JSON.parse(JSON.stringify(w));}};
  cal.setClock({dayIndex:196,phase:"lunch",currentMinutes:780,dailyFlags:{}});
  const diningTrip=travel.previewMapTravel(venue);
  assert.equal(diningTrip.ok,true);
  assert.equal(diningTrip.durationMinutes>15,true);
  assert.equal(travel.takeMapTravel(venue,diningTrip).ok,true);
  assert.equal(cal.getClock().currentMinutes,780+diningTrip.durationMinutes);
  cal.setClock({phase:"evening",currentMinutes:1155});
  const now=Date.now();
  const menu={restaurant:{id:"fixture-db-id",slug:"engebret-cafe-oslo",name:"Engebret Café",city:"Oslo",
    address:"Bankplassen 1, 0151 Oslo",latitude:59.9089512,longitude:10.742127100000062},
    dish:{name:"Fixture servering",currency:"NOK",priceMinor:4900,priceKind:"exact"},match:{type:"exact"},
    menu:{sourceUrl:"https://www.engebret-cafe.no/menymenu",observedAt:new Date(now-7200000).toISOString(),
      lastCheckedAt:new Date(now-3600000).toISOString(),freshUntil:new Date(now+7200000).toISOString()}};
  assert.equal(mealPlan.prepareDiningSelection(menu).ok,true);
  const choice=mealPlan.getDiningSelection(venue.id);
  assert.equal(choice.quote.amountMinor,4900);
  const diningAction=engine.handleFriendAction("invite",oda.id,{friend:oda,snapshot:odaRow.presence,phase:"evening",locations:diningLocations});
  const diningProposal={kind:"restaurant_visit",placeId:venue.id,placeName:venue.name,
    dayIndex:196,phase:"evening",startMinute:1170,endMinute:1200,diningRow:choice.row,
    restaurantId:choice.quote.restaurantId,dishName:choice.quote.dishName,amountMinor:choice.quote.amountMinor};
  const diningInvite=messages.registerWalkInvitation(diningAction,diningProposal);
  assert.equal(diningInvite.ok,true);
  assert.equal(mail().getWalkInvitations(196)[0].amountMinor,4900);
  assert.equal(messages.registerWalkInvitation(diningAction,diningProposal).ok,false);
  assert.equal(debits,0);
  assert.equal((await messages.simulateWalkInvitationResponse(diningInvite.event.id)).proposal.status,"accepted");
  assert.equal(mail().getAcceptedWalkAppointments(196)[0].kind,"restaurant_visit");
  assert.equal(debits,0);
  assert.equal(bridge().socialWalkAction(diningInvite.event.id,"wait").ok,true);
  assert.equal(cal.getClock().currentMinutes,1170);
  assert.equal(debits,0);
  assert.equal(bridge().socialWalkAction(diningInvite.event.id,"complete").ok,true);
  assert.equal(cal.getClock().currentMinutes,1200);
  assert.equal(diningWallet.balance,191);
  assert.equal(debits,1);
  assert.equal(bridge().acceptedSocialWalks()[0].completed,true);
  assert.equal(bridge().socialWalkAction(diningInvite.event.id,"complete").ok,false);
  assert.equal(debits,1);
  assert.equal(bridge().getLeisureHistoryPage().items[0].kind,"shared_dining");
  assert.equal(bridge().getLeisureHistoryPage().items[0].costNok,49);
  assert.equal(messages.getSocialRelationship(oda.id).familiarity,1);
  assert.equal(window.CivicationNokBudget.monthlyCashFlow(diningWallet,cal.getGameDate(196).slice(0,7)).restaurantCents,4900);
  cal.resetForNewDay();
  assert.equal(bridge().reconcileDiningPayments().applied,0);
  assert.equal(bridge().getLeisureHistory().filter(r=>r.kind==="shared_dining").length,1);
  assert.equal(messages.getSocialRelationship(oda.id).familiarity,1);
  console.log("Civication shared activity and paid restaurant checks passed.");
})().then(testCrossPhaseWalks).catch(error=>{console.error(error);process.exitCode=1;});

// The real progression controller must re-evaluate the queue at each
// boundary. Only the contents of the test player's inbox are fixtures.
async function testCrossPhaseWalks() {
  vm.runInThisContext(read("js/Civication/systems/day/dayProgressionController.js"));
  const crossed = [];
  let items = [];
  let deliverAtBoundary = false;
  global.CivicationDailyMailBuilder = {
    inspect: () => ({ runtime: { items } }),
    async enqueueNext() {
      crossed.push(cal.getPhase());
      if (deliverAtBoundary && cal.getPhase() === "afternoon") {
        items = [{ status: "delivered", phase: "afternoon",
          event: { id: "required-afternoon", choices: [{ id: "A" }] } }];
      }
    }
  };
  const required = phase => [{ status: "delivered", phase,
    event: { id: "required-before-travel", choices: [{ id: "A" }] } }];
  const go = place => travel.travelAcrossDayPhase(place, travel.previewMapTravel(place));
  const reset = (phase, currentMinutes) => {
    travel.setState(current);
    cal.setClock({ dayIndex: 7, phase, currentMinutes });
    items = [];
    crossed.length = 0;
  };
  reset("lunch",895);
  items = required("lunch");
  assert.equal(travel.previewMapTravel(library).reason,"phase_tasks");
  const denied = await go(library);
  assert.equal(denied.reason,"phase_tasks");
  assert.equal(travel.getActiveMapTrip(),null);
  assert.equal(cal.getClock().currentMinutes,895);
  assert.deepEqual(crossed,[]);

  items = [];
  assert.equal(travel.previewMapTravel(library).arrivalMinute,900);
  assert.equal(travel.takeMapTravel(library,travel.previewMapTravel(library)).reason,"use_day_progression");
  assert.equal((await go(library)).ok,true,"exact boundary can now be used");
  assert.equal(cal.getPhase(),"afternoon");
  assert.equal(cal.getClock().currentMinutes,900);
  assert.equal(travel.getCurrentLocation().durationMinutes,5);
  assert.equal(travel.getState().travelLog.length,2);
  assert.deepEqual(crossed,["afternoon"]);

  const finstua = { id:"frognerseteren", name:"Finstua", lat:59.97754451986929, lon:10.677378363757521 };
  reset("dinner",1025);
  assert.equal(travel.previewMapTravel(finstua).arrivalMinute,1166,"17:05 -> 19:26");
  const walk = go(finstua);
  assert.equal((await go(finstua)).reason,"in_flight");
  assert.equal((await walk).ok,true);
  assert.equal(cal.getPhase(),"evening");
  assert.equal(cal.getClock().currentMinutes,1166);
  assert.equal(travel.getCurrentLocation().durationMinutes,141);
  assert.equal(travel.getState().travelLog.length,2);
  assert.deepEqual(crossed,["evening"]);

  reset("lunch",895);
  deliverAtBoundary = true;
  const stopped = await go(finstua);
  assert.deepEqual(stopped,{ok:false,reason:"phase_tasks",paused:true});
  assert.equal(cal.getPhase(),"afternoon");
  assert.equal(cal.getClock().currentMinutes,900);
  assert.equal(travel.getCurrentLocation().placeId,station.id);
  assert.equal(travel.getState().travelLog.length,1);
  assert.equal(items[0].status,"delivered","the mandatory choice is not consumed");
  assert.equal(travel.previewMapTravel(park).reason,"other_trip");
  // Simulate a fresh module from persisted storage while the same day is open.
  vm.runInThisContext(read("js/Civication/core/CivicationTravelState.js"));
  const reloaded = window.CivicationTravelState;
  assert.equal(reloaded.previewMapTravel(finstua).durationMinutes,136);
  assert.equal(reloaded.previewMapTravel(finstua).reason,"phase_tasks");
  const savedTrip = reloaded.getActiveMapTrip();
  assert.equal(reloaded.cancelMapTrip(),true);
  assert.equal(cal.getClock().currentMinutes,900,"used time is not refunded");
  assert.equal(reloaded.getActiveMapTrip(),null);
  reloaded.updateState({ activeTrip: savedTrip });
  items = [];
  cal.setClock({currentMinutes:910}); // the player's intervening choice used time
  const resumed = await reloaded.travelAcrossDayPhase(finstua,reloaded.previewMapTravel(finstua));
  assert.equal(resumed.ok,true);
  assert.equal(cal.getPhase(),"dinner");
  assert.equal(cal.getClock().currentMinutes,1046,"5 + 136 minutes of walking, plus 10 for the choice");
  assert.equal(reloaded.getCurrentLocation().durationMinutes,141);
  assert.equal(reloaded.getState().travelLog.length,2);
  assert.equal(reloaded.getActiveMapTrip(),null);
  assert.deepEqual(crossed,["afternoon","dinner"]);
  assert.deepEqual(JSON.parse(localStorage.getItem("visited_places")),originalVisited);
  reset("dinner",1025);
  adapter.writeTravelState = value => value.activeTrip?.remaining === 26 ? false : savedWrite(value);
  assert.equal((await reloaded.travelAcrossDayPhase(finstua,reloaded.previewMapTravel(finstua))).reason,"storage");
  adapter.writeTravelState = savedWrite;
  assert.equal(cal.getClock().currentMinutes,1140);
  assert.equal(reloaded.getActiveMapTrip().remaining,141,"persisted leg survived a failed checkpoint");
  global.dispatchEvent(new CustomEvent("civi:dayCalendarReady"));
  assert.equal(reloaded.getActiveMapTrip().remaining,26,"recovery accounts for the completed leg");
  assert.equal((await reloaded.travelAcrossDayPhase(finstua,reloaded.previewMapTravel(finstua))).ok,true);
  assert.equal(cal.getClock().currentMinutes,1166);
  assert.equal(reloaded.getState().travelLog.length,2);
  reset("evening",1375);
  assert.equal((await go(library)).reason,"phase","a trip cannot start a new day or skip the daily summary");
  assert.equal(cal.getClock().dayIndex,7);
  // Verify the home-only extension. Until 23:00 the normal calendar
  // phase checkpoint owns the transition; midnight is still a hard stop.
  const home = reloaded.getMapHome();
  reset("evening",1355);
  items = required("evening");
  assert.equal(reloaded.previewMapTravel(home).reason,"phase_tasks");
  assert.equal(cal.getClock().currentMinutes,1355);
  items = [];
  const homeQuote = reloaded.previewMapTravel(home);
  assert.equal(homeQuote.arrivalMinute,1405);
  assert.equal(homeQuote.crossesPhase,true);
  adapter.writeTravelState = value => value.activeTrip?.remaining === 25 ? false : savedWrite(value);
  assert.equal((await reloaded.travelAcrossDayPhase(home,homeQuote)).reason,"storage");
  adapter.writeTravelState = savedWrite;
  assert.equal(cal.getPhase(),"day_end");
  assert.equal(cal.getClock().currentMinutes,1380);
  assert.equal(reloaded.cancelMapTrip(),false,"a home walk is not a cancellable visit");
  assert.equal(reloaded.getActiveMapTrip().quote.placeId,home.id);
  assert.deepEqual(await window.CivicationDayProgression.advancePhaseIfReady(),{advanced:false,reason:"home_walk_pending"},
    "a checkpointed home trip cannot silently disappear into the next day");
  global.dispatchEvent(new CustomEvent("civi:dayCalendarReady"));
  assert.equal(reloaded.previewMapTravel(home).durationMinutes,25);
  assert.equal((await reloaded.travelAcrossDayPhase(home,reloaded.previewMapTravel(home))).ok,true);
  assert.equal(cal.getClock().dayIndex,7);
  assert.equal(cal.getClock().currentMinutes,1405);
  assert.equal(reloaded.getCurrentLocation().durationMinutes,50);
  assert.equal(reloaded.getState().travelLog.length,2,"only a completed leg sequence logs one arrival");
  assert.deepEqual(crossed,["day_end"]);
  reset("day_end",1380);
  assert.equal(reloaded.previewMapTravel(home).ok,true,"the last waking hour still permits a home walk");
  assert.equal(reloaded.previewMapTravel(library).reason,"phase","not a general extension for visiting the city");
  reset("day_end",1390);
  const atMidnight = reloaded.previewMapTravel(home);
  assert.equal(atMidnight.arrivalMinute,1440);
  assert.equal(atMidnight.reason,"after_midnight");
  assert.equal(reloaded.takeMapTravel(home,atMidnight).ok,false);
  assert.equal(cal.getClock().dayIndex,7);
  assert.equal(reloaded.getState().travelLog.length,1);
  console.log("Cross-phase map walking preserves required choices and charges each segment once.");
}
