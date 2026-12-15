import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";

const epokeSource = fs.readFileSync("js/ui/place-card-epoke.js", "utf8");
const statusSource = fs.readFileSync("js/ui/place-card-status-surface.js", "utf8");
const appSource = fs.readFileSync("js/app.js", "utf8");
const configSource = fs.readFileSync("js/config.js", "utf8");
const indexSource = fs.readFileSync("index.html", "utf8");
const okern = JSON.parse(fs.readFileSync("data/places/by/oslo/places/okern.json", "utf8"));

test("Økern keeps a visible epoch slot and routes it to the dedicated timeline", async () => {
  const dom = new JSDOM(`<!doctype html><body>
    <div id="placeCard" data-current-place-id="okern"></div>
    <div id="pcMeta"><button type="button">BY &amp; ARKITEKTUR</button></div>
  </body>`, { url: "https://history-go.test/", runScripts: "outside-only" });
  const w = dom.window;
  let viewerOpens = 0;
  let openedPlaceId = "";
  w.openPlaceCard = async () => true;
  w.HGEpokerRuntime = { ready: Promise.resolve() };
  w.HGTimeResolver = {
    resolvePlaceTime: () => ({
      domain: "by",
      epokeId: null,
      epokeLabel: null,
      startYear: null,
      endYear: null
    })
  };
  w.EPOKER_INDEX = { byDomain: { by: { byId: {} } } };
  w.HGEpokeViewer = {
    open: ({ place }) => {
      viewerOpens += 1;
      openedPlaceId = place?.id || "";
      return true;
    }
  };

  w.eval(epokeSource);
  await w.openPlaceCard(okern);

  const category = w.document.querySelector("#pcMeta > :first-child");
  const epoke = w.document.querySelector("#pcMeta > .pc-epoke");
  assert.equal(category.textContent, "BY & ARKITEKTUR");
  assert.equal(epoke.tagName, "BUTTON");
  assert.equal(epoke.textContent, "Epoke: Ikke registrert");
  assert.equal(epoke.dataset.epokeStatus, "unknown");
  assert.equal(epoke.title, "Åpne epoketidslinje");
  epoke.click();
  assert.equal(viewerOpens, 1);
  assert.equal(openedPlaceId, okern.id);
  assert.doesNotMatch(epokeSource, /pcBadgesIcon/);
  dom.window.close();
});

test("status renders for an already-open first card and opens its next action", () => {
  const dom = new JSDOM(`<!doctype html><head></head><body>
    <div id="placeCard" data-current-place-id="okern"></div>
    <div id="pcStatusBar"></div>
    <div id="pcMeta"><button type="button">BY &amp; ARKITEKTUR</button></div>
    <button id="pcQuiz" type="button">Ta quiz</button>
  </body>`, { url: "https://history-go.test/", runScripts: "outside-only" });
  const w = dom.window;
  let quizClicks = 0;
  w.document.getElementById("pcQuiz").addEventListener("click", () => { quizClicks += 1; });
  w.PLACES = [okern];
  w.openPlaceCard = async () => true;
  w.HGProfileProgressReader = {
    getPlaceProgressSummary: () => ({
      status: "unknown",
      visited: false,
      quizCompleted: false,
      favorite: false,
      nextAction: "open"
    })
  };

  w.eval(statusSource);

  const status = w.document.querySelector("#pcStatusBar > .pc-progress-status-line");
  assert.equal(w.document.querySelector("#pcMeta > .pc-progress-status-line"), null);
  assert.equal(w.document.querySelector("#pcMeta > button").textContent, "BY & ARKITEKTUR");
  assert.equal(status.tagName, "BUTTON");
  assert.equal(status.textContent, "Ta quiz");
  assert.doesNotMatch(status.textContent, /Status:|Gjenstår:/, "No obsolete progress text in the photo");
  status.click();
  assert.equal(quizClicks, 1);
  dom.window.close();
});

