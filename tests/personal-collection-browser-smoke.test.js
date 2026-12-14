#!/usr/bin/env node
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { JSDOM } = require("jsdom");

const repoRoot = path.resolve(__dirname, "..");
const read = relativePath => fs.readFileSync(path.join(repoRoot, relativePath), "utf8");

const dom = new JSDOM(read("profile.html"), {
  url: "http://localhost/profile.html",
  runScripts: "outside-only",
  pretendToBeVisual: true
});
const { window } = dom;
window.console = console;
window.CSS ||= {};
window.CSS.escape ||= value => String(value).replace(/[^a-zA-Z0-9_-]/g, character => `\\${character}`);
window.scrollTo = () => {};
window.HTMLElement.prototype.scrollIntoView = () => {};

const context = dom.getInternalVMContext();
const run = relativePath => vm.runInContext(read(relativePath), context, { filename: relativePath });
const click = selector => {
  const element = window.document.querySelector(selector);
  assert(element, `Missing clickable element: ${selector}`);
  element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  return element;
};

const polishLink = window.document.getElementById("hgProfilePolishStyles");
const collectionLink = window.document.querySelector('link[href="css/personal-collection-v1.css"]');
assert(polishLink && collectionLink, "profile loads both polish and collection styles");
assert(
  polishLink.compareDocumentPosition(collectionLink) & window.Node.DOCUMENT_POSITION_FOLLOWING,
  "personal collection CSS loads after the legacy polish layer"
);

const tablist = window.document.querySelector(".profile-tabs");
const header = window.document.querySelector(".site-header");
assert(tablist && header, "profile header and tablist exist");
assert.strictEqual(tablist.previousElementSibling, header, "tablist is edge-to-edge directly below the header");
assert(!window.document.querySelector("#profileMain .profile-tabs"), "tablist no longer floats inside the collection content");

const style = window.document.createElement("style");
style.textContent = `${read("css/profile-polish.css")}\n${read("css/personal-collection-v1.css")}`;
window.document.head.appendChild(style);
const tablistStyle = window.getComputedStyle(tablist);
assert.strictEqual(tablistStyle.display, "flex", "collection CSS wins the tab layout cascade");
assert.strictEqual(tablistStyle.borderRadius, "0px", "tablist is a flush bar rather than a floating pill");

run("js/profile.js");
window.initProfileTabs?.();
run("js/ui/personal-collection-v1.js");
window.HGPersonalCollectionV1.renderAll();
  
