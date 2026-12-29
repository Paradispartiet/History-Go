#!/usr/bin/env node
// tests/civication-place-menu-city-map-role.test.js
//
// End-to-end (JSDOM) test av UI-koblingen: at History Go-stedmenyen
// (CivicationHistoryGoPlaceLayer) faktisk konsumerer read-modellen
// (CivicationCityMap) og viser stedets curerte Civication-kartidentitet
// (mapRole, sosiale funksjoner, groundhopper-merke).
//
// Read-modellen mates fra de EKTE committede mappingfilene via en fetch-stub
// som leser filene fra disk, så testen speiler faktisk runtime-flyt.
//
// Kjør:  node tests/civication-place-menu-city-map-role.test.js

const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { JSDOM } = require("jsdom");

const repoRoot = path.resolve(__dirname, "..");

let failures = 0;
function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => console.log("  ok  -", name))
    .catch((e) => {
      failures += 1;
      console.error("FAIL  -", name);
      console.error("       ", e && e.message);
    });
}

function readSource(rel) {
  return fs.readFileSync(path.join(repoRoot, rel), "utf8");
}

// Bygg et jsdom-vindu med begge modulene lastet og read-modellen ferdig lastet
// fra de ekte filene (via fetch-stub mot disk).
async function bootWindow() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    runScripts: "outside-only",
    url: "https://example.test/"
  });
  const { window } = dom;

  // Nettleser-API-er jsdom ikke gir, men som kartlaget bruker ved boot.
  window.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
  window.cancelAnimationFrame = (id) => clearTimeout(id);

  // fetch-stub: serverer repo-filer fra disk (relative stier fra read-modellen).
  window.fetch = function (urlPath) {
    return new Promise((resolve, reject) => {
      try {
        const abs = path.join(repoRoot, String(urlPath));
        const text = fs.readFileSync(abs, "utf8");
        resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve(JSON.parse(text)),
          text: () => Promise.resolve(text)
        });
      } catch (err) {
        resolve({ ok: false, status: 404, json: () => Promise.reject(err), text: () => Promise.resolve("") });
      }
    });
  };

  window.eval(readSource("js/Civication/map/CivicationCityMap.js"));
  window.eval(readSource("js/Civication/ui/CivicationHistoryGoPlaceLayer.js"));

  const model = await window.CivicationCityMap.load();
  return { window, model };
}

