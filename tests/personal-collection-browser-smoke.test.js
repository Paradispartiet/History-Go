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
assert(overview && collection, "personal collectors are reachable from both profile panels");
const expectedPersonal = window.HGPersonalCollectionV1.getCollectorDefinitions().filter(def =>
  window.HGPersonalCollectionV1.collectorRows(def,window.PLACES,new Set(["heddal_stavkirke"]),new Set(["ullevaal_stadion"])).some(row=>row.visited)).length;
assert.strictEqual(overview.querySelectorAll("[data-collector-id]").length,expectedPersonal);
assert.strictEqual(collection.querySelectorAll("[data-collector-id]").length,expectedPersonal);
const churchCard = overview.querySelector('[data-collector-id="stavkirker"]');
assert(churchCard.textContent.includes("1 samlet"));
assert(churchCard.textContent.includes("Heddal"));
assert(!churchCard.querySelector("progress"),"profile does not show uncollected targets");
assert(!overview.querySelector('[data-collector-id="fyr"]'),"unvisited collections are hidden");
assert(overview.querySelector('a[href="index.html?exploreCollections=1"]'),"profile links to the full Explore directory");
function installMapStub(win) {
  const state={activeMap:null,removedMaps:0};
  win.L = {
    map(container) {
      state.activeMap = {container, markers:[], fitBounds(bounds){this.bounds=bounds;return this;}, invalidateSize(){}, remove(){state.removedMaps++;}};
      return state.activeMap;
    },
    tileLayer(){return {addTo(){return this;}};},
    circleMarker(coords,style){return {addTo(map){map.markers.push({coords,style});return this;},bindPopup(){return this;}};}
  };
  return state;
}
const personalMap=installMapStub(window);
click('[data-panel="oversikt"] [data-collector-id="stavkirker"]');
const dialog = window.document.querySelector(".hg-collector-dialog");
assert(dialog.open, "personal collector opens in modal");
assert.strictEqual(dialog.querySelectorAll("[data-collector-list] .hg-collector-place").length,1);
assert(dialog.querySelector('a[href*="heddal_stavkirke"]'));
assert(!dialog.querySelector("[data-collector-filter]"),"personal collection cannot reveal missing places");
assert.strictEqual(personalMap.activeMap.markers.length,1);
click(".hg-collector-dialog [data-close-collector]");
click('[data-panel="oversikt"] [data-collector-id="groundhopper"]');
assert(dialog.open && dialog.textContent.includes("1 sted i din samling"), "existing Groundhopper visit is preserved");
assert.strictEqual(dialog.querySelectorAll("[data-collector-list] .hg-collector-place").length,1,"Groundhopper profile contains only the visited stadium");
assert(dialog.querySelector('[data-collector-list] a[href="index.html?collectionPlace=ullevaal_stadion"]'),"legacy visit resolves to the actual stadium");
assert.strictEqual(personalMap.activeMap.markers.length,1,"Groundhopper profile map contains only the visited stadium");
click(".hg-collector-dialog [data-close-collector]");
delete window.L;
window.HGPersonalCollectionV1.renderAll();
assert.strictEqual(window.document.querySelectorAll("[data-themed-collectors]").length,2,"rerender does not duplicate sections");

