import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const source = fs.readFileSync(path.join(__dirname, "../js/ui/place-rounds-visual-collections.js"), "utf8");
const placeCardSource = fs.readFileSync(path.join(__dirname, "../js/ui/place-card.js"), "utf8");
const placeCardCss = fs.readFileSync(path.join(__dirname, "../css/placeCard.css"), "utf8");
const windows = new Set();
afterEach(() => { for (const w of windows) w.close(); windows.clear(); });
const ICONS = ["People", "Badges", "Brands", "Nature", "Works", "Details", "Spots", "CivicationStore", "ForNa", "Fortellinger", "Leksikon", "Play", "Training", "Tasks"];

function make(place, globals = {}) {
  const dom = new JSDOM(`<!doctype html><body><div id="placeCard" data-current-place-id="${place.id}"><div class="pc-body"><div class="pc-title-row"><h2 id="pcTitle"></h2></div><div class="pc-icons-quad">${ICONS.map(x => `<div id="pc${x}Icon" class="pc-round" hidden></div>`).join("")}</div><div id="pcPeopleList"></div><div id="pcBadgesList"></div><div id="pcBrandsList"></div><div id="pcWorksList"></div><div id="pcCivicationStoreList"></div></div></div><button id="pcQuiz" hidden>Ta quiz</button></body>`, { url: "https://history-go.test/", runScripts: "outside-only" });
  const w = dom.window;
  windows.add(w);
  w.PLACES = [place];
  Object.assign(w, globals);
  w.eval(source);
  w.document.dispatchEvent(new w.Event("DOMContentLoaded", { bubbles: true }));
  return w;
}

const ids = (w, place) => Array.from(w.HGPlaceCardCollections.get(place), def => def.id);

test("canonical pool contains collections, never the removed Images reserve", () => {
  const w = make({ id: "x", category: "historie", image: "x.jpg" });
  assert.deepEqual(Array.from(w.HGVisualPlaceCardCollections.ids), [
    "badges", "people", "objects", "brands", "map", "flora", "fauna",
    "historical_events", "productions", "structures", "competitions", "related", "destinations"
  ]);
  for (const removed of ["images", "works", "details", "spots", "civication", "før_nå", "fortellinger", "leksikon", "play", "training", "tasks"]) {
    assert.ok(!w.HGVisualPlaceCardCollections.ids.includes(removed), removed);
  }
});

test("every ordinary category default keeps one circle and three rectangles", () => {
  const art = { id: "kunst", category: "kunst", works: [{ id: "verk", title: "Et verk", image: "verk.jpg" }], image: "sted.jpg" };
  const politics = { id: "politikk", category: "politikk", frontImage: "front.jpg" };
  const w = make(art);
  assert.deepEqual(ids(w, art), ["people", "objects", "brands", "productions"]);
  assert.equal(w.HGPlaceCardCollections.getCategoryCollection(art), "productions");
  assert.equal(w.HGPlaceCardCollections.getFourthLabel(art), "Kunstverk");
  assert.deepEqual(ids(w, politics), ["people", "objects", "brands", "related"]);
  assert.equal(w.HGPlaceCardCollections.getCategoryCollection(politics), "related");
});

test("History uses dedicated historical events without reading productions or calendar events", () => {
  const place = {
    id: "history", category: "historie",
    historical_events: [{ id: "siege", title: "Beleiringen", image: "siege.webp" }],
    productions: [{ id: "legacy", title: "Legacy production", image: "legacy.webp" }],
    events: [{ id: "calendar", title: "Omvisning", image: "calendar.webp" }]
  };
  const w = make(place);
  assert.deepEqual(ids(w, place), ["people", "objects", "brands", "historical_events"]);
  assert.equal(w.HGPlaceCardCollections.getCategoryCollection(place), "historical_events");
  assert.equal(w.HGPlaceCardCollections.getFourthLabel(place), "Historiske hendelser");
  assert.deepEqual(Array.from(w.HGPlaceCardCollections.getItems(place, "historical_events"), item => item.id), ["siege"]);
});