// Hydrate the same canonical place index used by the actual profile.
const canonicalPlaces = JSON.parse(read("data/places/places_index.json"));
const pendingIds = new Set(window.HGPersonalCollectionV1.getCollectorDefinitions().find(def=>def.id==="stavkirker").pendingEntries.map(entry=>entry.id));
// Preserve the 17-active/11-pending fixture when future place batches are published.
window.PLACES = canonicalPlaces.filter(place=>!pendingIds.has(place.id));
const groundCount = window.PLACES.filter(place=>place.groundhopper===true).length;
window.localStorage.setItem("visited_places", JSON.stringify({heddal_stavkirke:true}));
window.localStorage.setItem("hg_groundhopper_stats_v1", JSON.stringify({visited_groundhopper_places:["ullevaal_stadion"]}));
// JSDOM has no native modal implementation in some versions.
window.HTMLDialogElement.prototype.showModal ||= function(){ this.setAttribute("open",""); };
window.HTMLDialogElement.prototype.close ||= function(){ this.removeAttribute("open"); this.dispatchEvent(new window.Event("close")); };
window.HGPersonalCollectionV1.renderAll();
const overview = window.document.querySelector('[data-panel="oversikt"] [data-themed-collectors]');
const collection = window.document.querySelector('[data-panel="samling"] [data-themed-collectors]');
assert(overview && collection, "themed collectors are reachable from both profile panels");
assert.strictEqual(overview.querySelectorAll("[data-collector-id]").length,9);
assert.strictEqual(collection.querySelectorAll("[data-collector-id]").length,9);
const churchCard = overview.querySelector('[data-collector-id="stavkirker"]');
assert(churchCard.textContent.includes("1 av 28 besøkt"));
assert.strictEqual(churchCard.querySelector("progress").max,28);
assert.strictEqual(churchCard.querySelector("progress").value,1);
// Exercise Leaflet integration calls without remote tiles or pretending to render a real map.
let activeMap = null;
let removedMaps = 0;
window.L = {
  map(container) {
    activeMap = {container, markers:[], fitBounds(bounds){this.bounds=bounds;return this;}, invalidateSize(){}, remove(){removedMaps++;}};
    return activeMap;
  },
  tileLayer(){return {addTo(){return this;}};},
  circleMarker(coords,style){return {addTo(map){map.markers.push({coords,style});return this;},bindPopup(){return this;}};}
};
click('[data-panel="oversikt"] [data-collector-id="stavkirker"]');
const dialog = window.document.querySelector(".hg-collector-dialog");
assert(dialog.open, "collector opens in full-screen modal");
assert.strictEqual(dialog.querySelectorAll("[data-collector-list] .hg-collector-place").length,28);
assert.strictEqual(dialog.querySelectorAll("[data-collector-list] article.hg-collector-place").length,11);
assert(!dialog.querySelector('a[href^="index.html?collectionPlace=urnes_stavkirke"]'), "pending churches have no playable place link");
assert.strictEqual(activeMap.markers.length,17,"only active churches receive map markers");
assert.strictEqual(activeMap.markers.filter(marker=>marker.style.color==="#21824e").length,1,"visited church is marked separately");
click('.hg-collector-dialog [data-collector-filter="visited"]');
assert.strictEqual(dialog.querySelectorAll("[data-collector-list] .hg-collector-place").length,1);
assert(dialog.querySelector('a[href*="heddal_stavkirke"]'));
assert.strictEqual(activeMap.markers.length,1,"visited filter updates the map as well as list");
click('.hg-collector-dialog [data-collector-filter="missing"]');
assert.strictEqual(dialog.querySelectorAll("[data-collector-list] .hg-collector-place").length,27);
assert.strictEqual(activeMap.markers.length,16,"pending churches never get fictitious map pins");
assert.strictEqual(dialog.querySelector('[data-collector-filter="missing"]').getAttribute("aria-pressed"),"true");
click(".hg-collector-dialog [data-close-collector]");
assert(!dialog.open, "collector closes");
assert(removedMaps>=3,"obsolete collector map instances are removed");
click('[data-panel="oversikt"] [data-collector-id="groundhopper"]');
assert(dialog.open && dialog.textContent.includes("1 av "+groundCount), "existing Groundhopper visit is preserved");
click(".hg-collector-dialog [data-close-collector]");
delete window.L;
window.HGPersonalCollectionV1.renderAll();
assert.strictEqual(window.document.querySelectorAll("[data-themed-collectors]").length,2,"rerender does not duplicate sections");


click(".profile-more-trigger");
click('[data-secondary-panel="spill"]');

const spillTab = window.document.querySelector('.profile-tab[data-tab="spill"]');
const spillPanel = window.document.querySelector('.profile-tab-panel[data-panel="spill"]');
assert(spillTab?.classList.contains("is-active"), "Mer → Spill activates the canonical Spill tab");
assert(spillPanel?.classList.contains("is-active"), "Mer → Spill activates the canonical Spill panel");
assert(spillPanel.querySelectorAll(".profile-games-grid .profile-game-card").length >= 3, "Spill has a visible static fallback before registry hydration");

run("js/historyGoGameRegistry.js");
const registry = JSON.parse(read("data/historygo/shared/game_registry.json"));
window.HGGameRegistry.renderGameRegistry(registry);
assert.strictEqual(spillPanel.querySelectorAll(".profile-games-grid .profile-game-card").length, registry.games.length, "Spill renders every canonical registered game");

dom.window.close();
console.log("Min samling browser smoke passed: flush tabs, themed collectors, modal filters and Mer → Spill work.");