// Exercise the real map page markup and the shared directory runtime in isolation.
const exploreDom=new JSDOM(read("index.html"),{url:"http://localhost/index.html",runScripts:"outside-only",pretendToBeVisual:true});
const ex=exploreDom.window;
ex.PLACES=window.PLACES;
ex.localStorage.setItem("visited_places",JSON.stringify({heddal_stavkirke:true}));
ex.localStorage.setItem("hg_groundhopper_stats_v1",JSON.stringify({visited_groundhopper_places:["ullevaal_stadion"]}));
ex.HTMLDialogElement.prototype.showModal ||= function(){this.setAttribute("open","");};
ex.HTMLDialogElement.prototype.close ||= function(){this.removeAttribute("open");this.dispatchEvent(new ex.Event("close"));};
const exploreMap=installMapStub(ex);
vm.runInContext(read("js/ui/personal-collection-v1.js"),exploreDom.getInternalVMContext());
ex.document.dispatchEvent(new ex.Event("DOMContentLoaded"));
const exClick=selector=>{const node=ex.document.querySelector(selector);assert(node,selector);node.click();};
assert(ex.document.querySelector("#nearbyListContainer [data-open-explore-collections]"),"entry belongs to header Explore drawer");
exClick("[data-open-explore-collections]");
const directory=ex.document.querySelector(".hg-explore-directory");
assert(directory.open);
assert.strictEqual(directory.querySelectorAll("[data-collector-id]").length,100);
const visibleCollectors=()=>Array.from(directory.querySelectorAll("[data-collector-id]:not([hidden])"));
const allCollectors=()=>Array.from(directory.querySelectorAll("[data-collector-id]"));
const originalOrder=allCollectors().map(node=>node.dataset.collectorId);
const progressSelect=directory.querySelector("[data-directory-progress]");
const sortSelect=directory.querySelector("[data-directory-sort]");
const choose=(node,value)=>{node.value=value;node.dispatchEvent(new ex.Event("change",{bubbles:true}));};
const started=node=>Number(node.dataset.collectorDone)>0 && Number(node.dataset.collectorDone)<Number(node.dataset.collectorTarget);
const complete=node=>Number(node.dataset.collectorTarget)>0 && Number(node.dataset.collectorDone)>=Number(node.dataset.collectorTarget);
assert(allCollectors().some(started));
choose(progressSelect,"started");
assert(visibleCollectors().length>0 && visibleCollectors().every(started));
assert.strictEqual(visibleCollectors().length,allCollectors().filter(started).length);
choose(progressSelect,"unstarted");
assert(visibleCollectors().length>0 && visibleCollectors().every(node=>Number(node.dataset.collectorDone)===0));
choose(progressSelect,"complete");
assert.strictEqual(visibleCollectors().length,allCollectors().filter(complete).length);
choose(progressSelect,"all");
choose(sortSelect,"name");
const names=allCollectors().map(node=>node.querySelector("strong").textContent);
assert.deepStrictEqual(names,names.slice().sort((a,b)=>a.localeCompare(b,"nb")));
choose(sortSelect,"progress");
const ratios=allCollectors().map(node=>Number(node.dataset.collectorTarget)>0?Number(node.dataset.collectorDone)/Number(node.dataset.collectorTarget):0);
assert.deepStrictEqual(ratios,ratios.slice().sort((a,b)=>b-a));
choose(sortSelect,"size");
const sizes=allCollectors().map(node=>Number(node.dataset.collectorTarget));
assert.deepStrictEqual(sizes,sizes.slice().sort((a,b)=>b-a));
choose(sortSelect,"default");
assert.deepStrictEqual(allCollectors().map(node=>node.dataset.collectorId),originalOrder);
choose(progressSelect,"started");
exClick('[data-directory-group="idrett"]');
assert(visibleCollectors().every(node=>started(node)&&node.dataset.collectorGroup==="idrett"));
choose(progressSelect,"all");
exClick('[data-directory-group="all"]');
const favoritesOnly=directory.querySelector("[data-directory-favorites]");
assert(directory.querySelector("[data-directory-personal]").textContent.includes("Din samlingsoversikt"));
const recommendations=Array.from(directory.querySelectorAll("[data-recommend-collector]"));
assert(recommendations.length<=3);
assert(recommendations.every(node=>node.dataset.recommendCollector!=="stavkirker"),"unavailable target is excluded from recommendations");
if(recommendations.length){
  const remaining=recommendations.map(node=>Number(node.textContent.match(/(\d+) gjenstår/)[1]));
  assert.deepStrictEqual(remaining,remaining.slice().sort((a,b)=>a-b));
  recommendations[0].click();
  assert(ex.document.querySelector(".hg-collector-dialog:not(.hg-explore-directory)").open);
  exClick(".hg-collector-dialog [data-close-collector]");
}
exClick('.hg-explore-directory [data-collector-id="fyr"]');
const favoriteToggle=ex.document.querySelector("[data-toggle-collector-favorite]");
assert.strictEqual(favoriteToggle.getAttribute("aria-pressed"),"false");
favoriteToggle.click();
assert.strictEqual(favoriteToggle.getAttribute("aria-pressed"),"true");
assert.deepStrictEqual(JSON.parse(ex.localStorage.getItem("hg_collector_favorites_v1")),["fyr"]);
exClick(".hg-collector-dialog [data-close-collector]");
favoritesOnly.checked=true;favoritesOnly.dispatchEvent(new ex.Event("change",{bubbles:true}));
assert.deepStrictEqual(visibleCollectors().map(node=>node.dataset.collectorId),["fyr"]);
exClick("[data-close-directory]");
exClick("[data-open-explore-collections]");
assert.deepStrictEqual(visibleCollectors().map(node=>node.dataset.collectorId),["fyr"]);
exClick('.hg-explore-directory [data-collector-id="fyr"]');
assert.strictEqual(ex.document.querySelector("[data-toggle-collector-favorite]").getAttribute("aria-pressed"),"true");
exClick("[data-toggle-collector-favorite]");
assert.deepStrictEqual(JSON.parse(ex.localStorage.getItem("hg_collector_favorites_v1")),[]);
exClick(".hg-collector-dialog [data-close-collector]");
assert.strictEqual(visibleCollectors().length,0);
favoritesOnly.checked=false;favoritesOnly.dispatchEvent(new ex.Event("change",{bubbles:true}));
exClick("[data-open-favorite-map]");
assert.strictEqual(ex.document.querySelectorAll("[data-favorite-place]").length,0);
assert(ex.document.querySelector("[data-favorite-distance]").disabled);
exClick(".hg-collector-dialog [data-close-collector]");
ex.localStorage.setItem("hg_collector_favorites_v1",JSON.stringify(["markeder","brannhistorie","stavkirker"]));
exClick("[data-open-favorite-map]");
const favoritePlaces=()=>Array.from(ex.document.querySelectorAll("[data-favorite-place]"));
const expectedMissing=new Set();
for(const def of ex.HGPersonalCollectionV1.getCollectorDefinitions().filter(def=>["markeder","brannhistorie","stavkirker"].includes(def.id))){
  for(const row of ex.HGPersonalCollectionV1.collectorRows(def,ex.PLACES,new Set(["heddal_stavkirke"]),new Set(["ullevaal_stadion"])))if(!row.visited)expectedMissing.add(row.place.id);
}
assert.strictEqual(favoritePlaces().length,expectedMissing.size);
assert.deepStrictEqual(new Set(favoritePlaces().map(node=>node.dataset.favoritePlace)),expectedMissing);
assert(!favoritePlaces().some(node=>node.dataset.favoritePlace==="heddal_stavkirke"));
const kirkeristen=favoritePlaces().filter(node=>node.dataset.favoritePlace==="kirkeristen_basarene_brannvakten");
assert.strictEqual(kirkeristen.length,1);
assert(kirkeristen[0].textContent.includes("Markeds- og markedshallsamler")&&kirkeristen[0].textContent.includes("Brannhistoriesamler"));
assert(exploreMap.activeMap.markers.length<=expectedMissing.size);
assert.strictEqual(Number(kirkeristen[0].dataset.collectionImpact),2);
const prioritySelect=ex.document.querySelector("[data-favorite-priority]");
choose(prioritySelect,"impact");
const impacts=favoritePlaces().map(node=>Number(node.dataset.collectionImpact));
assert.deepStrictEqual(impacts,impacts.slice().sort((a,b)=>b-a));
choose(prioritySelect,"completion");
const completionCounts=favoritePlaces().map(node=>Number(node.dataset.collectionCompletions));
assert.deepStrictEqual(completionCounts,completionCounts.slice().sort((a,b)=>b-a));
const multi=ex.document.querySelector("[data-favorite-multiple]");
multi.checked=true;multi.dispatchEvent(new ex.Event("change",{bubbles:true}));
assert(favoritePlaces().length>0&&favoritePlaces().every(node=>Number(node.dataset.collectionImpact)>1));
multi.checked=false;multi.dispatchEvent(new ex.Event("change",{bubbles:true}));
assert.strictEqual(favoritePlaces().length,expectedMissing.size);
let positionRequests=0;
Object.defineProperty(ex.navigator,"geolocation",{configurable:true,value:{getCurrentPosition(success){positionRequests++;success({coords:{latitude:59.91,longitude:10.75}});}}});
assert.strictEqual(positionRequests,0,"opening map does not request position");
exClick("[data-favorite-distance]");
assert.strictEqual(positionRequests,1);
const distances=Array.from(ex.document.querySelectorAll("[data-favorite-distance-km]")).map(node=>Number(node.dataset.favoriteDistanceKm));
assert(distances.length>0&&distances.every(Number.isFinite));
assert.deepStrictEqual(distances,distances.slice().sort((a,b)=>a-b));
assert(ex.document.querySelector("[data-favorite-distance-status]").textContent.includes("luftlinjeavstand"));
exClick(".hg-collector-dialog [data-close-collector]");
assert(directory.open);
Object.defineProperty(ex.navigator,"geolocation",{configurable:true,value:{getCurrentPosition(success,fail){fail();}}});
exClick("[data-open-favorite-map]");
exClick("[data-favorite-distance]");
assert(ex.document.querySelector("[data-favorite-distance-status]").textContent.includes("Kunne ikke"));
assert.strictEqual(favoritePlaces().length,expectedMissing.size);
exClick(".hg-collector-dialog [data-close-collector]");
delete ex.navigator.geolocation;
ex.localStorage.removeItem("hg_collector_favorites_v1");
exClick("[data-open-collector-intelligence]");
assert(ex.document.querySelector("#hgCollectorTitle").textContent.includes("Samlerintelligens"));
assert(favoritePlaces().length>0&&favoritePlaces().every(node=>Number(node.dataset.collectionImpact)>1));
assert.strictEqual(new Set(favoritePlaces().map(node=>node.dataset.favoritePlace)).size,favoritePlaces().length);
assert(!favoritePlaces().some(node=>node.dataset.favoritePlace==="heddal_stavkirke"));
const globalImpact=favoritePlaces().map(node=>Number(node.dataset.collectionImpact));
assert.deepStrictEqual(globalImpact,globalImpact.slice().sort((a,b)=>b-a));
exClick(".hg-collector-dialog [data-close-collector]");
const beforeVisits=ex.localStorage.getItem("visited_places");
const beforeGround=ex.localStorage.getItem("hg_groundhopper_stats_v1");
exClick("[data-open-expedition]");
const expeditionSearch=ex.document.querySelector("[data-expedition-search]");
const totals=()=>ex.document.querySelector("[data-expedition-totals]").dataset;
const findAndAdd=id=>{
  expeditionSearch.value=id;expeditionSearch.dispatchEvent(new ex.Event("input",{bubbles:true}));
  exClick('[data-expedition-add="'+id+'"]');
};
assert.strictEqual(Number(totals().stops),0);
assert(ex.document.querySelector("[data-expedition-clear]").disabled);
const books=ex.HGPersonalCollectionV1.getCollectorDefinitions().find(def=>def.id==="bokhandel");
const bookMembers=ex.HGPersonalCollectionV1.collectorRows(books,ex.PLACES,new Set(["heddal_stavkirke"]),new Set(["ullevaal_stadion"])).filter(row=>!row.visited).map(row=>row.place.id);
assert.strictEqual(bookMembers.length,2);
findAndAdd(bookMembers[0]);
assert.strictEqual(Number(totals().stops),1);
assert.strictEqual(ex.document.querySelector('[data-expedition-impact="bokhandel"]').dataset.complete,"false");
findAndAdd(bookMembers[1]);
assert.strictEqual(ex.document.querySelector('[data-expedition-impact="bokhandel"]').dataset.gain,"2");
assert.strictEqual(ex.document.querySelector('[data-expedition-impact="bokhandel"]').dataset.complete,"true");
findAndAdd("kirkeristen_basarene_brannvakten");
assert.strictEqual(Number(totals().stops),3);
assert(Number(totals().affected)>=3);
assert(Number(totals().gains)>=4);
assert.strictEqual(ex.document.querySelectorAll("[data-expedition-stop]").length,3);
assert.strictEqual(ex.localStorage.getItem("visited_places"),beforeVisits);
assert.strictEqual(ex.localStorage.getItem("hg_groundhopper_stats_v1"),beforeGround);
assert.deepStrictEqual(JSON.parse(ex.localStorage.getItem("hg_collector_expedition_v1")),[...bookMembers,"kirkeristen_basarene_brannvakten"]);
exClick(".hg-collector-dialog [data-close-collector]");
exClick("[data-open-expedition]");
assert.strictEqual(Number(totals().stops),3);
exClick('[data-expedition-remove="'+bookMembers[0]+'"]');
assert.strictEqual(Number(totals().stops),2);
assert.strictEqual(ex.document.querySelector('[data-expedition-impact="bokhandel"]').dataset.complete,"false");
exClick("[data-expedition-clear]");
assert.strictEqual(Number(totals().stops),0);
assert.deepStrictEqual(JSON.parse(ex.localStorage.getItem("hg_collector_expedition_v1")),[]);
const anchorSelect=ex.document.querySelector("[data-expedition-anchor]");
const radiusSelect=ex.document.querySelector("[data-expedition-radius]");
const proposalLimit=ex.document.querySelector("[data-expedition-limit]");
const strategySelect=ex.document.querySelector("[data-expedition-strategy]");
const proposalRows=()=>Array.from(ex.document.querySelectorAll("[data-expedition-proposal]"));
exClick("[data-expedition-suggest]");
assert(ex.document.querySelector("[data-expedition-accept]").disabled);
choose(anchorSelect,"kirkeristen_basarene_brannvakten");
assert.strictEqual(anchorSelect.value,"kirkeristen_basarene_brannvakten");
choose(radiusSelect,"1");
choose(proposalLimit,"3");
for(const strategy of ["gain","diversity","distance"]){
  choose(strategySelect,strategy);
  exClick("[data-expedition-suggest]");
  assert(proposalRows().length>0&&proposalRows().length<=3);
  assert(proposalRows().every(node=>Number(node.dataset.distanceKm)<=1&&Number(node.dataset.distanceKm)>=0));
  assert.strictEqual(proposalRows()[0].dataset.expeditionProposal,"kirkeristen_basarene_brannvakten");
  assert.strictEqual(new Set(proposalRows().map(node=>node.dataset.expeditionProposal)).size,proposalRows().length);
  assert(!proposalRows().some(node=>node.dataset.expeditionProposal==="heddal_stavkirke"));
  assert.strictEqual(Number(totals().stops),0);
  assert.deepStrictEqual(JSON.parse(ex.localStorage.getItem("hg_collector_expedition_v1")),[]);
}
const planned=proposalRows().map(node=>node.dataset.expeditionProposal);
exClick("[data-expedition-accept]");
assert.strictEqual(Number(totals().stops),planned.length);
assert.deepStrictEqual(JSON.parse(ex.localStorage.getItem("hg_collector_expedition_v1")),planned);
assert.strictEqual(ex.localStorage.getItem("visited_places"),beforeVisits);
assert.strictEqual(ex.localStorage.getItem("hg_groundhopper_stats_v1"),beforeGround);
exClick("[data-expedition-suggest]");
assert(proposalRows().every(node=>!planned.includes(node.dataset.expeditionProposal)));
choose(radiusSelect,"3");
assert.strictEqual(proposalRows().length,0);
assert(ex.document.querySelector("[data-expedition-accept]").disabled);
exClick("[data-expedition-clear]");
assert.strictEqual(Number(totals().stops),0);
exClick(".hg-collector-dialog [data-close-collector]");
exClick('[data-directory-group="kultur"]');
assert.strictEqual(directory.querySelectorAll("[data-collector-id]:not([hidden])").length,25);
assert.strictEqual(directory.querySelector('[data-directory-group="kultur"]').getAttribute("aria-pressed"),"true");
exClick('[data-directory-group="idrett"]');
assert.strictEqual(directory.querySelectorAll("[data-collector-id]:not([hidden])").length,6);
exClick('[data-directory-group="all"]');
const input=directory.querySelector("input");
input.value="stavkirkesamler";input.dispatchEvent(new ex.Event("input",{bubbles:true}));
assert.strictEqual(directory.querySelectorAll("[data-collector-id]:not([hidden])").length,1);
input.value="";input.dispatchEvent(new ex.Event("input",{bubbles:true}));
exClick('[data-directory-group="by_natur"]');
input.value="bibliotek";input.dispatchEvent(new ex.Event("input",{bubbles:true}));
assert.strictEqual(directory.querySelectorAll("[data-collector-id]:not([hidden])").length,0);
assert(directory.querySelector("[data-explore-collector-count]").textContent.includes("Ingen samlinger"));
input.value="";input.dispatchEvent(new ex.Event("input",{bubbles:true}));
exClick('[data-directory-group="all"]');
exClick('[data-directory-group="historie"]');
assert.strictEqual(directory.querySelectorAll("[data-collector-id]:not([hidden])").length,48);
input.value="verdensarv";input.dispatchEvent(new ex.Event("input",{bubbles:true}));
assert.strictEqual(directory.querySelectorAll("[data-collector-id]:not([hidden])").length,1);
exClick('.hg-explore-directory [data-collector-id="verdensarv"]');
assert.strictEqual(ex.document.querySelectorAll(".hg-collector-dialog:not(.hg-explore-directory) [data-collector-list] .hg-collector-place").length,5);
exClick(".hg-collector-dialog [data-close-collector]");
exClick('[data-directory-group="kultur"]');
input.value="lesekiosk";input.dispatchEvent(new ex.Event("input",{bubbles:true}));
assert.strictEqual(directory.querySelectorAll("[data-collector-id]:not([hidden])").length,1);
exClick('.hg-explore-directory [data-collector-id="lesekiosker"]');
assert.strictEqual(ex.document.querySelectorAll(".hg-collector-dialog:not(.hg-explore-directory) [data-collector-list] .hg-collector-place").length,21);
exClick(".hg-collector-dialog [data-close-collector]");
input.value="";input.dispatchEvent(new ex.Event("input",{bubbles:true}));
exClick('[data-directory-group="all"]');
exClick('.hg-explore-directory [data-collector-id="parker"]');
assert.strictEqual(ex.document.querySelectorAll(".hg-collector-dialog:not(.hg-explore-directory) [data-collector-list] .hg-collector-place").length,24);
exClick(".hg-collector-dialog [data-close-collector]");
exClick('.hg-explore-directory [data-collector-id="stavkirker"]');
const detail=ex.document.querySelector(".hg-collector-dialog:not(.hg-explore-directory)");
assert(detail.open && directory.open);
assert.strictEqual(detail.querySelectorAll("[data-collector-list] .hg-collector-place").length,28);
assert.strictEqual(detail.querySelectorAll("[data-collector-list] article.hg-collector-place").length,11);
assert.strictEqual(exploreMap.activeMap.markers.length,17);
assert.strictEqual(exploreMap.activeMap.markers.filter(marker=>marker.style.color==="#21824e").length,1);
exClick('.hg-collector-dialog [data-collector-filter="visited"]');
assert.strictEqual(detail.querySelectorAll("[data-collector-list] .hg-collector-place").length,1);
assert.strictEqual(exploreMap.activeMap.markers.length,1);
exClick('.hg-collector-dialog [data-collector-filter="missing"]');
assert.strictEqual(detail.querySelectorAll("[data-collector-list] .hg-collector-place").length,27);
assert.strictEqual(exploreMap.activeMap.markers.length,16);
exClick(".hg-collector-dialog [data-close-collector]");
assert(!detail.open && directory.open,"closing detail returns to the collection library");
exClick('.hg-explore-directory [data-collector-id="groundhopper"]');
assert(detail.open && detail.textContent.includes("1 av "+groundCount));
exClick(".hg-collector-dialog [data-close-collector]");
exClick("[data-close-directory]");
assert(!directory.open);
assert(exploreMap.removedMaps>=4);
let destination="";
ex.HGAppRouter={navigate(route){destination=route;}};
exClick("[data-open-explore-collections]");
exClick('.hg-explore-directory [data-collector-id="stavkirker"]');
exClick('.hg-collector-dialog a[href="index.html?collectionPlace=heddal_stavkirke"]');
assert.strictEqual(destination,"#/place/heddal_stavkirke");
assert(!directory.open&&!detail.open,"opening a place returns to the main map without reloading");

exploreDom.window.close();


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