test("all registered ordinary categories render a full 1 + 3 composition", async () => {
  const categories = [
    "by", "historie", "historisk", "kunst", "litteratur", "media", "musikk",
    "naeringsliv", "politikk", "popkultur", "psykologi", "religion", "scenekunst", "sport",
    "subkultur", "vitenskap", "filosofi", "film_tv", "lekeplass", "trening", "transport"
  ];
  for (const category of categories) {
    const place = { id: `all_${category}`, category };
    const w = make(place);
    await w.HGPlaceCardCollections.apply(place);
    const definitions = Array.from(w.HGPlaceCardCollections.get(place));
    assert.equal(definitions.length, 4, category);
    assert.deepEqual(definitions.map(def => def.shape), ["circle", "rectangle", "rectangle", "rectangle"], category);
    assert.equal(w.document.querySelector(".pc-icons-quad").dataset.collectionCount, "3", category);
    assert.equal(w.document.querySelector(".pc-title-row > #pcPeopleIcon")?.id, "pcPeopleIcon", category);
    assert.equal(w.document.getElementById("pcPeopleIcon").nextElementSibling?.id, "pcBadgesIcon", category);
  }
});

test("nature keeps circular Flora and Fauna while Map and destinations are rectangular", async () => {
  const place = { id: "n", category: "natur", destinations: [{ id: "topp", title: "Utsiktstoppen", image: "topp.jpg" }], image: "natur.jpg" };
  const w = make(place);
  await w.HGPlaceCardCollections.apply(place);
  assert.deepEqual(ids(w, place), ["flora", "fauna", "map", "destinations"]);
  assert.equal(w.document.getElementById("pcFloraIcon").dataset.collectionShape, "circle");
  assert.equal(w.document.getElementById("pcFaunaIcon").dataset.collectionShape, "circle");
  assert.equal(w.document.getElementById("pcNatureMapIcon").dataset.collectionShape, "rectangle");
  assert.equal(w.document.getElementById("pcCategoryCollectionIcon").dataset.collectionShape, "rectangle");
});

test("canonical profiles accept curated one-to-four collections and reject structurally invalid profiles", () => {
  const complete = {
    id: "complete", category: "by", related_place_ids: ["r"],
    place_card_profile: {
      schema: "history_go_place_card_profile_v2",
      collection_ids: ["people", "objects", "brands", "structures"],
      reason: "Den faste fulle komposisjonen er kontrollert.", verifiedAt: "2026-08-24"
    }
  };
  const curated = {
    id: "curated", category: "historie",
    place_card_profile: {
      schema: "history_go_place_card_profile_v2",
      collection_ids: ["people", "objects", "related"],
      reason: "Tre kildebårne samlinger er den ferdige komposisjonen.", verifiedAt: "2026-08-27"
    }
  };
  const invalid = {
    id: "invalid", category: "historie",
    place_card_profile: {
      schema: "history_go_place_card_profile_v2",
      collection_ids: [],
      reason: "En tom profil skal falle tilbake.", verifiedAt: "2026-08-27"
    }
  };
  const w = make(complete, { PLACES: [complete, curated, invalid, { id: "r", name: "Relatert" }] });
  assert.deepEqual(ids(w, complete), ["people", "objects", "brands", "structures"]);
  assert.equal(w.HGPlaceCardCollections.getProfileSource(complete), "place_card_profile_v2");
  assert.deepEqual(ids(w, curated), ["people", "objects", "related"]);
  assert.equal(w.HGPlaceCardCollections.getProfileSource(curated), "place_card_profile_v2");
  assert.deepEqual(ids(w, invalid), ["people", "objects", "brands", "historical_events"]);
  assert.equal(w.HGPlaceCardCollections.getProfileSource(invalid), "category_default");
});

test("legacy round_profile remains readable and silently drops Images", async () => {
  const place = {
    id: "legacy",
    category: "by",
    image: "gate.jpg",
    related_place_ids: ["relatert"],
    round_profile: {
      schema: "history_go_place_round_profile_v1",
      content_round_ids: ["people", "images", "brands", "related"],
      reason: "Eksisterende profil beholdes gjennom kompatibilitetslaget."
    }
  };
  const related = { id: "relatert", name: "Relatert sted", cardImage: "missing.jpg" };
  const w = make(place, { PLACES: [place, related] });
  assert.deepEqual(ids(w, place), ["people", "objects", "brands", "related"]);
  assert.equal(w.HGPlaceCardCollections.getProfileSource(place), "round_profile_v1_adapter");
  await w.HGPlaceCardCollections.apply(place);
  assert.equal(w.document.querySelector(".pc-icons-quad").dataset.collectionCount, "3");
  assert.equal(w.document.querySelector(".pc-icons-quad").dataset.collectionProfileSource, "round_profile_v1_adapter");
});

