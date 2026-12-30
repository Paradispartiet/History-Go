import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const window = {};
const document = { readyState: "loading", addEventListener() {}, querySelector() { return true; } };
vm.runInNewContext(readFileSync(new URL("../js/events/events_loader.js", import.meta.url), "utf8"), { window, document, Intl, Date, URL });
vm.runInNewContext(readFileSync(new URL("../js/ui/area-portal.js", import.meta.url), "utf8"), { window, document, Intl, Date, URL });
const { selectEvents, isCurrent, supportsPlace, isOsloPlace, selectNews, indexCategories, eventCategory, filterCategory } = window.HGAreaPortal;
const now = new Date("2026-12-13T22:30:00Z");
const base = { id: "x", place_id: "barcode", status: "upcoming", start: "2026-12-13", end: "2026-12-13" };
assert.equal(isCurrent(base, now), true);
assert.equal(isCurrent(base, new Date("2026-12-13T23:00:00Z")), false);
assert.equal(isCurrent({ ...base, status: "cancelled" }, now), false);
assert.equal(isCurrent({ ...base, status: "ongoing", end: "2026-12-12" }, now), false);
assert.equal(isCurrent({ ...base, start: "2026-02-30" }, now), false);
assert.equal(isCurrent({ ...base, start: "2026-12-13T20:00:00+01:00", end: "2026-12-13T21:00:00+01:00" }, now), false);
assert.equal(isCurrent({ ...base, start: "2026-12-13T20:00:00+01:00", end: "2026-12-14T01:00:00+01:00" }, now), true);
assert.equal(isCurrent({ ...base, start: "2026-12-13T20:00:00" }, now), false);
assert.equal(selectEvents([base, base, { ...base, id: "b", place_id: "bergen" }], now).length, 1);
assert.equal(selectEvents([base], now, ["olaf_ryes_plass"]).length, 0);
assert.equal(supportsPlace("barcode"), true);
assert.equal(supportsPlace("bergen"), false);
assert.equal(isOsloPlace({sourceFile:"places/by/oslo/places/bislett.json"}), true);
assert.equal(isOsloPlace({sourceFile:"places/by/bergen/places/test.json"}), false);
window.PLACES = [{id:"bislett",sourceFile:"places/by/oslo/places/bislett.json"},{id:"outside",sourceFile:"places/by/bergen/places/test.json"}];
assert.equal(supportsPlace("bislett"), true);
assert.equal(supportsPlace("outside"), false);
assert.equal(selectEvents([{...base,id:"local",place_id:"bislett"}],now).length, 1);
const local = {title:"Local",date:"2026-12-08",url:"artikler/2026-12-08-loekkeveien-fredsaveny-20261205.html"};
assert.equal(selectNews([local,local,{...local,url:"utkast/2026-12-08.html"},{...local,url:"https://elsewhere.example/news"}],"2026-12-13").length,1);
assert.equal(selectNews([{...local,date:"2026-12-14"}],"2026-12-13").length,0);
const index = indexCategories({schema_version:1,area_id:"oslo",articles:[{url:"artikler/ny-oslo-sak.html",category:"Kultur"},{url:"utkast/hemmelig.html",category:"Kultur"},{url:"https://elsewhere.example",category:"Kultur"}]});
assert.equal(Object.keys(index).length,1);
assert.equal(indexCategories({schema_version:1,area_id:"bergen",articles:[]}),null);
assert.equal(indexCategories({schema_version:1,area_id:"oslo",articles:[]}) !== null,true);
assert.equal(selectNews([{...local,url:"artikler/ny-oslo-sak.html"},local],"2026-12-13",index).length,1);
assert.equal(selectNews([local],"2026-12-13",index).length,0);
for (const [category, expected] of [["konsert","music"],["teater","stage"],["utstilling","art"],["kino","film"],["idrett","sport"],["julemarked","market"],["familie","family"],["event","other"]]) assert.equal(eventCategory({category}),expected);
assert.equal(filterCategory([{category:"konsert"},{category:"kino"}],"music").length,1);
assert.equal(filterCategory([{category:"konsert"},{category:"kino"}],"all").length,2);
// The portal uses the original Events manifest and generated runtime, not a second calendar.
const readJson = path => JSON.parse(readFileSync(new URL("../" + path, import.meta.url), "utf8"));
const manifest = readJson("data/events/events_manifest.json");
const canonical = manifest.files.flatMap(file => readJson(file.path));
const runtime = readJson("data/runtime/events-all.json");
const stable = events => events.map(e => JSON.stringify(Object.fromEntries(Object.entries(e).sort(([a],[b]) => a.localeCompare(b))))).sort();
assert.deepEqual(stable(runtime), stable(canonical), "Events runtime must match canonical manifest");
assert.equal(new Set(canonical.map(e => e.id)).size, canonical.length, "unique event IDs");
for (const file of manifest.files) assert.ok(readJson(file.path).every(e => e.place_id === file.entity_id), "events must belong to manifest place");
const places = readJson("data/places/places_index.json");
window.PLACES = places;
const active = selectEvents(runtime,new Date("2026-12-14T04:00:00Z"));
assert.ok(active.some(e => e.place_id === "spikersuppa"), "ongoing season visible");
assert.ok(active.some(e => e.place_id === "trefoldighetskirken"), "existing concert venue visible");
assert.ok(active.some(e => e.place_id === "oslo_domkirke"), "existing cathedral visible");
assert.ok(active.filter(e => e.verified_at === "2026-12-14").every(e => /^https:\/\//.test(e.source_url)), "new events require HTTPS source");
assert.ok(!active.some(e => e.id === "evt_barcode_2026_03_21_001"), "expired sample excluded");
// Verify the same clock logic used by the original Events API.
assert.equal(window.HGEvents.isCurrent({...base,end:"2026-12-12"},+now),false);
assert.equal(isCurrent({...base,start:"2026-12-15",end:"2026-12-14"},now),false);
assert.equal(isCurrent({...base,start:"2026-12-13T23:00:00+01:00",end:"2026-12-13T22:00:00+01:00"},now),false);
window.HGEvents.all = [base,{...base,id:"expired",end:"2026-12-12"},{...base,id:"cancelled",status:"cancelled"}];
assert.equal(window.HGEvents.getCurrent(+now).length,1);
for (const file of manifest.files) {
  const payload = readJson("data/runtime/place-open/" + file.entity_id + ".json");
  assert.deepEqual(stable(payload.events),stable(canonical.filter(e=>e.place_id===file.entity_id)), "place payload parity: "+file.entity_id);
}
// V55: reviewed Dansens Hus in-house performances.
const v55 = canonical.filter(e => e.place_id === "dansens_hus_oslo");
assert.equal(v55.length,54);
assert.equal(new Set(v55.map(e => e.title)).size,15);
assert.ok(v55.every(e => e.category === "dans" && e.end === "" && /^https:\/\/www\.dansenshus\.com\/forestillinger\//.test(e.source_url) && /^(Hovedscenen|Studioscenen), Vulkan 1\./.test(e.description)));
assert.ok(v55.every(e => e.start.slice(5,10) < "03-28" ? e.start.endsWith("+01:00") : e.start.endsWith("+02:00")));
assert.equal(v55.filter(e => e.title === "Wonder").length,5);
assert.equal(v55.filter(e => e.title === "BLITZ KIDZ").length,7);
assert.equal(filterCategory(v55,"stage").length,54);
// V56: Schous Kulturbryggeri, January and February 2027.
const riksscena = canonical.filter(e => e.id.startsWith("evt_auto_riksscenen_") && e.verified_at === "2026-12-27" && /^2027-0[12]-/.test(e.start));
assert.equal(riksscena.length, 32);
assert.ok(riksscena.every(e => e.place_id === "riksscenen" && e.source_url.startsWith("https://riksscena.no/arrangementer/") && e.start.endsWith("+01:00")));
assert.equal(new Set(riksscena.map(e => e.start)).size, 32);
assert.deepEqual(riksscena.filter(e => e.title.startsWith("ROM for alle")).map(e => e.start).sort(), ["2027-02-05T18:00:00+01:00", "2027-02-05T20:30:00+01:00"]);
assert.deepEqual(riksscena.filter(e => e.title.startsWith("Kantelesymposium")).map(e => e.start).sort(), ["2027-01-21T13:00:00+01:00", "2027-01-22T09:30:00+01:00"]);
assert.equal(selectEvents(riksscena, new Date("2027-01-01T00:00:00Z"), ["riksscenen"]).length, 32);
// V57: distinct programmes can share a venue and start time.
const spring57 = canonical.filter(e => e.place_id === "riksscenen" && /^2027-0[3-6]-/.test(e.start) && e.verified_at === "2026-12-27");
assert.equal(spring57.length, 41);
assert.equal(new Set(spring57.map(e => e.source_url)).size, 41);
assert.ok(spring57.every(e => e.source_url.startsWith("https://riksscena.no/arrangementer/") && e.start.endsWith(e.start.slice(0,10) < "2027-03-28" ? "+01:00" : "+02:00")));
const visible57 = selectEvents(spring57, new Date("2027-03-01T00:00:00Z"), ["riksscenen"]);
assert.equal(visible57.length, 41);
for (const start of ["2027-03-05T20:00:00+01:00", "2027-04-24T20:00:00+02:00"]) {
  assert.equal(new Set(visible57.filter(e => e.start === start).map(e => e.title)).size, 2);
}
// V58: Folketeateret's individually scheduled musicals.
const folk58 = canonical.filter(e => e.place_id === "folketeateret" && e.verified_at === "2026-12-27");
assert.equal(folk58.length, 62);
assert.equal(new Set(folk58.map(e => e.start)).size, 62);
assert.ok(folk58.every(e => e.source_url.startsWith("https://www.folketeateret.no/forestilling/") && e.start.endsWith(e.start.slice(0,10) < "2027-03-28" || e.start.slice(0,10) >= "2027-10-31" ? "+01:00" : "+02:00")));
assert.equal(filterCategory(folk58, "stage").length, 62);
assert.equal(selectEvents(folk58, new Date("2027-01-01T00:00:00Z"), ["folketeateret"]).length, 62);
assert.deepEqual(folk58.filter(e => e.start.startsWith("2027-04-17")).map(e => e.start).sort(), ["2027-04-17T14:30:00+02:00", "2027-04-17T19:30:00+02:00"]);
// V59: Oslo Nye Hovedscenen only, including both Treholt calendar months.
const osloNye59 = canonical.filter(e => e.place_id === "oslo_nye_teater_hovedscenen" && e.verified_at === "2026-12-27");
assert.equal(osloNye59.length, 43);
assert.equal(new Set(osloNye59.map(e => e.start)).size, 43);
assert.ok(osloNye59.every(e => e.source_url.startsWith("https://oslonye.no/forestillinger/") && e.additional_source_urls.some(url => url.startsWith("https://www.ticketmaster.no/artist/"))));
assert.equal(filterCategory(osloNye59, "family").length, 2);
assert.equal(filterCategory(osloNye59, "stage").length, 41);
assert.equal(selectEvents(osloNye59, new Date("2026-12-27T00:00:00Z"), ["oslo_nye_teater_hovedscenen"]).length, 43);
assert.equal(osloNye59.filter(e => e.title === "Treholt" && e.start.startsWith("2027-04-") && e.start.endsWith("+02:00")).length, 11);
assert.ok(osloNye59.some(e => e.title === "Treholt" && e.start === "2027-02-20T14:00:00+01:00"));
// V60: Chat Noir, local ticket times. Exclude the three ÅsEnsemblet cancellation notices.
const chatNoir60 = canonical.filter(e => e.place_id === "chat_noir" && e.verified_at === "2026-12-27");
assert.equal(chatNoir60.length, 80);
assert.equal(new Set(chatNoir60.map(e => e.start)).size, 80);
assert.equal(new Set(chatNoir60.map(e => e.source_url)).size, 80);
assert.ok(chatNoir60.every(e => e.source_url.startsWith("https://www.ticketmaster.no/event/") && !e.title.includes("ÅsEnsemblet")));
assert.equal(selectEvents(chatNoir60, new Date("2026-12-27T00:00:00Z"), ["chat_noir"]).length, 80);
assert.equal(chatNoir60.filter(e => e.start.startsWith("2027-03-06T")).length, 3);
assert.equal(chatNoir60.filter(e => e.start.endsWith("+02:00")).length, 16);
assert.ok(chatNoir60.some(e => e.title.startsWith("duoRETRO") && e.start === "2027-01-17T18:00:00+01:00"));

// V61: Edderkoppen Scene. Preserve matinees and local time across the March clock change.
const edderkoppen61 = canonical.filter(e => e.place_id === "edderkoppen_scene" && e.verified_at === "2026-12-27");
assert.equal(edderkoppen61.length, 35);
assert.equal(new Set(edderkoppen61.map(e => e.start)).size, 35);
assert.equal(new Set(edderkoppen61.map(e => e.source_url)).size, 35);
assert.ok(edderkoppen61.every(e => e.source_url.startsWith("https://www.ticketmaster.no/event/") && e.start.endsWith(e.start.startsWith("2027-04-") ? "+02:00" : "+01:00")));
assert.equal(selectEvents(edderkoppen61, new Date("2026-12-27T00:00:00Z"), ["edderkoppen_scene"]).length, 35);
assert.equal(filterCategory(edderkoppen61, "family").length, 20);
assert.deepEqual(edderkoppen61.filter(e => e.start.startsWith("2027-03-06T")).map(e => e.start.slice(11, 16)), ["11:30", "14:00", "19:00"]);

// V62: Latter Oslo, including simultaneous performances in distinct rooms.
const latter62 = canonical.filter(e => e.place_id === "latter" && e.verified_at === "2026-12-28");
assert.equal(latter62.length, 180);
assert.equal(new Set(latter62.map(e => e.title)).size, 24);
assert.equal(new Set(latter62.map(e => e.start + e.description.split(".")[0])).size, 180);
assert.ok(latter62.every(e => new URL(e.source_url).searchParams.get("locationId") === "2650"));
assert.equal(latter62.filter(e => e.start.endsWith("+02:00")).length, 50);
assert.equal(selectEvents(latter62, new Date("2026-12-28T00:00:00Z"), ["latter"]).length, 180);

// V63: confirmed host theatre dates only. Black Box is off-site in spring 2027.
const svart63 = canonical.filter(e => e.id.startsWith("evt_auto_grusomhetens_teater_svart_og_hvit_natt_2027") && e.verified_at === "2026-12-28");
assert.deepEqual(svart63.map(e => e.valid_through), ["2027-01-29", "2027-01-30", "2027-02-02", "2027-02-03", "2027-02-05"]);
assert.ok(svart63.every(e => e.start === e.valid_through + "T19:00:00+01:00" && e.end === e.valid_through + "T21:00:00+01:00"));
assert.equal(selectEvents(svart63, new Date("2026-12-28T00:00:00Z"), ["grusomhetens_teater"]).length, 5);
assert.equal(selectEvents(svart63, new Date("2026-12-28T00:00:00Z"), ["black_box_teater"]).length, 0);

// V64: Hamlet at Teater Manu in Oslo, excluding touring performances.
const manu64 = canonical.filter(e => e.place_id === "teater_manu" && e.verified_at === "2026-12-28");
assert.deepEqual(manu64.map(e => e.start), ["2027-04-22T18:00:00+02:00", "2027-04-23T18:00:00+02:00"]);
assert.ok(manu64.every(e => e.title === "Hamlet" && e.source_url === "https://teatermanu.no/produksjoner/hamlet/"));
assert.deepEqual(manu64.map(e => e.additional_source_urls[0].split("-").pop()), ["2040317", "2040326"]);
assert.equal(selectEvents(manu64, new Date("2026-12-28T00:00:00Z"), ["teater_manu"]).length, 2);

// V65: Kloden Pilotscenen, all five productions with school-only shows labeled.
const kloden65 = canonical.filter(e => e.place_id === "kloden_teater_pilotscenen" && e.verified_at === "2026-12-28");
assert.equal(kloden65.length, 25);
assert.equal(new Set(kloden65.map(e => e.title)).size, 5);
assert.equal(new Set(kloden65.map(e => e.start)).size, 25);
assert.equal(new Set(kloden65.map(e => e.source_url)).size, 5);
assert.ok(kloden65.every(e => e.source_url.startsWith("https://www.kloden.no/program/") && e.description.startsWith("Pilotscenen.")));
assert.equal(kloden65.filter(e => e.start.endsWith("+02:00")).length, 8);
assert.equal(kloden65.filter(e => e.description.includes("skoleforestilling")).length, 4);
assert.equal(filterCategory(kloden65, "family").length, 14);
assert.equal(selectEvents(kloden65, new Date("2026-12-28T00:00:00Z"), ["kloden_teater_pilotscenen"]).length, 25);

// V66: Dramatikkens hus at Tøyenbekken 34. No dated Intimscenen listings in source audit.
const dh66 = canonical.filter(e => e.place_id === "dramatikkens_hus" && e.verified_at === "2026-12-28");
assert.deepEqual(dh66.map(e => e.start), ["2027-01-04T09:30:00+01:00", "2027-01-28T17:00:00+01:00"]);
assert.ok(dh66.every(e => e.source_url.startsWith("https://www.dramatikkenshus.no/kalender/") && e.end === ""));
assert.equal(selectEvents(dh66, new Date("2026-12-28T00:00:00Z"), ["dramatikkens_hus"]).length, 2);
assert.equal(selectEvents(dh66, new Date("2026-12-28T00:00:00Z"), ["det_andre_teatret_intimscenen"]).length, 0);

// V67: Det Andre Teatret, Hovedscenen, January 2027 only.
const dat67 = canonical.filter(e => e.place_id === "det_andre_teatret" && e.start.startsWith("2027-01-") && e.verified_at === "2026-12-29");
assert.deepEqual(dat67.map(e => e.start), ["2027-01-08T19:00:00+01:00","2027-01-08T21:00:00+01:00","2027-01-09T19:00:00+01:00","2027-01-12T19:00:00+01:00","2027-01-13T19:00:00+01:00","2027-01-14T19:00:00+01:00","2027-01-15T19:00:00+01:00","2027-01-15T21:00:00+01:00","2027-01-16T13:00:00+01:00","2027-01-16T19:00:00+01:00","2027-01-16T22:00:00+01:00","2027-01-18T19:00:00+01:00","2027-01-19T19:00:00+01:00","2027-01-20T19:00:00+01:00","2027-01-22T19:00:00+01:00","2027-01-22T21:00:00+01:00","2027-01-23T13:00:00+01:00","2027-01-23T18:30:00+01:00","2027-01-23T21:00:00+01:00","2027-01-26T19:00:00+01:00","2027-01-27T19:00:00+01:00","2027-01-28T19:00:00+01:00","2027-01-29T19:00:00+01:00","2027-01-29T21:00:00+01:00","2027-01-30T13:00:00+01:00","2027-01-30T19:00:00+01:00","2027-01-30T22:00:00+01:00","2027-01-31T19:00:00+01:00"]);
assert.equal(new Set(dat67.map(e => e.title)).size, 12);
assert.equal(filterCategory(dat67, "family").length, 3);
assert.equal(dat67.filter(e => e.tags.includes("kurs")).length, 1);
assert.ok(dat67.every(e => e.description.startsWith("Hovedscenen.") && e.end === "" && e.source_url.startsWith("https://detandreteatret.no/program")));
assert.equal(selectEvents(dat67, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret"]).length, 28);
assert.equal(selectEvents(dat67, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret_intimscenen"]).length, 0);

// V68: Det Andre Teatret, Hovedscenen, confirmed non-conflicting February listings.
const dat68 = canonical.filter(e => e.place_id === "det_andre_teatret" && e.start.startsWith("2027-02-") && e.verified_at === "2026-12-29");
assert.deepEqual(dat68.map(e => e.start), ["2027-02-02T19:00:00+01:00","2027-02-03T19:00:00+01:00","2027-02-04T19:00:00+01:00","2027-02-05T19:00:00+01:00","2027-02-05T22:00:00+01:00","2027-02-06T13:00:00+01:00","2027-02-06T19:00:00+01:00","2027-02-06T21:00:00+01:00","2027-02-09T19:00:00+01:00","2027-02-10T19:00:00+01:00","2027-02-11T19:00:00+01:00","2027-02-12T19:00:00+01:00","2027-02-12T21:00:00+01:00","2027-02-13T13:00:00+01:00","2027-02-13T18:30:00+01:00","2027-02-13T21:00:00+01:00","2027-02-16T19:00:00+01:00","2027-02-17T19:00:00+01:00","2027-02-18T19:00:00+01:00","2027-02-19T19:00:00+01:00","2027-02-19T21:00:00+01:00","2027-02-20T19:00:00+01:00","2027-02-20T22:00:00+01:00","2027-02-24T19:00:00+01:00","2027-02-26T19:00:00+01:00","2027-02-26T21:00:00+01:00","2027-02-27T18:30:00+01:00","2027-02-27T21:00:00+01:00"]);
assert.equal(new Set(dat68.map(e => e.title)).size, 14);
assert.equal(filterCategory(dat68, "family").length, 2);
assert.ok(dat68.every(e => e.description.startsWith("Hovedscenen.") && e.end === "" && e.source_url.startsWith("https://detandreteatret.no/program/side/")));
assert.equal(selectEvents(dat68, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret"]).length, 28);
assert.equal(selectEvents(dat68, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret_intimscenen"]).length, 0);

// V69: Det Andre Teatret Hovedscenen, March 2027, excluding conflicting listings.
const dat69 = canonical.filter(e => e.place_id === "det_andre_teatret" && e.start.startsWith("2027-03-") && e.verified_at === "2026-12-29");
assert.deepEqual(dat69.map(e => e.start), ["2027-03-04T19:00:00+01:00","2027-03-05T19:00:00+01:00","2027-03-05T21:00:00+01:00","2027-03-06T19:00:00+01:00","2027-03-06T22:00:00+01:00","2027-03-09T12:00:00+01:00","2027-03-10T19:00:00+01:00","2027-03-11T19:00:00+01:00","2027-03-12T19:00:00+01:00","2027-03-12T21:00:00+01:00","2027-03-13T13:00:00+01:00","2027-03-13T21:00:00+01:00","2027-03-16T19:00:00+01:00","2027-03-17T19:00:00+01:00","2027-03-18T19:00:00+01:00","2027-03-19T19:00:00+01:00","2027-03-19T21:00:00+01:00","2027-03-20T13:00:00+01:00","2027-03-20T19:00:00+01:00","2027-03-20T22:00:00+01:00","2027-03-22T18:00:00+01:00","2027-03-22T21:00:00+01:00","2027-03-23T18:00:00+01:00","2027-03-23T21:00:00+01:00","2027-03-24T19:00:00+01:00","2027-03-31T19:00:00+02:00"]);
assert.equal(new Set(dat69.map(e => e.title)).size, 12);
assert.equal(filterCategory(dat69, "family").length, 2);
assert.equal(dat69.filter(e => e.title === "Murder, she improvised").length, 5);
assert.ok(dat69.every(e => e.description.startsWith("Hovedscenen.") && e.end === "" && e.source_url.startsWith("https://detandreteatret.no/program/side/")));
assert.equal(selectEvents(dat69, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret"]).length, 26);
assert.equal(selectEvents(dat69, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret_intimscenen"]).length, 0);

// V70: Det Andre Teatret Hovedscenen, April 2027.
const dat70 = canonical.filter(e => e.place_id === "det_andre_teatret" && e.start.startsWith("2027-04-") && e.verified_at === "2026-12-29");
assert.deepEqual(dat70.map(e => e.start), ["2027-04-02T19:00:00+02:00","2027-04-02T21:00:00+02:00","2027-04-03T18:30:00+02:00","2027-04-03T21:00:00+02:00","2027-04-06T19:00:00+02:00","2027-04-07T19:00:00+02:00","2027-04-09T19:00:00+02:00","2027-04-09T21:00:00+02:00","2027-04-10T19:00:00+02:00","2027-04-10T22:00:00+02:00","2027-04-13T19:00:00+02:00","2027-04-14T19:00:00+02:00","2027-04-15T19:00:00+02:00","2027-04-16T19:00:00+02:00","2027-04-16T21:00:00+02:00","2027-04-17T19:00:00+02:00","2027-04-17T21:00:00+02:00","2027-04-20T19:00:00+02:00","2027-04-21T19:00:00+02:00","2027-04-23T19:00:00+02:00","2027-04-23T21:00:00+02:00","2027-04-27T19:00:00+02:00","2027-04-28T19:00:00+02:00","2027-04-30T19:00:00+02:00","2027-04-30T21:00:00+02:00"]);
assert.equal(new Set(dat70.map(e => e.title)).size, 11);
assert.equal(dat70.filter(e => e.title === "Almost Ibsen" && e.tags.includes("engelsk")).length, 1);
assert.equal(dat70.filter(e => e.title === "Nær sagt Ibsen").length, 2);
assert.ok(dat70.every(e => e.start.endsWith("+02:00") && e.description.startsWith("Hovedscenen.") && e.end === "" && e.source_url.startsWith("https://detandreteatret.no/program/side/")));
assert.equal(selectEvents(dat70, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret"]).length, 25);
assert.equal(selectEvents(dat70, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret_intimscenen"]).length, 0);

// V71: Det Andre Teatret Hovedscenen, May and June 2027.
const dat71 = canonical.filter(e => e.place_id === "det_andre_teatret" && /^2027-0[56]-/.test(e.start) && e.verified_at === "2026-12-29");
assert.deepEqual(dat71.map(e => e.start), ["2027-05-14T19:00:00+02:00","2027-05-14T21:00:00+02:00","2027-05-15T22:00:00+02:00","2027-05-21T19:00:00+02:00","2027-05-21T21:00:00+02:00","2027-05-22T18:30:00+02:00","2027-05-22T21:00:00+02:00","2027-05-28T19:00:00+02:00","2027-05-28T21:00:00+02:00","2027-05-29T18:00:00+02:00","2027-05-29T21:00:00+02:00","2027-06-04T19:00:00+02:00","2027-06-04T21:00:00+02:00"]);
assert.equal(new Set(dat71.map(e => e.title)).size, 6);
assert.equal(dat71.filter(e => e.title === "Lørdagsrådet improviserer løsninger!").length, 2);
assert.ok(dat71.every(e => e.start.endsWith("+02:00") && e.description.startsWith("Hovedscenen.") && e.end === "" && e.source_url.startsWith("https://detandreteatret.no/program/side/")));
assert.equal(selectEvents(dat71, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret"]).length, 13);
assert.equal(selectEvents(dat71, new Date("2026-12-29T00:00:00Z"), ["det_andre_teatret_intimscenen"]).length, 0);

// V72: January 2027, Centralteatret physical complex, three stages.
const central72 = canonical.filter(e => e.place_id === "centralteatret" && e.start.startsWith("2027-01-") && e.verified_at === "2026-12-30" && e.source_url.startsWith("https://oslonye.no/forestillinger/"));
assert.deepEqual(central72.map(e=>e.id), ["evt_auto_centralteatret_mette_prinsesse_pa_evig_prove_20270109_2000","evt_auto_centralteatret_trott_20270113_1800","evt_auto_centralteatret_trott_20270115_1800","evt_auto_centralteatret_cabaret_club_2_20270115_2000","evt_auto_centralteatret_trott_20270116_1800","evt_auto_centralteatret_tipsy_ibsen_2_20270116_2000","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270122_2000","evt_auto_centralteatret_kikis_burly_q_2_20270123_2000","evt_auto_centralteatret_bestemorungen_20270128_1800","evt_auto_centralteatret_dracula_20270128_1900","evt_auto_centralteatret_dracula_20270129_1900","evt_auto_centralteatret_mette_prinsesse_pa_evig_prove_20270129_2000","evt_auto_centralteatret_dracula_20270130_1900","evt_auto_centralteatret_mette_prinsesse_pa_evig_prove_20270130_2000"]);
assert.equal(new Set(central72.map(e=>e.title)).size, 8);
assert.equal(central72.filter(e=>e.description.startsWith("Centralteatret.")).length, 3);
assert.equal(central72.filter(e=>e.description.startsWith("Caféscenen.")).length, 3);
assert.equal(central72.filter(e=>e.description.startsWith("Teaterkjelleren.")).length, 8);
assert.ok(central72.every(e=>e.start.endsWith("+01:00") && e.end === "" && e.source_url.startsWith("https://oslonye.no/forestillinger/")));
assert.equal(selectEvents(central72, new Date("2026-12-30T00:00:00Z"), ["centralteatret"]).length, 14);

// V73: February programme plus one January supplement from official ticket vendor.
const central73 = canonical.filter(e=>["evt_auto_centralteatret_snl_sketchy_night_live_20270127_2000","evt_auto_centralteatret_knutsen_ludvigsen_20270206_1500","evt_auto_centralteatret_knutsen_ludvigsen_20270212_1800","evt_auto_centralteatret_cabaret_club_2_20270212_2000","evt_auto_centralteatret_knutsen_ludvigsen_20270213_1300","evt_auto_centralteatret_knutsen_ludvigsen_20270213_1500","evt_auto_centralteatret_snl_sketchy_night_live_20270217_2000","evt_auto_centralteatret_kikis_burly_q_2_20270219_2100","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270220_2000","evt_auto_centralteatret_mysteriet_myrna_vep_20270225_1900","evt_auto_centralteatret_mysteriet_myrna_vep_20270226_1900","evt_auto_centralteatret_knutsen_ludvigsen_20270227_1430","evt_auto_centralteatret_mysteriet_myrna_vep_20270227_1800","evt_auto_centralteatret_tipsy_ibsen_2_20270227_2030"].includes(e.id));
assert.deepEqual(central73.map(e=>e.id), ["evt_auto_centralteatret_snl_sketchy_night_live_20270127_2000","evt_auto_centralteatret_knutsen_ludvigsen_20270206_1500","evt_auto_centralteatret_knutsen_ludvigsen_20270212_1800","evt_auto_centralteatret_cabaret_club_2_20270212_2000","evt_auto_centralteatret_knutsen_ludvigsen_20270213_1300","evt_auto_centralteatret_knutsen_ludvigsen_20270213_1500","evt_auto_centralteatret_snl_sketchy_night_live_20270217_2000","evt_auto_centralteatret_kikis_burly_q_2_20270219_2100","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270220_2000","evt_auto_centralteatret_mysteriet_myrna_vep_20270225_1900","evt_auto_centralteatret_mysteriet_myrna_vep_20270226_1900","evt_auto_centralteatret_knutsen_ludvigsen_20270227_1430","evt_auto_centralteatret_mysteriet_myrna_vep_20270227_1800","evt_auto_centralteatret_tipsy_ibsen_2_20270227_2030"]);
assert.equal(central73.filter(e=>e.start.startsWith("2027-02-")).length,13);
assert.equal(central73.filter(e=>e.category==="familie").length,5);
assert.equal(filterCategory(central73,"family").length,5);
assert.equal(central73.filter(e=>e.source==="Ticketmaster" && e.title==="SNL – Sketchy Night Live").length,2);
assert.ok(central73.every(e=>e.place_id==="centralteatret" && e.start.endsWith("+01:00") && e.end===""));
assert.equal(selectEvents(central73, new Date("2026-12-30T00:00:00Z"), ["centralteatret"]).length,14);

// V74: corroborated March programme for Centralteatret.
const central74 = canonical.filter(e=>e.place_id==="centralteatret" && e.start.startsWith("2027-03-") && e.verified_at==="2026-12-30");
assert.deepEqual(central74.map(e=>e.id), ["evt_auto_centralteatret_knutsen_ludvigsen_20270302_1100","evt_auto_centralteatret_mysteriet_myrna_vep_20270303_1900","evt_auto_centralteatret_mysteriet_myrna_vep_20270304_1900","evt_auto_centralteatret_mysteriet_myrna_vep_20270305_1900","evt_auto_centralteatret_knutsen_ludvigsen_20270306_1500","evt_auto_centralteatret_mysteriet_myrna_vep_20270306_1900","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270306_2100","evt_auto_centralteatret_knutsen_ludvigsen_20270309_1100","evt_auto_centralteatret_mysteriet_myrna_vep_20270310_1900","evt_auto_centralteatret_mysteriet_myrna_vep_20270311_1900","evt_auto_centralteatret_mysteriet_myrna_vep_20270312_1900","evt_auto_centralteatret_knutsen_ludvigsen_20270313_1430","evt_auto_centralteatret_mysteriet_myrna_vep_20270313_1800","evt_auto_centralteatret_tipsy_ibsen_2_20270313_2030","evt_auto_centralteatret_knutsen_ludvigsen_20270316_1100","evt_auto_centralteatret_mysteriet_myrna_vep_20270317_1900","evt_auto_centralteatret_bestemorungen_20270317_2100","evt_auto_centralteatret_mysteriet_myrna_vep_20270318_1900","evt_auto_centralteatret_snl_sketchy_night_live_20270318_2100","evt_auto_centralteatret_mysteriet_myrna_vep_20270319_1900","evt_auto_centralteatret_kikis_burly_q_2_20270319_2100","evt_auto_centralteatret_knutsen_ludvigsen_20270320_1500","evt_auto_centralteatret_mysteriet_myrna_vep_20270320_1800","evt_auto_centralteatret_lys_i_forste_etasje_20270331_1900"]);
assert.equal(central74.filter(e=>e.title==="Mysteriet Myrna Vep").length,12);
assert.equal(filterCategory(central74,"family").length,6);
assert.equal(central74.filter(e=>e.description.startsWith("Teaterkjelleren.")).length,6);
assert.equal(central74.filter(e=>e.start.endsWith("+01:00")).length,23);
assert.equal(central74.filter(e=>e.start.endsWith("+02:00")&&e.title==="Lys i første etasje").length,1);
assert.equal(central74.filter(e=>e.source==="Ticketmaster").length,1);
assert.ok(central74.every(e=>e.end===""));
assert.equal(selectEvents(central74, new Date("2026-12-30T00:00:00Z"), ["centralteatret"]).length,24);

// V75: April programme, including vendor-confirmed premiere and extra shows.
const central75 = canonical.filter(e=>e.place_id==="centralteatret" && e.start.startsWith("2027-04-") && e.verified_at==="2026-12-30");
assert.deepEqual(central75.map(e=>e.id), ["evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270401_2000","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270402_1800","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270402_2100","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270403_1800","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270403_2100","evt_auto_centralteatret_lys_i_forste_etasje_20270407_1900","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270408_1800","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270408_2100","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270409_1800","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270409_2100","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270410_1800","evt_auto_centralteatret_jeg_tror_jeg_elsker_deg_nora_20270410_2100","evt_auto_centralteatret_lys_i_forste_etasje_20270414_1900","evt_auto_centralteatret_cabaret_club_2_20270416_2000","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270417_2000","evt_auto_centralteatret_the_rocky_horror_show_20270421_1900","evt_auto_centralteatret_the_rocky_horror_show_20270422_1900","evt_auto_centralteatret_the_rocky_horror_show_20270423_1900","evt_auto_centralteatret_kikis_burly_q_2_20270423_2100","evt_auto_centralteatret_the_rocky_horror_show_20270424_1800","evt_auto_centralteatret_the_rocky_horror_show_20270428_1900","evt_auto_centralteatret_the_rocky_horror_show_20270429_1900","evt_auto_centralteatret_the_rocky_horror_show_20270430_1900"]);
assert.equal(central75.filter(e=>e.title==="Jeg tror jeg elsker deg, Nora"&&e.category==="standup"&&e.source==="Ticketmaster").length,11);
assert.equal(central75.filter(e=>e.description.includes("Ekstraforestilling.")).length,9);
assert.equal(central75.filter(e=>e.description.includes("få eller ingen ledige billetter")).length,1);
assert.equal(central75.filter(e=>e.title==="The Rocky Horror Show").length,7);
assert.equal(central75.filter(e=>e.description.startsWith("Teaterkjelleren.")).length,5);
assert.ok(central75.every(e=>e.start.endsWith("+02:00")&&e.end===""));
assert.equal(selectEvents(central75,new Date("2026-12-30T00:00:00Z"),["centralteatret"]).length,23);

// V76: May–December programme and February concert supplement.
const central76 = canonical.filter(e=>["evt_auto_centralteatret_harr_hartberg_20270211_2000","evt_auto_centralteatret_the_rocky_horror_show_20270505_1900","evt_auto_centralteatret_the_rocky_horror_show_20270507_1900","evt_auto_centralteatret_the_rocky_horror_show_20270508_1800","evt_auto_centralteatret_tipsy_ibsen_2_20270508_2030","evt_auto_centralteatret_harr_hartberg_20270513_2100","evt_auto_centralteatret_cabaret_club_2_20270521_2100","evt_auto_centralteatret_kikis_burly_q_2_20270522_2100","evt_auto_centralteatret_tipsy_ibsen_2_20270814_2000","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270820_2000","evt_auto_centralteatret_kikis_burly_q_2_20270821_2000","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270910_2000","evt_auto_centralteatret_tipsy_ibsen_2_20270911_2030","evt_auto_centralteatret_kikis_burly_q_2_20270918_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271016_2030","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20271023_2100","evt_auto_centralteatret_tipsy_ibsen_2_20271106_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271112_2030","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20271113_2000","evt_auto_centralteatret_kikis_burly_q_2_20271126_2000","evt_auto_centralteatret_tipsy_ibsen_2_20271208_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271209_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271217_2030","evt_auto_centralteatret_kikis_burly_q_2_20271218_2000"].includes(e.id));
assert.deepEqual(central76.map(e=>e.id), ["evt_auto_centralteatret_harr_hartberg_20270211_2000","evt_auto_centralteatret_the_rocky_horror_show_20270505_1900","evt_auto_centralteatret_the_rocky_horror_show_20270507_1900","evt_auto_centralteatret_the_rocky_horror_show_20270508_1800","evt_auto_centralteatret_tipsy_ibsen_2_20270508_2030","evt_auto_centralteatret_harr_hartberg_20270513_2100","evt_auto_centralteatret_cabaret_club_2_20270521_2100","evt_auto_centralteatret_kikis_burly_q_2_20270522_2100","evt_auto_centralteatret_tipsy_ibsen_2_20270814_2000","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270820_2000","evt_auto_centralteatret_kikis_burly_q_2_20270821_2000","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20270910_2000","evt_auto_centralteatret_tipsy_ibsen_2_20270911_2030","evt_auto_centralteatret_kikis_burly_q_2_20270918_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271016_2030","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20271023_2100","evt_auto_centralteatret_tipsy_ibsen_2_20271106_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271112_2030","evt_auto_centralteatret_the_one_where_everyone_drinks_2_20271113_2000","evt_auto_centralteatret_kikis_burly_q_2_20271126_2000","evt_auto_centralteatret_tipsy_ibsen_2_20271208_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271209_2030","evt_auto_centralteatret_tipsy_ibsen_2_20271217_2030","evt_auto_centralteatret_kikis_burly_q_2_20271218_2000"]);
assert.equal(central76.filter(e=>e.title==="Tipsy Ibsen").length,9);
assert.equal(central76.filter(e=>e.title==="Harr & Hartberg" && e.category==="konsert" && e.source==="Ticketmaster").length,2);
assert.equal(central76.filter(e=>e.description.startsWith("Centralteatret.")).length,3);
assert.equal(central76.filter(e=>e.start.endsWith("+01:00")).length,9);
assert.equal(central76.filter(e=>e.start.endsWith("+02:00")).length,15);
assert.ok(central76.every(e=>e.place_id==="centralteatret" && e.end===""));
assert.equal(selectEvents(central76,new Date("2026-12-30T00:00:00Z"),["centralteatret"]).length,24);

// V77: Nordic Black Theatre / Cafeteatret, public stage performances Jan–Mar 2027.
const nbt77 = canonical.filter(e=>e.place_id === "nordic_black_theatre_cafeteatret" && ["evt_auto_nordic_black_theatre_cafeteatret_pa_tide_a_si_det_20270108_1700","evt_auto_nordic_black_theatre_cafeteatret_pa_tide_a_si_det_20270108_2000","evt_auto_nordic_black_theatre_cafeteatret_dr_daffodil_20270116_1930","evt_auto_nordic_black_theatre_cafeteatret_inn_i_noe_annet_20270119_1900","evt_auto_nordic_black_theatre_cafeteatret_inn_i_noe_annet_20270120_1900","evt_auto_nordic_black_theatre_cafeteatret_dreamgirl_20270126_1930","evt_auto_nordic_black_theatre_cafeteatret_dreamgirl_20270128_1930","evt_auto_nordic_black_theatre_cafeteatret_sorg_i_dag_20270205_2000","evt_auto_nordic_black_theatre_cafeteatret_sorg_i_dag_20270206_2000","evt_auto_nordic_black_theatre_cafeteatret_most_difficult_job_20270218_1930","evt_auto_nordic_black_theatre_cafeteatret_most_difficult_job_20270219_1930","evt_auto_nordic_black_theatre_cafeteatret_kleopatra_20270220_2000","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270304_1900","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270305_1900","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270311_1900","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270312_1900","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270313_1900","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270318_1900","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270319_1900","evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270320_1900"].includes(e.id));
assert.deepEqual(nbt77.map(e=>[e.id,e.start]), [["evt_auto_nordic_black_theatre_cafeteatret_pa_tide_a_si_det_20270108_1700","2027-01-08T17:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_pa_tide_a_si_det_20270108_2000","2027-01-08T20:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_dr_daffodil_20270116_1930","2027-01-16T19:30:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_inn_i_noe_annet_20270119_1900","2027-01-19T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_inn_i_noe_annet_20270120_1900","2027-01-20T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_dreamgirl_20270126_1930","2027-01-26T19:30:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_dreamgirl_20270128_1930","2027-01-28T19:30:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_sorg_i_dag_20270205_2000","2027-02-05T20:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_sorg_i_dag_20270206_2000","2027-02-06T20:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_most_difficult_job_20270218_1930","2027-02-18T19:30:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_most_difficult_job_20270219_1930","2027-02-19T19:30:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_kleopatra_20270220_2000","2027-02-20T20:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270304_1900","2027-03-04T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270305_1900","2027-03-05T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270311_1900","2027-03-11T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270312_1900","2027-03-12T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270313_1900","2027-03-13T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270318_1900","2027-03-18T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270319_1900","2027-03-19T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_ivars_kro_20270320_1900","2027-03-20T19:00:00+01:00"]]);
assert.equal(nbt77.length,20);
assert.equal(new Set(nbt77.map(e=>e.title)).size,8);
assert.equal(nbt77.filter(e=>e.title.startsWith("Ivars Kro")).length,8);
assert.equal(nbt77.filter(e=>e.category==="dans").length,1);
assert.equal(nbt77.filter(e=>e.end.endsWith("T21:10:00+01:00")).length,2);
assert.ok(nbt77.every(e=>e.source_url.startsWith("https://www.nordicblacktheatre.no/program/") && e.start.endsWith("+01:00") && e.description.startsWith("Cafeteatret, Hollendergata 8.")));
assert.equal(selectEvents(nbt77,new Date("2026-12-30T00:00:00Z"),["nordic_black_theatre_cafeteatret"]).length,20);

// V78: Cafeteatret public concerts and exhibition opening; NBX studio workshops excluded.
const nbt78 = canonical.filter(e=>["evt_auto_nordic_black_theatre_cafeteatret_lemur_lime_20270122_2000","evt_auto_nordic_black_theatre_cafeteatret_skinner_swing_trio_20270130_2000","evt_auto_nordic_black_theatre_cafeteatret_fryd_og_gammen_20270215_1900","evt_auto_nordic_black_theatre_cafeteatret_america_in_the_heart_20270216_1800","evt_auto_nordic_black_theatre_cafeteatret_kammerorkester_februar_20270217_1900","evt_auto_nordic_black_theatre_cafeteatret_lav_sol_20270404_2000","evt_auto_nordic_black_theatre_cafeteatret_fryd_og_gammen_20270405_1900","evt_auto_nordic_black_theatre_cafeteatret_kammerorkester_april_20270406_1900","evt_auto_nordic_black_theatre_cafeteatret_inger_hannisdal_20270411_2000","evt_auto_nordic_black_theatre_cafeteatret_sarah_camille_20270417_2000","evt_auto_nordic_black_theatre_cafeteatret_emmeluth_amoeba_20270418_2000","evt_auto_nordic_black_theatre_cafeteatret_anja_lauvdal_trio_20270425_2000","evt_auto_nordic_black_theatre_cafeteatret_fryd_og_gammen_20270510_1900","evt_auto_nordic_black_theatre_cafeteatret_friensemblet_20270530_2000","evt_auto_nordic_black_theatre_cafeteatret_oslo_kulturskole_20270613_2000"].includes(e.id));
assert.deepEqual(nbt78.map(e=>[e.id,e.start]), [["evt_auto_nordic_black_theatre_cafeteatret_lemur_lime_20270122_2000","2027-01-22T20:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_skinner_swing_trio_20270130_2000","2027-01-30T20:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_fryd_og_gammen_20270215_1900","2027-02-15T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_america_in_the_heart_20270216_1800","2027-02-16T18:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_kammerorkester_februar_20270217_1900","2027-02-17T19:00:00+01:00"],["evt_auto_nordic_black_theatre_cafeteatret_lav_sol_20270404_2000","2027-04-04T20:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_fryd_og_gammen_20270405_1900","2027-04-05T19:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_kammerorkester_april_20270406_1900","2027-04-06T19:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_inger_hannisdal_20270411_2000","2027-04-11T20:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_sarah_camille_20270417_2000","2027-04-17T20:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_emmeluth_amoeba_20270418_2000","2027-04-18T20:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_anja_lauvdal_trio_20270425_2000","2027-04-25T20:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_fryd_og_gammen_20270510_1900","2027-05-10T19:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_friensemblet_20270530_2000","2027-05-30T20:00:00+02:00"],["evt_auto_nordic_black_theatre_cafeteatret_oslo_kulturskole_20270613_2000","2027-06-13T20:00:00+02:00"]]);
assert.equal(nbt78.length,15);
assert.equal(nbt78.filter(e=>e.category==="konsert").length,14);
assert.equal(nbt78.filter(e=>e.category==="utstilling").length,1);
assert.equal(nbt78.filter(e=>e.title==="Konsert: Fryd og Gammen").length,3);
assert.equal(nbt78.filter(e=>e.start.endsWith("+01:00")).length,5);
assert.equal(nbt78.filter(e=>e.start.endsWith("+02:00")).length,10);
assert.ok(nbt78.every(e=>e.place_id==="nordic_black_theatre_cafeteatret" && e.end==="" && e.source_url.startsWith("https://www.nordicblacktheatre.no/program/")));
assert.equal(selectEvents(nbt78,new Date("2026-12-30T00:00:00Z"),["nordic_black_theatre_cafeteatret"]).length,15);

// V79: Rommen Scene, TAGGERHUE public performances (including premiere).
const rommen79 = canonical.filter(e=>e.place_id==="rommen_scene" && ["evt_auto_rommen_scene_taggerhue_20270211_1800","evt_auto_rommen_scene_taggerhue_20270212_1800","evt_auto_rommen_scene_taggerhue_20270213_1800","evt_auto_rommen_scene_taggerhue_20270214_1800","evt_auto_rommen_scene_taggerhue_20270218_1800","evt_auto_rommen_scene_taggerhue_20270219_1800","evt_auto_rommen_scene_taggerhue_20270220_1800"].includes(e.id));
assert.deepEqual(rommen79.map(e=>[e.id,e.start,e.end]), [["evt_auto_rommen_scene_taggerhue_20270211_1800","2027-02-11T18:00:00+01:00","2027-02-11T20:00:00+01:00"],["evt_auto_rommen_scene_taggerhue_20270212_1800","2027-02-12T18:00:00+01:00","2027-02-12T20:00:00+01:00"],["evt_auto_rommen_scene_taggerhue_20270213_1800","2027-02-13T18:00:00+01:00","2027-02-13T20:00:00+01:00"],["evt_auto_rommen_scene_taggerhue_20270214_1800","2027-02-14T18:00:00+01:00","2027-02-14T20:00:00+01:00"],["evt_auto_rommen_scene_taggerhue_20270218_1800","2027-02-18T18:00:00+01:00","2027-02-18T20:00:00+01:00"],["evt_auto_rommen_scene_taggerhue_20270219_1800","2027-02-19T18:00:00+01:00","2027-02-19T20:00:00+01:00"],["evt_auto_rommen_scene_taggerhue_20270220_1800","2027-02-20T18:00:00+01:00","2027-02-20T20:00:00+01:00"]]);
assert.equal(rommen79.length,7);
assert.equal(rommen79.filter(e=>e.tags.includes("premiere")).length,1);
assert.equal(new Set(rommen79.map(e=>e.source_url)).size,7);
assert.ok(rommen79.every(e=>e.title==="TAGGERHUE – The Musical" && e.source_url.startsWith("https://rommenscene.no/program-1/") && e.category==="teater"));
assert.equal(selectEvents(rommen79,new Date("2026-12-30T00:00:00Z"),["rommen_scene"]).length,7);

// V80: Chateau Neuf, Storsalen, Saturday Night Fever 18 performances, Jan–Mar 2027.
const neuf80 = canonical.filter(e=>e.place_id==="chateau_neuf" && ["evt_auto_chateau_neuf_saturday_night_fever_20270115_2000","evt_auto_chateau_neuf_saturday_night_fever_20270116_1600","evt_auto_chateau_neuf_saturday_night_fever_20270116_2000","evt_auto_chateau_neuf_saturday_night_fever_20270122_1900","evt_auto_chateau_neuf_saturday_night_fever_20270123_1600","evt_auto_chateau_neuf_saturday_night_fever_20270123_2000","evt_auto_chateau_neuf_saturday_night_fever_20270128_1900","evt_auto_chateau_neuf_saturday_night_fever_20270129_1900","evt_auto_chateau_neuf_saturday_night_fever_20270130_2000","evt_auto_chateau_neuf_saturday_night_fever_20270205_1900","evt_auto_chateau_neuf_saturday_night_fever_20270206_1600","evt_auto_chateau_neuf_saturday_night_fever_20270206_2000","evt_auto_chateau_neuf_saturday_night_fever_20270211_1900","evt_auto_chateau_neuf_saturday_night_fever_20270212_1900","evt_auto_chateau_neuf_saturday_night_fever_20270213_1600","evt_auto_chateau_neuf_saturday_night_fever_20270305_1900","evt_auto_chateau_neuf_saturday_night_fever_20270306_1600","evt_auto_chateau_neuf_saturday_night_fever_20270306_2000"].includes(e.id));
assert.deepEqual(neuf80.map(e=>[e.id,e.start]), [["evt_auto_chateau_neuf_saturday_night_fever_20270115_2000","2027-01-15T20:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270116_1600","2027-01-16T16:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270116_2000","2027-01-16T20:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270122_1900","2027-01-22T19:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270123_1600","2027-01-23T16:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270123_2000","2027-01-23T20:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270128_1900","2027-01-28T19:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270129_1900","2027-01-29T19:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270130_2000","2027-01-30T20:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270205_1900","2027-02-05T19:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270206_1600","2027-02-06T16:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270206_2000","2027-02-06T20:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270211_1900","2027-02-11T19:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270212_1900","2027-02-12T19:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270213_1600","2027-02-13T16:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270305_1900","2027-03-05T19:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270306_1600","2027-03-06T16:00:00+01:00"],["evt_auto_chateau_neuf_saturday_night_fever_20270306_2000","2027-03-06T20:00:00+01:00"]]);
assert.equal(neuf80.length,18);
assert.equal(neuf80.filter(e=>e.start.startsWith("2027-01-")).length,9);
assert.equal(neuf80.filter(e=>e.start.startsWith("2027-02-")).length,6);
assert.equal(neuf80.filter(e=>e.start.startsWith("2027-03-")).length,3);
assert.ok(neuf80.every(e=>e.title==="Saturday Night Fever" && e.category==="teater" && e.end==="" && e.start.endsWith("+01:00") && (e.source_url.startsWith("https://www.ticketmaster.no/") || e.source_url==="https://teaterfabrikken.no/hva-skjer-i-oslo/saturday-night-fever/")));
assert.equal(selectEvents(neuf80,new Date("2026-12-30T00:00:00Z"),["chateau_neuf"]).length,18);

// Legacy production baselines exclude new append-only intake; general parity above still tests every event.
const original = canonical.filter(e=>!e.id.startsWith("evt_auto_"));
const munch = original.filter(e => e.place_id === "munch_museet");
assert.equal(munch.length,6);
assert.ok(munch.every(e => e.source_url.startsWith("https://www.munch.no/en/exhibitions/")));
assert.equal(selectEvents(munch,new Date("2026-12-14T04:00:00Z")).length,6);
assert.equal(munch.filter(e=>window.HGEvents.isCurrent(e,Date.parse("2028-05-29T12:00:00Z"))).length,0);
assert.equal(filterCategory(munch,"family").length,1);
const opera = original.filter(e => e.place_id === "operahuset");
assert.equal(opera.length,109);
assert.equal(new Set(opera.map(e => e.id)).size,opera.length);
assert.equal(opera.filter(e=>e.title==="Nøtteknekkeren").length,9);
assert.equal(opera.filter(e=>e.title==="La bohème").length,8);
assert.equal(filterCategory(opera,"stage").length,opera.filter(e=>["ballett","opera"].includes(e.category)).length);
assert.equal(selectEvents(opera,new Date("2027-03-20T00:00:00Z")).length,0);
assert.ok(opera.every(e=>e.start.endsWith("+01:00")&&e.source_url==="https://www.operaen.no/program/"));
const theatre = original.filter(e => e.place_id === "nationaltheatret");
assert.equal(theatre.length,89);
assert.equal(new Set(theatre.map(e => e.id)).size,theatre.length);
assert.ok(theatre.every(e => !e.description.includes("Torshovteatret")));
assert.equal(theatre.filter(e=>e.title==="En julefortelling").length,15);
assert.equal(theatre.filter(e=>e.title==="Affekt").length,21);
assert.equal(selectEvents(theatre,new Date("2027-02-01T00:00:00Z")).length,0);
assert.ok(theatre.every(e=>e.start.endsWith("+01:00")&&e.source_url.startsWith("https://www.nationaltheatret.no/kalender")));
const dnt = original.filter(e => e.place_id === "det_norske_teatret");
assert.equal(dnt.length,129);
assert.equal(new Set(dnt.map(e => e.id)).size,dnt.length);
assert.ok(dnt.every(e=>e.start.endsWith("+01:00")&&e.source_url.startsWith("https://kulby.no/venue/det-norske-teatret-oslo/program/")));
assert.equal(selectEvents(dnt,new Date("2027-02-21T00:00:00Z")).length,0);
assert.equal(dnt.filter(e=>e.title==="Cabaret").length,26);
const museumIds = ["nasjonalmuseet","astrup_fearnley","kunstnernes_hus"];
const museumEvents = original.filter(e=>museumIds.includes(e.place_id));
assert.equal(museumEvents.length,44);
assert.equal(museumEvents.filter(e=>e.category==="utstilling").length,16);
assert.equal(museumEvents.filter(e=>e.title==="Omvisning i Bærende konstruksjoner").length,12);
assert.ok(museumEvents.every(e=>Date.parse(e.end)>=Date.parse(e.start)&&e.source_url.startsWith("https://")));
assert.equal(selectEvents(museumEvents,new Date("2028-01-03T12:00:00Z")).length,0);
const v11Ids = ["rockefeller","john_dee","sentrum_scene","litteraturhuset"];
const v11Events = original.filter(e=>v11Ids.includes(e.place_id));
assert.equal(v11Events.length,140);
assert.equal(v11Events.filter(e=>e.place_id==="litteraturhuset").length,35);
assert.equal(v11Events.filter(e=>e.place_id!=="litteraturhuset"&&/^\d{4}-\d{2}-\d{2}$/.test(e.start)).length,105);
assert.equal(v11Events.filter(e=>e.title==="Dagny").length,3);
assert.ok(v11Events.every(e=>Number.isFinite(Date.parse(e.start))&&e.source_url.startsWith("https://")));
console.log("Her og nå V11: canonical Events, literature and concert calendars passed");

// Vega Scene first intake: public drop-in film club is not a school-group block.
const vega = canonical.filter(e=>e.place_id==="vega_scene"&&e.id.startsWith("evt_auto_vega_scene_voksenfri_"));
assert.equal(vega.length,10);
assert.equal(new Set(vega.map(e=>e.start)).size,10);
assert.ok(vega.every(e=>e.start.endsWith("T15:00:00+01:00")&&e.end===""&&e.source_url==="https://www.vegascene.no/nyheter/voksenfri"&&e.description.includes("9–12 år")));
assert.equal(filterCategory(vega,"film").length,10);
assert.equal(selectEvents(vega,new Date("2026-12-16T08:00:00Z")).length,10);

const majestets = canonical.filter(e=>e.id.startsWith("evt_auto_nationaltheatret_majestetsfornaermelse_"));
assert.equal(majestets.length,13);
assert.equal(new Set(majestets.map(e=>e.start)).size,13);
assert.ok(majestets.every(e=>e.start.includes("T21:00:00")&&e.end===""&&e.description.includes("Hovedscenen")&&e.additional_source_urls.includes("https://www.nationaltheatret.no/forestillinger/majestetsfornaermelse")));
assert.equal(majestets.filter(e=>e.start.endsWith("+02:00")).length,6);
assert.equal(filterCategory(majestets,"stage").length,13);
const studie = canonical.find(e=>e.id==="evt_auto_operahuset_studie_ringen_om_rhingullet_20270112_1700");
assert.ok(studie&&studie.start==="2027-01-12T17:00:00+01:00"&&studie.end===""&&studie.description.includes("Formidlingssenteret"));

// V49 explicit dates: exact selected IDs, rather than a permanent cap on future programme growth.
const reviewedV49 = ["evt_auto_kunstnernes_hus_velkommen_til_familien_20261229_1500","evt_auto_kunstnernes_hus_velkommen_til_familien_20261230_1345","evt_auto_kunstnernes_hus_werwulf_20270115_1900","evt_auto_kunstnernes_hus_club_kid_20270108_1845","evt_auto_kunstnernes_hus_fatherland_20261229_1700","evt_auto_kunstnernes_hus_fatherland_20261230_1800","evt_auto_kunstnernes_hus_wicker_20261230_1545","evt_auto_litteraturhuset_mot_hat_med_kunnskap_og_trygghet_20270127_1300","evt_auto_litteraturhuset_billedanalyse_iii_20270209_1730","evt_auto_litteraturhuset_billedanalyse_iii_20270216_1730","evt_auto_litteraturhuset_billedanalyse_iii_20270223_1730","evt_auto_litteraturhuset_billedanalyse_iii_20270302_1730"];
const v49 = canonical.filter(e=>reviewedV49.includes(e.id));
assert.equal(v49.length,12);
assert.equal(new Set(v49.map(e=>e.id)).size,12);
assert.ok(v49.every(e=>Date.parse(e.end)>Date.parse(e.start)&&e.start.endsWith("+01:00")&&e.end.endsWith("+01:00")&&e.source_url.startsWith("https://")));
assert.equal(filterCategory(v49,"film").length,7);
const billed = v49.filter(e=>e.id.startsWith("evt_auto_litteraturhuset_billedanalyse_iii_"));
assert.equal(billed.length,4);
assert.ok(billed.every(e=>e.description.includes("felles påmelding")&&e.description.includes("ikke en selvstendig billett")));

const fallV50 = canonical.filter(e=>["evt_auto_astrup_fearnley_fall_performance_20270220_1730","evt_auto_astrup_fearnley_fall_performance_og_samtale_20270221_1730"].includes(e.id));
assert.equal(fallV50.length,2);
assert.deepEqual(fallV50.map(e=>e.start),["2027-02-20T17:30:00+01:00","2027-02-21T17:30:00+01:00"]);
assert.deepEqual(fallV50.map(e=>e.end),["2027-02-20T18:00:00+01:00","2027-02-21T18:45:00+01:00"]);
assert.ok(fallV50.every(e=>e.additional_source_urls.includes("https://www.dansenshus.com/presse")&&e.source_url.startsWith("https://www.afmuseet.no/arrangementer/")));

// V51 two existing places, first reviewed programme intake.
const intakeV51 = ["evt_auto_blaa_julejazzen_20261225","evt_auto_blaa_gundelach_dj_20261226","evt_auto_blaa_frank_znort_20261227","evt_auto_blaa_gode_venner_20261231","evt_auto_blaa_zemzk_frie_arealer_20270102","evt_auto_blaa_frank_znort_20270103","evt_auto_blaa_skatebaard_rulefinn_20270108","evt_auto_blaa_frank_znort_20270110","evt_auto_blaa_frank_znort_20270117","evt_auto_blaa_courtesy_annette_k_20270123","evt_auto_blaa_frank_znort_20270124","evt_auto_blaa_enemy_spr1te_20270129","evt_auto_blaa_rnb_baby_20270130","evt_auto_blaa_frank_znort_20270131","evt_auto_blaa_scientist_20270204","evt_auto_blaa_frank_znort_20270207","evt_auto_blaa_the_ape_20270213","evt_auto_blaa_frank_znort_20270214","evt_auto_blaa_gustav1000_20270219","evt_auto_blaa_gustav1000_20270220","evt_auto_blaa_frank_znort_20270221","evt_auto_blaa_frank_znort_20270228","evt_auto_kulturkirken_jakob_litteratur_draumkvedet_20270109_2000","evt_auto_kulturkirken_jakob_litteratur_nyttaarskonsert_puls_20270110_1800","evt_auto_kulturkirken_jakob_litteratur_sada_trio_20270116_2000","evt_auto_kulturkirken_jakob_litteratur_mendelssohn_20270128_1900","evt_auto_kulturkirken_jakob_litteratur_miniatures_conversations_20270130_2000","evt_auto_kulturkirken_jakob_litteratur_gjoekungen_20270207_1300","evt_auto_kulturkirken_jakob_litteratur_geirr_lystrups_melodiskatt_20270210_1900","evt_auto_kulturkirken_jakob_litteratur_red_barn_tomren_20270212_2000","evt_auto_kulturkirken_jakob_litteratur_lewi_bergrud_trio_20270218_2000","evt_auto_kulturkirken_jakob_litteratur_tallest_man_on_earth_20270223_2000","evt_auto_kulturkirken_jakob_litteratur_tallest_man_on_earth_20270224_2000","evt_auto_kulturkirken_jakob_litteratur_interpuls_hat_city_life_20270225_1900"];
const v51 = canonical.filter(e=>intakeV51.includes(e.id));
assert.equal(v51.length,34);
assert.equal(v51.filter(e=>e.place_id==="blaa").length,22);
assert.equal(v51.filter(e=>e.place_id==="kulturkirken_jakob_litteratur").length,12);
assert.ok(v51.filter(e=>e.place_id==="blaa").every(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.start)&&e.end===""));
assert.ok(v51.filter(e=>e.place_id==="kulturkirken_jakob_litteratur").every(e=>e.start.endsWith("+01:00")&&e.end===""));
assert.equal(v51.filter(e=>e.description.includes("Utsolgt")).length,3);

// V52: directly reviewed Jakob detail pages.
const intakeV52 = ["evt_auto_kulturkirken_jakob_litteratur_interpuls_tegnekonsert_20270227_1300","evt_auto_kulturkirken_jakob_litteratur_heather_nova_20270310_2000","evt_auto_kulturkirken_jakob_litteratur_malte_marten_20270312_2000","evt_auto_kulturkirken_jakob_litteratur_william_sundman_20270313_2000","evt_auto_kulturkirken_jakob_litteratur_mats_eilertsen_20270318_2000","evt_auto_kulturkirken_jakob_litteratur_villfarande_barn_20270319_2000"];
const v52 = canonical.filter(e=>intakeV52.includes(e.id));
assert.equal(v52.length,6);
assert.equal(new Set(v52.map(e=>e.start)).size,6);
assert.ok(v52.every(e=>e.place_id==="kulturkirken_jakob_litteratur"&&e.source_url.startsWith("https://www.jakob.no/program/")&&e.start.endsWith("+01:00")));

// Unified portal must keep the canonically scoped calendar and local day.
assert.equal(window.HGAreaPortal.areaForPlace({id:"criciuma_a",cityId:"criciuma"}).id,"criciuma");
assert.equal(window.HGAreaPortal.areaForPlace({sourceFile:"places/by/europe/portugal/lisbon/places_lisbon_by/a.json"}).id,"lisboa");
assert.equal(window.HGAreaPortal.areaForPlace({sourceFile:"places/by/bergen/places/a.json"}),null);
const localDay={id:"test-local-day",status:"upcoming",start:"2026-12-25",end:""};
const localClock=Date.parse("2026-12-25T23:30:00Z");
assert.equal(window.HGEvents.isCurrent(localDay,localClock),false);
assert.equal(window.HGEvents.isCurrent(localDay,localClock,"America/Sao_Paulo"),true);
assert.equal(window.HGEvents.isCurrent({...localDay,status:"cancelled"},localClock,"America/Sao_Paulo"),false);

// Area-only localization: existing event data and language dictionaries remain
// canonical. All four UI languages cover identical keys and interpolation.
const areaLanguagePacks = Object.fromEntries(["nb","pt","en","es"].map(lang=>[lang,readJson("data/i18n/ui/"+lang+".json")]));
const areaKeys = Object.keys(areaLanguagePacks.nb).filter(k=>k.startsWith("ui.area."));
assert.ok(areaKeys.length >= 49, "complete Here now scope and control labels");
const requiredAreaKeys = ["hereNow","close","thisPlace","wholeCity","nearby","locate","whatsOn","news","discover","when","upcoming","today","week","category","category.all","category.music","category.stage","category.art","category.film","category.sport","category.market","category.family","category.other","placeEvents","nearbyEvents","cityEvents","loadingEvents","noLocation","noEvents","timeUnconfirmed","organizer","placeImage","readMore","showLess","moreAtSource","eventsUnavailable","loadingNews","noNewsIndex","newsPilot","newsUnavailable","noNews","positionUnavailable","positionFailed","positionNearby","localNews","osloNewsIntro","localNewsIntro","discoverCity","discoverArea","discoverDescription","openExplore","openNewspaper"];
const placeholders = value => Array.from(value.matchAll(/\{(\w+)\}/g),m=>m[1]).sort();
for(const name of requiredAreaKeys){
 const key="ui.area."+name,nb=areaLanguagePacks.nb[key];
 assert.equal(typeof nb,"string",key);
 for(const lang of ["nb","pt","en","es"]){
  const value=areaLanguagePacks[lang][key];
  assert.equal(typeof value,"string",lang+":"+key);assert.ok(value.trim(),lang+":"+key);
  assert.deepEqual(placeholders(value),placeholders(nb),lang+":"+key+" placeholder parity");
 }
}
assert.equal(areaLanguagePacks.nb["ui.area.hereNow"],"Her og nå");
assert.equal(areaLanguagePacks.pt["ui.area.hereNow"],"Aqui agora");
const areaEntry=readFileSync(new URL("../index.html",import.meta.url),"utf8");
assert.match(areaEntry,/<span data-i18n="ui\.area\.hereNow">Her og nå<\/span>/);
assert.match(areaEntry,/js\/ui\/area-portal\.js\?v=15-editorial-cards/);
assert.match(areaEntry,/css\/area-portal\.css\?v=5-editorial-cards/);
console.log("Here now: 52 shared labels in four languages, placeholders, footer and cache contract passed");
