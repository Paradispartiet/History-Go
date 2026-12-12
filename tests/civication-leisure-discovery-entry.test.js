#!/usr/bin/env node
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");

const read = rel => fs.readFileSync(path.resolve(__dirname, "..", rel), "utf8");
const dom = new JSDOM(read("Civication.html"), {
  runScripts: "outside-only", pretendToBeVisual: true, url: "https://example.test/Civication.html"
});
const w = dom.window;
const query = selector => w.document.querySelector(selector);

try {
  w.CIVICATION_CANVAS_MAP_ENABLED = true;
  let catalogLoads = 0;
  w.DataHub = { loadPlacesBase: () => {
    catalogLoads += 1;
    return new Promise(() => {});
  } };
  for (const name of [
    "core/CivicationStorageAdapter.js", "core/civicationState.js", "core/civicationCalendar.js",
    "systems/day/dayCalendarBridge.js", "core/CivicationTravelState.js",
    "ui/CivicationHistoryGoPlaceLayer.js", "systems/civicationSpatialDayBridge.js",
    "ui/CivicationMiniSectionsUI.js"
  ]) w.eval(read("js/Civication/" + name));
  w.CivicationCalendar.setClock({ startDateISO: "2026-02-01", dayIndex: 1, phase: "lunch", currentMinutes: 720 });
  w.CivicationMiniSectionsUI.boot();
  w.CivicationSpatialDayBridge.boot();
  const selection = () => query(".civi-footer [aria-current=page]")?.dataset.category;
  const leisure = () => query("#civiDayPlaces #civiSpatialLeisure");
  const gameState = () => JSON.stringify({
    clock: w.CivicationCalendar.getClock(), travel: w.CivicationTravelState.getState(),
    pay: w.CivicationState.getWallet(), history: w.CivicationSpatialDayBridge.getLeisureHistory()
  });
  const before = gameState();
  let mapClicks = 0;
  query("#btnCiviMap").addEventListener("click", () => { mapClicks += 1; });
  for (const [key, heading] of [["kultur", "Kultur i byen"], ["fritid", "Steder og aktiviteter"]]) {
    query('.civi-footer [data-category="' + key + '"]').click();
    const entry = query("#civiLeisureEntry");
    assert.equal(selection(), key);
    assert.equal(entry.hidden, false);
    assert.equal(entry.querySelector("h2").textContent, heading);
    entry.querySelector("[data-civi-leisure-entry]").click();
    assert.equal(selection(), "minDag");
    assert.equal(entry.hidden, true);
    assert.match(leisure().textContent, /Ingen registrerte arrangementer de neste 14 spilldagene/);
    assert.equal(w.document.activeElement, leisure());
    assert.equal(gameState(), before);
  }
  leisure().querySelector("[data-civi-leisure-explore]").click();
  assert.equal(mapClicks, 1, "the empty calendar opens the same world map");
  assert.equal(catalogLoads, 1, "both shortcuts share the same catalog request");

  w.CivicationCalendar.setClock({ startDateISO: "2026-12-05", dayIndex: 5, phase: "lunch", currentMinutes: 720 });
  const dated = gameState();
  query('.civi-footer [data-category="kultur"]').click();
  query("#civiLeisureEntry [data-civi-leisure-entry]").click();
  assert.equal(w.document.querySelectorAll("#civiSpatialLeisure").length, 1);
  assert.match(leisure().textContent, /Snøfall/);
  assert.doesNotMatch(leisure().textContent, /Ingen registrerte arrangementer/);
  assert.equal(gameState(), dated);
  console.log("PASS: Kultur and Fritid open one canonical programme without spending time or changing plans.");
} finally {
  w.close();
}