(async () => {
  console.log("Civication stedmeny – kartidentitet fra read-modellen");

  const { window, model } = await bootWindow();

  await check("read-modellen lastes i vinduet og har groundhopper-steder", () => {
    assert.ok(window.CivicationCityMap.isLoaded(), "read-modellen skal være lastet");
    const groundhopper = model.entries.filter((e) => e.groundhopperRelevant);
    assert.ok(groundhopper.length > 0, "forventet minst ett groundhopper-sted i grunnlaget");
  });

  await check("meny for et groundhopper-sted viser mapRole, tags og groundhopper-merke", () => {
    const entry = model.entries.find(e => e.historyGoPlaceId === "bislett_stadion");
    assert.ok(entry, "fant ikke et egnet groundhopper-sted");

    window.CivicationHistoryGoPlaceLayer.openPlaceMenu({
      id: entry.historyGoPlaceId, name: entry.name, category: entry.category
    });

    const roleEl = window.document.querySelector('[data-place-section="role"]');
    assert.ok(roleEl, "rolleseksjonen skal finnes i DOM");
    assert.strictEqual(roleEl.hidden, false, "rolleseksjonen skal være synlig for kartlagt sted");

    const badge = roleEl.querySelector('[data-civi-groundhopper="true"]');
    assert.ok(badge, "groundhopper-merket skal vises");

    const nameEl = roleEl.querySelector(".civi-hg-place-menu-role-name");
    assert.ok(nameEl, "mapRole-navn skal vises");
    assert.strictEqual(nameEl.textContent, "Friidrett og stevner på Bislett.");

    const tags = roleEl.querySelectorAll(".civi-hg-place-menu-role-tags li");
    assert.deepStrictEqual(Array.from(tags, tag => tag.textContent),
      ["Idrett", "Arrangementer", "Landemerke", "Folkeliv"]);
  });

  await check("stedsmenyen viser stedstype, naturlig ingress og norske merker", () => {
    for (const [id, type, intro, tags] of [
      ["st_hanshaugen_park", "Park", "Stier opp mot utsikten, med plass til en pause underveis.",
        ["Gåtur", "Pause", "Trening", "Utsikt"]],
      ["radhusplassen", "Torg", "En åpen plass ved fjorden, brukt til festivaler og markeringer.",
        ["Festivaler", "Markeringer", "Byliv", "Ved fjorden"]],
      ["deichman_bjorvika", "Bibliotek", "Et sted å lese, studere eller ta en rolig pause.",
        ["Kunnskap", "Lesing", "Pause", "Studier"]],
      ["nasjonalmuseet", "Kunstmuseum", "Kunst fra flere epoker, samlet under samme tak.",
        ["Kultur", "Kunst", "Turisme", "Læring"]],
      ["munch_museet", "Kunstmuseum", "Edvard Munchs kunst i Bjørvika.",
        ["Kultur", "Kunst", "Turisme", "Landemerke"]]
    ]) {
      const entry = model.entries.find(e => e.historyGoPlaceId === id);
      assert.ok(entry, id);
      window.CivicationHistoryGoPlaceLayer.openPlaceMenu({
        id, name: entry.name, category: entry.category
      });
      const menu = window.document.querySelector(".civi-hg-place-menu");
      const role = menu.querySelector('[data-place-section="role"]');
      assert.strictEqual(role.hidden, false, id);
      assert.strictEqual(menu.querySelector(".civi-hg-place-menu-kicker").textContent, type, id);
      assert.strictEqual(role.querySelector(".civi-hg-place-menu-role-name").textContent, intro, id);
      assert.deepStrictEqual(Array.from(role.querySelectorAll("li"), tag => tag.textContent), tags, id);
      assert.strictEqual(role.querySelector("[data-civi-groundhopper]"), null, id);
    }
  });

  await check("utestedsrollen skjuler interne koder, men beholder oversatte merker", () => {
    const entry = model.entries.find(e => e.historyGoPlaceId === "torggata");
    assert.ok(entry);
    window.CivicationHistoryGoPlaceLayer.openPlaceMenu({
      id: entry.historyGoPlaceId, name: entry.name, category: "unknown"
    });
    const menu = window.document.querySelector(".civi-hg-place-menu");
    const role = menu.querySelector('[data-place-section="role"]');
    assert.strictEqual(menu.querySelector(".civi-hg-place-menu-kicker").textContent, "By og arkitektur");
    assert.strictEqual(role.querySelector(".civi-hg-place-menu-role-name"), null);
    assert.deepStrictEqual(Array.from(role.querySelectorAll("li"), tag => tag.textContent),
      ["Gåtur", "Handel", "Uteliv", "Møtested"]);
  });

  await check("alle innlastede roller har lesbare merker og beholder Groundhopper", () => {
    for (const entry of model.entries) {
      window.CivicationHistoryGoPlaceLayer.openPlaceMenu({
        id: entry.historyGoPlaceId, name: entry.name, category: entry.category
      });
      const menu = window.document.querySelector(".civi-hg-place-menu");
      const role = menu.querySelector('[data-place-section="role"]');
      assert.ok(menu.querySelector(".civi-hg-place-menu-kicker").textContent);
      assert.strictEqual(!!role.querySelector("[data-civi-groundhopper]"), entry.groundhopperRelevant === true);
      const tags = Array.from(role.querySelectorAll("li"), tag => tag.textContent);
      assert.ok(tags.length <= 4);
      assert.strictEqual(new Set(tags).size, tags.length);
      assert.doesNotMatch(role.textContent, /_/);
    }
  });

  await check("meny for et ukjent/ikke-kartlagt sted skjuler rolleseksjonen", () => {
    window.CivicationHistoryGoPlaceLayer.openPlaceMenu({
      id: "dette_stedet_finnes_ikke_i_kartet", name: "Ukjent", category: "by"
    });
    const roleEl = window.document.querySelector('[data-place-section="role"]');
    assert.strictEqual(roleEl.hidden, true, "rolleseksjonen skal være skjult for ukartlagt sted");
    assert.strictEqual(roleEl.innerHTML, "", "rolleseksjonen skal være tom for ukartlagt sted");
  });

  await check("aktivitetsveien bruker den faktiske handlingen og skjuler tomme lister", () => {
    const ready = '<button type="button" data-civi-outdoor-place="radhusplassen">Ta en pause</button>';
    let html = ready;
    window.CivicationSpatialDayBridge = {
      afterShiftActivityHtml: id => id === "radhusplassen" ? html : ""
    };
    const open = (id, options = {}) => window.CivicationHistoryGoPlaceLayer.openPlaceMenu({
      id, name: id, category: "by", lat: 59.91, lon: 10.73, ...options
    });
    const doc = window.document;
    const button = doc.querySelector('[data-place-action="activities"]');
    const region = doc.getElementById("civiHgAfterShift");
    const proposals = doc.getElementById("civiHgActivitySuggestions");
    let started = 0;
    region.addEventListener("click", () => started++);
    open("radhusplassen");
    assert.strictEqual(button.hidden, false);
    assert.strictEqual(button.textContent, "Etter vakta");
    assert.strictEqual(button.getAttribute("aria-controls"), region.id);
    button.click();
    assert.strictEqual(doc.activeElement, region.querySelector("button"));
    assert.strictEqual(started, 0, "Å finne handlingen skal ikke starte den");
    assert.strictEqual(proposals.hidden, true);
    assert.strictEqual(proposals.textContent, "");
    html = "<small>Utendørsavbrekk gjennomført i dag.</small>";
    window.dispatchEvent(new window.Event("civi:leisureActivityChanged"));
    assert.strictEqual(doc.activeElement, region);
    button.focus();
    button.click();
    assert.strictEqual(doc.activeElement, region);
    assert.match(region.textContent, /gjennomført i dag/);

    open("radhusplassen", {activities: [{label: "Se på skulpturene"}]});
    assert.strictEqual(button.getAttribute("aria-controls"), region.id + " " + proposals.id);
    button.click();
    assert.strictEqual(doc.activeElement, region);
    assert.match(proposals.textContent, /AktivitetsforslagSe på skulpturene/);

    open("torggata", {activities: ["Se på bygningene"]});
    assert.strictEqual(button.textContent, "Se aktiviteter");
    assert.strictEqual(button.getAttribute("aria-controls"), proposals.id);
    button.click();
    assert.strictEqual(doc.activeElement, proposals);
    assert.match(proposals.textContent, /Se på bygningene/);
    assert.strictEqual(region.hidden, true);

    open("radhusplassen");
    button.focus();
    html = "";
    window.dispatchEvent(new window.Event("civi:dayPhaseChanged"));
    assert.strictEqual(button.hidden, true);
    assert.strictEqual(button.hasAttribute("aria-controls"), false);
    assert.strictEqual(doc.activeElement, doc.querySelector('[data-place-action="day"]'));
    assert.strictEqual(region.hidden, true);
    assert.strictEqual(proposals.hidden, true);
    assert.strictEqual(proposals.textContent, "");
  });

  if (failures > 0) {
    console.error("\n" + failures + " sjekk(er) feilet.");
    process.exit(1);
  }
  console.log("\nAlle sjekker bestod.");
})().catch((err) => {
  console.error("Uventet feil:", err && err.stack || err);
  process.exit(1);
});
