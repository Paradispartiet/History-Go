#!/usr/bin/env node
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const repoRoot = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(repoRoot, file), "utf8");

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
    listeners,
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

function createDocument() {
  const elements = new Map();

  function makeElement(tagName, id) {
    return {
      id: id || "",
      tagName: String(tagName || "div").toUpperCase(),
      textContent: "",
      innerHTML: "",
      rel: "",
      href: "",
      src: "",
      onload: null,
      onerror: null,
      classList: { toggle() {} },
      appendChild(child) {
        if (typeof child.onload === "function") child.onload();
        return child;
      },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      setAttribute(name, value) { this[name] = String(value); },
      getAttribute(name) { return this[name] || null; }
    };
  }

  const documentListeners = new Map();
  const document = {
    body: makeElement("body", "body"),
    head: makeElement("head", "head"),
    readyState: "complete",
    createElement(tagName) {
      return makeElement(tagName);
    },
    getElementById(id) {
      const key = String(id);
      if (!elements.has(key)) elements.set(key, makeElement("div", key));
      return elements.get(key);
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener(type, listener) {
      const key = String(type);
      if (!documentListeners.has(key)) documentListeners.set(key, []);
      documentListeners.get(key).push(listener);
    },
    dispatchEvent(event) {
      const list = (documentListeners.get(String(event.type)) || []).slice();
      for (const listener of list) listener.call(document, event);
      return true;
    }
  };

  return document;
}

class Event {
  constructor(type) {
    this.type = type;
  }
}

class CustomEvent extends Event {
  constructor(type, init = {}) {
    super(type);
    this.detail = init.detail;
  }
}

const events = createEventTarget();
global.window = global;
global.document = createDocument();
global.localStorage = createLocalStorage();
global.addEventListener = events.addEventListener;
global.removeEventListener = events.removeEventListener;
global.dispatchEvent = events.dispatchEvent;
global.Event = Event;
global.CustomEvent = CustomEvent;
global.setTimeout = function (fn) { fn(); return 0; };
global.console = { ...console, warn() {} };
global.getPCWallet = function () { return 0; };
global.CivicationMiniSectionsUI = { boot() {}, refresh() {} };
global.CivicationBrandJobUI = { boot() {}, refresh() {} };
global.CivicationState = {
  getState() { return {}; },
  getInbox() { return []; },
  getActivePosition() { return null; }
};
global.CivicationHome = { getState() { return { home: null }; } };
global.CivicationEventChannels = {
  splitInbox(inbox) { return { messages: inbox || [], unknown: [], workday: [], milestones: [], system: [] }; },
  classifyEvent() { return "message"; }
};

let destination = null;
global.CivicationTravelState = {
  getCurrentDestination() { return destination; }
};

vm.runInThisContext(read("js/Civication/ui/CivicationDashboardUI.js"), {
  filename: "js/Civication/ui/CivicationDashboardUI.js"
});

// The compact header no longer displays monetary values. The dedicated
// wallet widget must still use canonical ParadiseCoin, not story money.
global.getPCWallet = () => ({ pc: 37 });
const headerStatus = global.CivicationDashboardUI.renderCivicationHeaderStatus({
  state: { dag: 3, fase: "morgen", meters: { psyke: 60, energi: 70, penger: 999 } },
  view: { dagFerdig: false }
});
assert.ok(headerStatus.includes("Dag 3"), "header retains the day: " + headerStatus);
assert.ok(!headerStatus.includes("PC"), "the compact header leaves wallet values to their dedicated widget");
assert.ok(!headerStatus.includes("999 PC"), "narrative story meter cannot masquerade as wallet");
global.CivicationDashboardUI.render();
assert.strictEqual(global.document.getElementById("civiDashWallet").textContent, "37 PC",
  "dashboard still displays the real PC balance");

assert(events.listeners.has("civi:travelStateUpdated"), "dashboard listens to civi:travelStateUpdated");
assert(events.listeners.has("civi:travelDestinationSet"), "dashboard listens to civi:travelDestinationSet");

function renderAndReadFocus() {
  global.CivicationDashboardUI.render();
  return global.document.getElementById("civiDashFocus").textContent;
}

assert.strictEqual(renderAndReadFocus(), "Ingen åpne hendelser", "baseline focus is unchanged without inbox or travel");

destination = { placeId: "akershus_festning", placeName: "Akershus festning" };
assert.strictEqual(renderAndReadFocus(), "Mål: Akershus festning", "travel destination is fallback dashboard focus");

let inbox = [{ status: "pending", event: { id: "event-1", subject: "Svar på nabomelding", status: "pending" } }];
global.CivicationMailEngine = { getInbox() { return inbox; } };
assert.strictEqual(renderAndReadFocus(), "Åpen sak i dagens fase", "pending inbox focus is summarized instead of duplicating the mail title");

// The legacy pending-event lookup can still return a dated historical copy.
const stalePrivateMail = { status: "pending", event: { id: "morning__calendar_day_31",
  status: "pending", source_type: "daily_private_phase", subject: "En tidligere spilldag" } };
global.CivicationCalendar = { getClock: () => ({ dayIndex: 32 }) };
vm.runInThisContext(read("js/Civication/systems/day/dayProgressionController.js"));
global.HG_CiviEngine = { getPendingEvent: () => stalePrivateMail };
inbox = [stalePrivateMail];
window.dispatchEvent(new Event("civi:dayReady"));
assert.strictEqual(global.document.getElementById("civiDashFocus").textContent, "Mål: Akershus festning",
  "restored inbox must refresh the dashboard and not mask the current route");
assert.strictEqual(global.document.getElementById("civiDashInbox").textContent, "0");
inbox = [{ status: "pending", event: { ...stalePrivateMail.event, id: "morning__calendar_day_32" } }];
assert.strictEqual(renderAndReadFocus(), "Åpen sak i dagens fase", "the current day's mail still takes priority");
assert.strictEqual(global.document.getElementById("civiDashInbox").textContent, "1");
delete global.HG_CiviEngine;

inbox = [];
destination = { placeId: "mangler_navn" };
window.dispatchEvent(new CustomEvent("civi:travelDestinationSet", { detail: { destination } }));
assert.strictEqual(
  global.document.getElementById("civiDashFocus").textContent,
  "Mål: mangler_navn",
  "travel destination event re-renders dashboard and falls back to placeId"
);

destination = { placeId: "vigelandsparken", placeName: "Vigelandsparken" };
window.dispatchEvent(new CustomEvent("civi:travelStateUpdated", { detail: { state: { currentDestination: destination } } }));
assert.strictEqual(
  global.document.getElementById("civiDashFocus").textContent,
  "Mål: Vigelandsparken",
  "travel state update event re-renders dashboard from the current TravelState destination"
);

// Career guidance should not replay first-job onboarding after a real job loss.
let job = null;
let careerState = {};
let pendingOffer = null;
global.CivicationState.getState = () => careerState;
global.CivicationState.getActivePosition = () => job;
global.CivicationJobs = { getLatestPendingOffer: () => pendingOffer };
global.HGOnboarding = {
  getState: () => ({ current_step: "first_role" }),
  getCurrentStepMeta: () => ({ title: "Første rolle valgt", nextText: "Se den første arbeidsdagen." })
};
vm.runInThisContext(read("js/Civication/systems/civicationJobEligibilityRuntime.js"));
vm.runInThisContext(read("js/Civication/ui/CivicationOnboardingUI.js"));
const advice = () => global.document.getElementById("civiOnboardingPanel").innerHTML;
const dashSummary = () => global.document.getElementById("civiDashSummary").textContent;

window.dispatchEvent(new Event("updateProfile"));
assert.match(advice(), /Første rolle valgt/, "the first-time path is unchanged");
assert.match(dashSummary(), /starte et livsløp/);

careerState = { stability: "FIRED", career_reentry_locks: { naeringsliv: { status: "locked" } } };
window.dispatchEvent(new Event("civi:booted"));
assert.match(advice(), /Prøv et annet fagfelt i History Go/);
assert.match(advice(), /oppgave som teller i arbeidsplanen/);
assert.doesNotMatch(advice(), /Første rolle valgt/);
assert.match(dashSummary(), /Du står uten jobb nå/);
assert.strictEqual(global.document.getElementById("civiDashStatusMeta").textContent, "Mellom jobber");

pendingOffer = { career_id: "kunst", status: "pending" };
window.dispatchEvent(new Event("updateProfile"));
assert.match(advice(), /Du har et jobbtilbud/);
assert.doesNotMatch(advice(), /Prøv et annet fagfelt/);
assert.strictEqual(global.CivicationState.getActivePosition(), null, "an offer is not a hire");

pendingOffer = null;
careerState.career_reentry_locks.naeringsliv.status = "cleared";
window.dispatchEvent(new Event("updateProfile"));
assert.doesNotMatch(advice(), /Prøv et annet fagfelt/, "a cleared category is not portrayed as locked");
assert.match(advice(), /Se etter tilbud/);

job = { career_id: "kunst", title: "Vertskap (museum/galleri)" };
window.dispatchEvent(new Event("updateProfile"));
assert.doesNotMatch(advice(), /På jobbjakt igjen/);
assert.strictEqual(global.document.getElementById("civiDashRole").textContent, job.title);

assert.deepStrictEqual(localStorage.writes, [], "dashboard travel focus test does not write storage keys");

console.log("PASS: Civication dashboard travel focus test completed.");