test("Christiania Torv's three source-backed v2 collections remain executable", () => {
  const place = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/places/by/oslo/places/christiania_torv.json"), "utf8"));
  const w = make(place);
  assert.deepEqual(ids(w, place), ["people", "objects", "brands"]);
  assert.equal(w.HGPlaceCardCollections.getProfileSource(place), "place_card_profile_v2");
  assert.ok(!ids(w, place).includes("related"), "related Places use independent navigation, not a collection slot");
});

test("People stays circular; other ordinary collections become rounded rectangles", async () => {
  const place = {
    id: "shape",
    category: "by",
    related_place_ids: ["r"],
    place_card_profile: {
      schema: "history_go_place_card_profile_v2",
      collection_ids: ["people", "objects", "brands", "related"],
      reason: "Fire dokumenterte samlinger brukes for formtesten.",
      verifiedAt: "2026-08-24"
    }
  };
  const w = make(place, { PLACES: [place, { id: "r", name: "Relatert" }] });
  await w.HGPlaceCardCollections.apply(place);
  assert.equal(w.document.getElementById("pcPeopleIcon").dataset.collectionShape, "circle");
  for (const id of ["pcObjectsIcon", "pcBrandsIcon", "pcCategoryCollectionIcon"]) {
    assert.equal(w.document.getElementById(id).dataset.collectionShape, "rectangle", id);
  }
});

test("broken collection previews fall back to icon and count", async () => {
  const place = {
    id: "gate",
    category: "by",
    related_place_ids: ["relatert"],
    place_card_profile: {
      schema: "history_go_place_card_profile_v2",
      collection_ids: ["people", "objects", "brands", "related"],
      reason: "Relasjonen er en reell og dokumentert samling.",
      verifiedAt: "2026-08-24"
    }
  };
  const related = { id: "relatert", name: "Relatert sted", cardImage: "missing.jpg" };
  const w = make(place, { PLACES: [place, related] });
  await w.HGPlaceCardCollections.apply(place);
  const icon = w.document.getElementById("pcCategoryCollectionIcon");
  icon.querySelector("img").dispatchEvent(new w.Event("error"));
  assert.match(icon.textContent, /🧭/);
  assert.match(icon.textContent, /1/);
  assert.equal(icon.querySelector("img"), null);
});

test("documented physical Civication objects remain in Objects without a preview image", async () => {
  const place = {
    id: "physical_without_image",
    category: "by",
    civication_store: [{
      id: "documented_object",
      title: "Dokumentert fysisk objekt",
      physicalObject: true,
      placeSpecific: true,
      historicalFunction: "Et fysisk og kildebundet spor ved stedet."
    }],
    place_card_profile: {
      schema: "history_go_place_card_profile_v2",
      collection_ids: ["people", "objects", "brands", "related"],
      reason: "Det fysiske objektet er dokumentert selv om eget previewbilde mangler.",
      verifiedAt: "2026-08-24"
    }
  };
  const w = make(place);
  await w.HGPlaceCardCollections.apply(place);
  assert.equal(w.HGPlaceCardCollections.getItems(place, "objects").length, 1);
  assert.equal(w.document.querySelectorAll("#pcObjectsList [data-visual-round-item]").length, 1);
  assert.equal(w.document.querySelector("#pcObjectsIcon img"), null);
  assert.equal(w.document.querySelector("#pcObjectsIcon .pc-round-count").textContent, "1");
});

test("Quiz remains a mandatory prominent PlaceCard action", async () => {
  const place = { id: "quiz", category: "by" };
  const w = make(place);
  await w.HGPlaceCardCollections.apply(place);
  const quiz = w.document.getElementById("pcQuiz");
  assert.equal(quiz.hidden, false);
  assert.equal(quiz.getAttribute("aria-hidden"), "false");
  assert.ok(quiz.classList.contains("pc-action-primary"));
});

