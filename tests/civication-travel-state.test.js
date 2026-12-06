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
assert.equal(travel.previewMapTravel(library).durationMinutes,55,"a new day starts at the simulated home, not at yesterday’s destination");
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

// The real progression controller must re-evaluate the queue at each
// boundary. Only the contents of the test player's inbox are fixtures.
(async function testCrossPhaseWalks() {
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
  console.log("Cross-phase map walking preserves required choices and charges each segment once.");
})().catch(error => { console.error(error); process.exitCode=1; });