test("progress and metadata runtimes load before router and not post-ready", () => {
  const readerAt = appSource.indexOf('loadProfileProgressReader');
  const statusAt = appSource.indexOf('loadPlaceCardStatusSurface');
  const routerAt = appSource.indexOf('loadAppRouter');
  assert.ok(readerAt > 0 && statusAt > readerAt && routerAt > statusAt);
  assert.doesNotMatch(configSource, /"js\/progress\/profileProgressReader\.js"/);
  assert.doesNotMatch(configSource, /"js\/ui\/place-card-status-surface\.js"/);
  assert.doesNotMatch(indexSource, /"js\/progress\/profileProgressReader\.js"/);
  assert.doesNotMatch(indexSource, /"js\/ui\/place-card-status-surface\.js"/);
});

test("documented religion and education years show labelled historical context, not a fabricated subject epoch", async () => {
  const dom = new JSDOM('<div id="placeCard"></div><div id="pcMeta"></div>', { url: "https://history-go.test/", runScripts: "outside-only" });
  const w = dom.window;
  const data = JSON.parse(fs.readFileSync("data/epoker/epoker_historie.json", "utf8"));
  const list = data.epoker.map(ep => ({ ...ep, start_year: ep.years.from, end_year: ep.years.to }));
  w.EPOKER_INDEX = { byDomain: { historie: { list, byId: Object.fromEntries(list.map(ep => [ep.id, ep])) } } };
  w.eval(fs.readFileSync("js/time-resolver.js", "utf8"));
  w.HGEpokerRuntime = { ready: Promise.resolve() };
  w.openPlaceCard = async () => true;
  let opened;
  w.HGEpokeViewer = { open: payload => { opened = payload; } };
  w.eval(epokeSource);
  for (const [id, category, year] of [["sagene_kirke", "religion", 1891], ["bjoelsen_skole", "utdanning", 1886]]) {
    const place = { id, category, year };
    const original = w.HGTimeResolver.resolvePlaceTime(place);
    assert.equal(original.epokeId, null);
    w.document.getElementById("placeCard").dataset.currentPlaceId = id;
    w.document.getElementById("pcMeta").innerHTML = "<button>Fagkategori</button>";
    await w.openPlaceCard(place);
    const line = w.document.querySelector(".pc-epoke");
    assert.equal(line.textContent, "Historisk samtid: Revolusjoner, industri og demokratisering");
    assert.equal(line.dataset.epokeStatus, "historical_context");
    assert.match(w.document.querySelector("#pcMeta > button").textContent, new RegExp(String(year)));
    line.click();
    assert.equal(opened.place.category, category);
    assert.equal(opened.resolution.domain, "historie");
    assert.equal(opened.resolution.epokeId, "historie_revolusjoner_industri_og_demokratisering");
    assert.equal(w.HGTimeResolver.resolvePlaceTime(place).domain, category);
    assert.equal(w.HGTimeResolver.resolvePlaceTime(place).epokeId, null);
  }
  const undated = { id: "undated", category: "religion" };
  w.document.getElementById("placeCard").dataset.currentPlaceId = undated.id;
  w.document.getElementById("pcMeta").innerHTML = "<button>Religion</button>";
  await w.openPlaceCard(undated);
  assert.equal(w.document.querySelector(".pc-epoke").dataset.epokeStatus, "unknown");
  // A real domain-specific epoch always wins; no hidden fallback.
  const own = { id: "test_religion", label: "Testfagets epoke", start_year: 1800, end_year: 1900 };
  w.EPOKER_INDEX.byDomain.religion = { list: [own], byId: { [own.id]: own } };
  const dated = { id: "dated", category: "religion", year: 1891 };
  w.document.getElementById("placeCard").dataset.currentPlaceId = dated.id;
  w.document.getElementById("pcMeta").innerHTML = "<button>Religion</button>";
  await w.openPlaceCard(dated);
  assert.equal(w.document.querySelector(".pc-epoke").textContent, "Epoke: Testfagets epoke");
  assert.equal(w.document.querySelector(".pc-epoke").dataset.epokeStatus, "resolved");
  dom.window.close();
});