test("generic Details and Spots never become collections and nature map has no generic fallback", () => {
  const place = { id: "p", category: "historie", details: [{ id: "d" }], spots: [{ id: "s" }] };
  const w = make(place);
  assert.deepEqual(ids(w, place), ["people", "objects", "brands", "historical_events"]);
  assert.ok(!/flyToPlace|HGMapView|\.flyTo\s*\(/.test(source));
  assert.ok(source.includes("HGNatureDetailedMap"));
  assert.ok(!source.includes("people_ids"));
});

test("core People and Brands keep preview fallback and keyboard activation", () => {
  assert.match(placeCardSource, /const setRoundPreview =/);
  assert.match(placeCardSource, /setRoundPreview\(peopleIcon, previewImage, previewAlt, "👥", persons\.length\)/);
  assert.match(placeCardSource, /setRoundPreview\(brandsIcon, b0\?\.logo \|\| "", b0\?\.label \|\| "", "🏷️", brands\.length\)/);
  assert.match(placeCardSource, /iconEl\?\.addEventListener\("keydown", openRoundPopup\)/);
  assert.match(placeCardSource, /Number\(count\) === 0/);
});

test("missing or broken front media keeps a branded visual surface instead of a black hole", () => {
  assert.match(placeCardSource, /pcFrontFallbackBound/);
  assert.match(placeCardSource, /frontFace\.dataset\.mediaState = "fallback"/);
  assert.match(placeCardCss, /\.pc-card-face-front\{[\s\S]*linear-gradient/);
  assert.match(placeCardCss, /content:"HISTORY GO"/);
});


test("Tjuvholmen Structures retain photo attribution and eight illustrated Objects", async () => {
  const place = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/places/by/oslo/places/tjuvholmen.json"), "utf8"));
  const w = make(place);
  await w.HGPlaceCardCollections.apply(place);
  const list = w.document.getElementById("pcCategoryCollectionList");
  assert.equal(list.querySelectorAll(".pc-structure-member").length, 3);
  assert.equal(list.querySelectorAll(".pc-structure-member button[data-visual-round-item]").length, 3);
  assert.equal(list.querySelectorAll(".pc-structure-credit .pc-structure-license-link").length, 3);
  assert.equal(list.querySelectorAll(".pc-structure-credit .pc-structure-source-link").length, 3);
  for (const item of list.querySelectorAll(".pc-structure-member")) {
    assert.match(item.textContent, /Foto: Helge Høifødt/);
    assert.match(item.textContent, /CC BY-SA 3\.0/);
    assert.match(item.textContent, /Tilpasset WebP uten beskjæring/);
    const license = item.querySelector("a.pc-structure-license-link");
    const source = item.querySelector("a.pc-structure-source-link");
    assert.equal(license.href, "https://creativecommons.org/licenses/by-sa/3.0/");
    assert.ok(source.href.startsWith("https://commons.wikimedia.org/wiki/File:"));
    assert.equal(license.rel, "noopener noreferrer");
    assert.equal(source.rel, "noopener noreferrer");
  }
  const objects = w.HGPlaceCardCollections.getItems(place, "objects");
  assert.equal(place.objects.length, 8, "eight documented sculpture Objects remain canonical");
  assert.deepEqual(Array.from(objects, item => item.id), place.objects.map(item => item.id),
    "Structures must not hide or remove the eight Objects");
  for (const item of place.objects) {
    assert.equal(item.imageKind, "illustration", item.id + ": labelled illustration");
    assert.ok(item.imageMeta?.credit?.includes("History Go"), item.id + ": attribution retained");
    assert.ok(item.imageMeta?.sourcePage?.startsWith("https://"), item.id + ": historical source retained");
  }
});


// Source-bound Criciúma object locale regression, run by the existing collection gate.
import "./criciuma-pt-objects.test.mjs";

import "./criciuma-pt-visual-collections.test.mjs";

test("collection photographs expose existing author, license, source and modification for all four visual kinds", async () => {
  const meta = {
    creator: "Eksempel-Fotograf",
    credit: "Eksempelarkivet",
    license: "CC BY-SA 4.0",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    sourcePage: "https://commons.wikimedia.org/wiki/File:Example.jpg",
    transformation: "Proporsjonalt utsnitt og WebP-normalisering."
  };
  const cases = [
    {kind:"objects", category:"by", listId:"pcObjectsList"},
    {kind:"structures", category:"by", listId:"pcCategoryCollectionList"},
    {kind:"productions", category:"kunst", listId:"pcCategoryCollectionList"},
    {kind:"historical_events", category:"historie", listId:"pcCategoryCollectionList"}
  ];
  for (const {kind, category, listId} of cases) {
    const item={id:"credit_item", title:"Dokumentert medlem", image:"bilder/example.webp",
      imageMeta:{...meta}, description:"Kildebasert medlem."};
    if(kind==="objects") item.objectType="historisk gjenstand";
    const place={id:"credit_"+kind, category, [kind]:[item]};
    if(kind==="structures") place.place_card_profile={schema:"history_go_place_card_profile_v2",
      collection_ids:["people","objects","brands","structures"],reason:"Test av kildebelagt struktur.",verifiedAt:"2026-12-27"};
    const before=JSON.stringify(place);
    const w=make(place);await w.HGPlaceCardCollections.apply(place);
    const list=w.document.getElementById(listId);
    const row=list.querySelector('[data-visual-round-item="credit_item"]');
    assert.ok(row,kind);
    const container=kind==="objects"?row:row.parentElement;
    assert.ok(container.textContent.includes(meta.credit),kind+" credit");
    assert.ok(container.textContent.includes(meta.creator),kind+" author");
    assert.ok(container.textContent.indexOf(meta.credit)<container.textContent.indexOf(meta.creator),kind+" existing credit leads supplemental creator");
    assert.ok(container.textContent.includes(meta.transformation),kind+" modification");
    const anchors=Array.from(container.querySelectorAll("a"));
    const source=anchors.find(a=>a.getAttribute("href")===meta.sourcePage);
    const license=anchors.find(a=>a.getAttribute("href")===meta.licenseUrl);
    assert.ok(source,kind+" source link");
    assert.ok(license,kind+" license link");
    assert.ok(license.textContent.includes(meta.license));
    for(const link of [source,license]){
      assert.equal(link.closest("button"),null,kind+" attribution link must not be inside member button");
      assert.equal(link.rel,"noopener noreferrer");
    }
    assert.equal(JSON.stringify(place),before,kind+" canonical record unchanged");
  }
});

test("collection credits do not invent author or unsafe links and metadata-free previews stay unchanged",async()=>{
  const place={id:"unsafe_credit",category:"historie",historical_events:[
    {id:"unsafe",title:"Kilde",image:"bilder/unsafe.webp",imageMeta:{credit:"<Kilde>",license:"CC BY 4.0",licenseUrl:"javascript:alert(1)",sourcePage:"javascript:alert(2)",transformation:"Utsnitt <test>"}},
    {id:"bare",title:"Uten metadata",image:"bilder/bare.webp"}
  ]};
  const w=make(place);await w.HGPlaceCardCollections.apply(place);
  const list=w.document.getElementById("pcCategoryCollectionList");
  const unsafe=list.querySelector('[data-visual-round-item="unsafe"]').parentElement;
  assert.ok(unsafe.textContent.includes("<Kilde>"));
  assert.ok(unsafe.textContent.includes("Utsnitt <test>"));
  assert.equal(unsafe.querySelector('a[href^="javascript:"]'),null);
  assert.equal(unsafe.querySelector('test'),null);
  const bare=list.querySelector('[data-visual-round-item="bare"]');
  assert.equal(bare.parentElement,list);
  assert.equal(bare.querySelector(".pc-structure-credit"),null);
});

test("compact uncaptioned People corner does not expose a portrait that requires nearby credit", async () => {
  const place={id:"credit_place",category:"musikk"};
  const credited={id:"a",name:"A",placeId:place.id,image:"a.jpg",imageMeta:{adjacentCredit:true,credit:"Photo: Test / Wikimedia"}};
  const ordinary={id:"b",name:"B",placeId:place.id,image:"b.jpg"};
  const w=make(place,{PEOPLE:[credited,ordinary]});
  await w.HGPlaceCardCollections.apply(place);
  const icon=w.document.getElementById("pcPeopleIcon");
  assert.equal(icon.querySelector("img")?.getAttribute("src"),"b.jpg");
  w.PEOPLE=[credited];
  await w.HGPlaceCardCollections.apply(place);
  assert.equal(icon.querySelector("img"),null);
  assert.equal(icon.dataset.collectionItemCount,"1");
  assert.equal(icon.hidden,false);
});


test("compact uncaptioned People corner also excludes a portrait requiring preservation of the whole image", async () => {
  const place={id:"unclipped_place",category:"musikk"};
  const protectedPortrait={id:"a",name:"A",placeId:place.id,image:"a.jpg",imageMeta:{preserveFullImage:true}};
  const ordinary={id:"b",name:"B",placeId:place.id,image:"b.jpg"};
  const w=make(place,{PEOPLE:[protectedPortrait,ordinary]});
  await w.HGPlaceCardCollections.apply(place);
  const icon=w.document.getElementById("pcPeopleIcon");
  assert.equal(icon.querySelector("img")?.getAttribute("src"),"b.jpg");
  w.PEOPLE=[protectedPortrait];
  await w.HGPlaceCardCollections.apply(place);
  assert.equal(icon.querySelector("img"),null);
  assert.equal(icon.dataset.collectionItemCount,"1");
  assert.equal(icon.hidden,false);
});
