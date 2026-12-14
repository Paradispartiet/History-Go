#!/usr/bin/env node
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { JSDOM } = require("jsdom");

const repoRoot = path.resolve(__dirname, "..");

function loadScript(relPath) {
  const code = fs.readFileSync(path.join(repoRoot, relPath), "utf8");
  vm.runInThisContext(code, { filename: relPath });
}

function run() {
  const miniCss = fs.readFileSync(path.join(repoRoot, "css/civi-mini.css"), "utf8");
  const dom = new JSDOM(`<!doctype html><html><body>
    <main class="civi-panels">
      <section id="civiLifestorySection">
        <h2>Min dag</h2>
        <div id="civiLifestoryPanel">
          <article class="civi-lifestory-scene">
            <h3>Nå</h3>
            <div class="civi-lifestory-choices">
              <button type="button" class="civi-lifestory-choice">Velg</button>
            </div>
          </article>
          <aside class="civi-lifestory-panels"><section><h4>Tråder</h4></section></aside>
        </div>
      </section>
      <section id="activeJobSection">
        <div id="activeJobCard">
          <strong>Rolle: Testrolle</strong>
          <p>Ingen aktive jobbtilbud.</p>
          <label>Hverdagsstatus <select><option>Arbeidssøker / arbeidsledig</option></select></label>
          <button type="button">Rediger livsprofil</button>
        </div>
      </section>
      <section id="civiHomeStatus">
        <div id="homeStatusContent">
          <p>Du bor på Sagene.</p>
          <button type="button">Bytt nabolag</button>
          <button type="button">Betal husleie</button>
        </div>
      </section>
    </main>
    <div class="civi-footer">
      <button id="btnCiviMap" class="civi-btn civi-map-icon-btn" type="button" aria-label="Kart">🗺️</button>
      <button class="civi-btn civi-category-tab" type="button" data-category="minDag">Min dag</button>
      <button class="civi-btn civi-category-tab" type="button" data-category="personlig">Personlig</button>
      <button class="civi-btn civi-category-tab" type="button" data-category="karriere">Karriere</button>
      <button class="civi-btn civi-category-tab" type="button" data-category="fritid">Fritid</button>
      <button class="civi-btn civi-category-tab" type="button" data-category="kommers">Kommers</button>
      <button class="civi-btn civi-category-tab" type="button" data-category="kultur">Kultur</button>
    </div>
  </body></html>`, { url: "https://example.test/Civication.html" });

  global.window = dom.window;
  global.document = dom.window.document;
  global.Event = dom.window.Event;
  global.HTMLElement = dom.window.HTMLElement;
  global.localStorage = dom.window.localStorage;
  global.setTimeout = (fn) => { fn(); return 0; };
  global.clearTimeout = () => {};
  window.setTimeout = global.setTimeout;
  window.clearTimeout = global.clearTimeout;
  global.addEventListener = dom.window.addEventListener.bind(dom.window);
  global.dispatchEvent = dom.window.dispatchEvent.bind(dom.window);
  window.CivicationHome = {
    getState() {
      return { home: { status: "settled", district: "sagene" } };
    }
  };
  window.CivicationMailEngine = { getInbox() { return []; } };
  let activePosition = { title: "Testrolle", career_id: "naeringsliv" };
  let pendingOffer = null;
  window.CivicationState = { getActivePosition() { return activePosition; } };
  window.CivicationJobs = { getLatestPendingOffer() { return pendingOffer; } };

  loadScript("js/Civication/ui/CivicationMiniSectionsUI.js");

  window.CivicationMiniSectionsUI.boot();
  window.CivicationMiniSectionsUI.refresh();

  const tabs = Array.from(document.querySelectorAll(".civi-footer .civi-category-tab"));
  assert.strictEqual(document.querySelectorAll(".civi-panels .civi-category-tab").length, 0, "category nav should not render above the panels");
  assert.deepStrictEqual(
    tabs.map((tab) => tab.textContent),
    ["Min dag", "Personlig", "Karriere", "Fritid", "Kommers", "Kultur"],
    "footer category nav should show Min dag first followed by life areas"
  );
  assert.strictEqual(tabs[0].dataset.category, "minDag", "Min dag tab should use minDag category key");
  assert.ok(tabs[0].classList.contains("is-active"), "Min dag should be the default active category");

  const section = document.getElementById("civiHomeStatus");
  const status = section.querySelector("[data-civi-mini-status]");

  assert.ok(status, "home mini status should be rendered");
  assert.notStrictEqual(status.textContent, "Krever tilbakemelding", "settled home with ordinary buttons should not require feedback");
  assert.ok(!section.classList.contains("needs-feedback"), "settled home section should not have needs-feedback class");
  assert.ok(section.textContent.includes("Bytt nabolag"), "ordinary change-district button should remain rendered");
  assert.ok(section.textContent.includes("Betal husleie"), "ordinary rent button should remain rendered");

  // The active role card has editable profile controls, but these are not
  // unanswered offers. The same card must become urgent for a real offer only.
  const activeSection = document.getElementById("activeJobSection");
  const activeStatus = activeSection.querySelector("[data-civi-mini-status]");
  const activeButton = activeSection.querySelector("[data-civi-mini-open]");
  assert.ok(!activeSection.classList.contains("needs-feedback"), "accepted job must not appear as unanswered offer");
  assert.notStrictEqual(activeStatus.textContent, "Krever tilbakemelding", "life-profile selectors do not demand offer feedback");
  assert.strictEqual(activeButton.textContent, "Åpne rolle", "accepted job returns to ordinary role action");

  activePosition = null;
  pendingOffer = { offer_key: "naeringsliv:2", status: "pending", title: "Testrolle" };
  window.CivicationMiniSectionsUI.refresh();
  assert.ok(activeSection.classList.contains("needs-feedback"), "unanswered job offer should be urgent");
  assert.strictEqual(activeStatus.textContent, "Krever tilbakemelding", "pending offer should require a response");
  assert.strictEqual(activeButton.textContent, "Svar på tilbud", "pending offer should allow a response");

  pendingOffer = null;
  activePosition = { title: "Testrolle", career_id: "naeringsliv" };
  window.CivicationMiniSectionsUI.refresh();
  assert.ok(!activeSection.classList.contains("needs-feedback"), "accepting the offer clears urgency");
  assert.notStrictEqual(activeStatus.textContent, "Krever tilbakemelding", "accepted offer clears feedback badge");
  assert.strictEqual(activeButton.textContent, "Åpne rolle", "accepted offer clears response CTA");
  assert.ok(activeSection.textContent.includes("Ingen aktive jobbtilbud."), "the detail view remains unchanged");

  const lifestorySection = document.getElementById("civiLifestorySection");
  const lifestoryPanel = document.getElementById("civiLifestoryPanel");
  assert.ok(document.body.classList.contains("civi-mini-mode"), "mini-mode should be active");
  assert.ok(!lifestorySection.classList.contains("civi-hidden-by-category"), "Min dag section should be visible when minDag is active");
  assert.strictEqual(lifestorySection.dataset.civiLifeCategory, "minDag", "Min dag section should participate in category filtering");
  assert.ok(!lifestorySection.querySelector(":scope > .civi-mini-card"), "Min dag section should not get a mini card");
  assert.ok(lifestorySection.querySelector(":scope > h2"), "Min dag header should remain a direct visible header");
  assert.ok(lifestoryPanel.querySelector(".civi-lifestory-scene"), "Min dag panel should keep the scene after mini boot");
  assert.ok(lifestoryPanel.querySelector(".civi-lifestory-choices"), "Min dag panel should keep choices after mini boot");
  assert.ok(lifestoryPanel.querySelector(".civi-lifestory-panels"), "Min dag panel should keep overview panels after mini boot");
  assert.ok(!document.getElementById("civiDayPhasePanel"), "legacy day phase panel should not be created in normal mini boot");

  tabs.find((tab) => tab.dataset.category === "personlig").click();
  assert.ok(lifestorySection.classList.contains("civi-hidden-by-category"), "Min dag section should be hidden in Personlig tab");
  assert.ok(!section.classList.contains("civi-hidden-by-category"), "Personlig home section should be visible in Personlig tab");

  tabs.find((tab) => tab.dataset.category === "karriere").click();
  assert.ok(lifestorySection.classList.contains("civi-hidden-by-category"), "Min dag section should be hidden in Karriere tab");
  assert.ok(section.classList.contains("civi-hidden-by-category"), "Personlig home section should be hidden in Karriere tab");

  tabs[0].click();
  assert.ok(!lifestorySection.classList.contains("civi-hidden-by-category"), "Min dag section should be visible again when Min dag tab is selected");
  assert.ok(!lifestoryPanel.classList.contains("civi-hidden-by-category"), "Life Story panel itself should remain visible in Min dag tab");

  assert.ok(
    miniCss.includes(".civi-panels > section:not(#civiLifestorySection):not(#civiDashboardSection):not(#civiLifeHomeControls):not(#civiDayPhasePanel) > h2"),
    "mini CSS should exclude Min dag before hiding section h2 headings"
  );
  assert.ok(
    miniCss.includes(".civi-panels > section:not(#civiLifestorySection):not(#civiDashboardSection):not(#civiLifeHomeControls):not(#civiDayPhasePanel) > :not(.civi-mini-card):not(.civi-section-body)"),
    "mini CSS should exclude Min dag before hiding ordinary direct children"
  );
  assert.ok(
    miniCss.includes("body.civi-app.civi-mini-mode #civiLifestoryPanel"),
    "mini CSS should explicitly keep the Life Story panel visible"
  );
  assert.ok(
    miniCss.includes("#civiLifestorySection.civi-hidden-by-category"),
    "mini CSS should hide Life Story only through the category filter class"
  );

  console.log("PASS: Civication mini sections distinguish life-profile controls from pending job offers.");
}

run();

// Two real DOMs, joined only by the browser storage snapshot and target URL.
// Fixtures do not call select/travel APIs and must never earn a physical visit.
(function checkHistoryGoMapReturn() {
  const read = rel => fs.readFileSync(path.join(repoRoot, rel), "utf8");
  const layer = read("js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
  const toastRuntime = read("js/ui/toast.js");
  const key = "hg_civi_map_return_v1";
  function make(url, markup) {
    const dom = new JSDOM(markup, {
      url: "https://example.test/History-Go/" + url,
      runScripts: "outside-only",
      pretendToBeVisual: true
    });
    return dom;
  }
  const hg = make("index.html#/place/jernbanetorget", "<body class=hg-app></body>");
  const hw = hg.window;
  hw.localStorage.setItem(key, JSON.stringify({
    place_id: "jernbanetorget", place_name: "Jernbanetorget", category: "by",
    appointment_id: "lunch-1", started_ts: Date.now(), returning: false
  }));
  hw.eval(toastRuntime);
  assert.ok(hw.HGCivicationMode.render().querySelector("[data-return]"));
  // jsdom cannot navigate between documents; read the actual route from the
  // ordinary return handler via the browser-free test, and mount its target.
  const snapshot = JSON.parse(hw.localStorage.getItem(key));
  const saved = JSON.stringify({...snapshot, returning:true});
  const state = '{"currentMinutes":575,"dayIndex":1}';
  const civi = make("Civication.html?civicationLite=1&civiReturnPlace=jernbanetorget#minDag",
    "<body class=civi-app><main><div id=civiMapWorld></div><button id=btnCiviMap>Kart</button></main></body>");
  const w = civi.window;
  w.localStorage.setItem(key, saved);
  w.localStorage.setItem("hg_civi_calendar_v1",state);
  let restoredContext = null;
  w.CivicationSpatialDayBridge = { getMapAppointmentAt(placeId, id) { restoredContext = [placeId, id]; } };
  w.eval(layer);
  w.dispatchEvent(new w.Event("civi:booted"));
  const menu = w.document.querySelector(".civi-hg-place-menu");
  assert.ok(w.document.body.classList.contains("civi-mapmode"));
  assert.ok(menu && !menu.hidden);
  assert.equal(menu.querySelector("h2").textContent, "Jernbanetorget");
  assert.deepEqual(restoredContext, ["jernbanetorget", "lunch-1"]);
  assert.equal(menu.querySelector('[data-place-action="appointment"]').hidden, true,
    "a ticket cannot create an appointment without the current day");
  assert.equal(w.document.activeElement.id,"civiHgPlaceMenuTitle");
  assert.equal(w.localStorage.getItem(key),null);
  assert.equal(w.location.search,"?civicationLite=1");
  assert.equal(w.location.hash,"#minDag");
  assert.equal(w.localStorage.getItem("hg_civi_calendar_v1"),state);
  assert.equal(w.localStorage.getItem("visited_places"),null);
  assert.equal(w.localStorage.getItem("hg_civi_travel_v1"),null);
  menu.querySelector("button[data-place-menu-close]").click();
  assert.equal(w.document.activeElement.id,"btnCiviMap");
  w.dispatchEvent(new w.Event("pageshow"));
  assert.ok(menu.hidden, "return handoff is one-shot");

  for (const [id, context] of [
    ["annet_sted",saved],
    ["jernbanetorget",JSON.stringify({...snapshot,returning:false})],
    ["jernbanetorget",JSON.stringify({...snapshot,returning:true,started_ts:Date.now()-1800001})],
    ["jernbanetorget",null]
  ]) {
    const bad = make("Civication.html?civiReturnPlace="+id,"<body class=civi-app><div id=civiMapWorld></div></body>");
    if(context) bad.window.localStorage.setItem(key,context);
    bad.window.eval(layer);
    bad.window.dispatchEvent(new bad.window.Event("civi:booted"));
    assert.ok(!bad.window.document.body.classList.contains("civi-mapmode"));
    assert.equal(bad.window.document.querySelector(".civi-hg-place-menu"),null);
    bad.window.close();
  }
  const tabStateKey = "civicationMapReturnEntry";
  const token = "entry-token-deichman";
  for (const owned of [false, true]) {
    const explicit = make("Civication.html?civiReturnPlace=jernbanetorget",
      "<body class=civi-app><div id=civiMapWorld></div><button id=btnCiviMap>Kart</button></body>");
    const ew = explicit.window;
    const ticket = JSON.stringify({ ...snapshot, returning: true, entry_token: token });
    ew.localStorage.setItem(key, ticket);
    if (owned) ew.sessionStorage.setItem("hg_civi_map_return_tab_v1", token);
    ew.eval(layer);
    ew.dispatchEvent(new ew.Event("civi:booted"));
    assert.equal(!!ew.document.querySelector(".civi-hg-place-menu:not([hidden])"), owned);
    assert.equal(ew.localStorage.getItem(key), owned ? null : ticket,
      "only the owning tab consumes an explicit return ticket");
    explicit.window.close();
  }
  for (const [label, navigation, marker, ticket, shouldRestore] of [
    ["ordinary Back", "back_forward", token, { entry_token: token }, true],
    ["opening another tab", "navigate", null, { entry_token: token }, false],
    ["reload, even with history state", "reload", token, { entry_token: token }, false],
    ["a different tab's visit", "back_forward", token, { entry_token: "other-token" }, false],
    ["expired handoff", "back_forward", token, { entry_token: token, started_ts: Date.now()-1800001 }, false],
    ["explicit return cannot be replayed", "back_forward", token, { entry_token: token, returning: true }, false]
  ]) {
    const native = make("Civication.html?civicationLite=1#minDag",
      "<body class=civi-app><div id=civiMapWorld></div><button id=btnCiviMap>Kart</button></body>");
    const nw = native.window;
    const nativeTicket = JSON.stringify({ ...snapshot, started_ts: Date.now(), ...ticket });
    nw.localStorage.setItem(key, nativeTicket);
    nw.localStorage.setItem("hg_civi_calendar_v1", state);
    nw.history.replaceState({ keep: "other navigation state", ...(marker ? { [tabStateKey]: marker } : {}) }, "");
    nw.performance.getEntriesByType = type => type === "navigation" ? [{ type: navigation }] : [];
    let seenAppointment = "";
    nw.CivicationSpatialDayBridge = { getMapAppointmentAt(_placeId, appointmentId) { seenAppointment = appointmentId; } };
    nw.PLACES = [{ id: "jernbanetorget", name: "Jernbanetorget", lat: 59.91094, lon: 10.75034 }];
    nw.eval(layer);
    nw.dispatchEvent(new nw.Event("civi:booted"));
    const nativeMenu = nw.document.querySelector(".civi-hg-place-menu:not([hidden])");
    assert.equal(!!nativeMenu, shouldRestore, label);
    assert.equal(nw.localStorage.getItem(key), shouldRestore ? null : nativeTicket, label);
    assert.equal(nw.history.state.keep, "other navigation state", label);
    assert.equal(nw.history.state[tabStateKey], shouldRestore ? undefined : marker || undefined, label);
    assert.equal(nw.location.search, "?civicationLite=1", label);
    assert.equal(nw.location.hash, "#minDag", label);
    assert.equal(nw.localStorage.getItem("hg_civi_calendar_v1"), state, label);
    assert.equal(nw.localStorage.getItem("visited_places"), null, label);
    if (shouldRestore) {
      assert.equal(seenAppointment, "lunch-1", label);
      assert.equal(nw.document.activeElement.id, "civiHgPlaceMenuTitle");
      nativeMenu.querySelector("button[data-place-menu-close]").click();
      nw.dispatchEvent(new nw.PageTransitionEvent("pageshow", { persisted: true }));
      assert.ok(nativeMenu.hidden, "the consumed handoff cannot open the dialog twice");
    }
    native.window.close();
  }

  const cached = make("Civication.html",
    "<body class=civi-app><div id=civiMapWorld></div><button id=btnCiviMap>Kart</button></body>");
  const cw = cached.window;
  cw.performance.getEntriesByType = () => [{ type: "navigate" }];
  cw.eval(layer);
  cw.CivicationHistoryGoPlaceLayer.openPlaceMenu({
    id: "jernbanetorget", name: "Jernbanetorget", lat: 59.91094, lon: 10.75034
  }, "lunch-1");
  const focused = cw.document.querySelector('[data-place-action="visit"]');
  focused.focus();
  cw.history.replaceState({ [tabStateKey]: token }, "");
  cw.localStorage.setItem(key, JSON.stringify({ ...snapshot, started_ts: Date.now(), entry_token: token }));
  cw.dispatchEvent(new cw.PageTransitionEvent("pageshow", { persisted: true }));
  assert.equal(cw.document.querySelectorAll(".civi-hg-place-menu").length, 1, "same dialog in BFCache");
  assert.equal(cw.document.activeElement, focused, "BFCache preserves the action that had focus");
  assert.equal(cw.localStorage.getItem(key), null);
  cached.window.close();
  hg.window.close();
  civi.window.close();
  console.log("PASS: History Go map return restores the same place without advancing time or visit state.");
})();

(function checkConfirmedMapTrip() {
  const files = [
    "js/Civication/core/CivicationStorageAdapter.js", "js/Civication/core/civicationCalendar.js",
    "js/Civication/systems/day/dayCalendarBridge.js", "js/Civication/core/CivicationTravelState.js",
    "js/Civication/ui/CivicationMiniSectionsUI.js", "js/Civication/ui/CivicationHistoryGoPlaceLayer.js",
    "js/Civication/systems/civicationSpatialDayBridge.js"
  ];
  const html=fs.readFileSync(path.join(repoRoot,"Civication.html"),"utf8");
  const dom=new JSDOM(html,{runScripts:"outside-only",pretendToBeVisual:true,url:"https://example.test/Civication.html"});
  const w=dom.window;
  for (const file of files) w.eval(fs.readFileSync(path.join(repoRoot,file),"utf8"));
  w.document.dispatchEvent(new w.Event("DOMContentLoaded"));
  w.CivicationMiniSectionsUI.boot();
  w.CivicationCalendar.setClock({dayIndex:1,currentMinutes:480,phase:"morning",shiftStartMinutes:480});
  // Fixture supplies an existing inbox action and catalog; the real day bridge
  // finds the exact destination, and the real place menu/clock handles arrival.
  w.PLACES = [{id:"jernbanetorget", name:"Jernbanetorget", lat:59.91094, lon:10.75034}];
  let context = {district_id:"sentrum",label:"Sentrum"};
  w.CivicationNextActionSelector = {
    getCurrent: () => ({id:"planned-meeting", subject:"Møte i byen", map_context:context})
  };
  const $ = s=>w.document.querySelector(s);
  const planButton = ()=>$('[data-civi-spatial-plan-id="planned-meeting"]');
  const goToPlannedPlace = () => {
    w.CivicationSpatialDayBridge.decorateMinDay();
    planButton().click();
    assert.ok(w.document.body.classList.contains("civi-mapmode"));
  };
  goToPlannedPlace();
  assert.equal($(".civi-hg-place-menu"),null,"district only opens the map");
  context = {place_id:"missing_place",label:"Ukjent sted"};
  goToPlannedPlace();
  assert.equal($(".civi-hg-place-menu"),null,"unknown ID cannot create a destination");
  context = {place_id:"jernbanetorget",label:"Jernbanetorget"};
  goToPlannedPlace();
  assert.equal($("#civiHgPlaceMenuTitle").textContent,"Jernbanetorget");
  const day = $('[data-place-action="day"]');
  assert.equal(day.hidden,false,"return works even without a trip");
  day.click();
  assert.ok(!w.document.body.classList.contains("civi-mapmode"));
  assert.equal(w.CivicationCalendar.getClock().currentMinutes,480);
  assert.equal(w.CivicationTravelState.getState().travelLog.length,0);
  goToPlannedPlace();
  const trip=$('[data-place-action="travel"]');
  assert.equal(trip.textContent,"Gå dit · ca. 50 min");
  assert.match($("[data-place-travel-hint]").textContent,/08:50/);
  assert.equal(w.CivicationCalendar.getClock().currentMinutes,480);
  trip.click();
  assert.match($(".civi-hg-place-menu-feedback").textContent,/Framme ved Jernbanetorget kl\. 08:50/);
  assert.equal(w.CivicationTravelState.getState().travelLog.length,1);
  assert.equal(w.CivicationCalendar.getClock().currentMinutes,530);
  trip.click();
  assert.equal(w.CivicationCalendar.getClock().currentMinutes,530);
  $('[data-place-action="day"]').click();
  assert.ok(!w.document.body.classList.contains("civi-mapmode"));
  assert.match($("#civiDayArrival").textContent,/Jernbanetorget kl\. 08:50/);
  assert.equal($("#civiDayArrival").hidden,false);
  const reopen = $("#civiDayArrival [data-civi-arrival-place]");
  assert.equal(reopen.textContent,"Vis stedet på kartet");
  reopen.click();
  assert.equal($("#civiHgPlaceMenuTitle").textContent,"Jernbanetorget");
  assert.equal(w.CivicationCalendar.getClock().currentMinutes,530);
  assert.equal(w.CivicationTravelState.getState().travelLog.length,1,"reopening is not travel");
  $('[data-place-action="day"]').click();
  assert.equal(w.localStorage.getItem("visited_places"),null);
  assert.equal(w.CivicationNextActionSelector.getCurrent().id,"planned-meeting",
    "arriving does not consume or finish the pending activity");
  const arrivalLog = JSON.stringify(w.CivicationTravelState.getState().travelLog);
  w.CivicationCalendar.setClock({dayIndex:2,currentMinutes:480});
  w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
  assert.match($("#civiDayArrival").textContent,/Hjemme på Sagene · Nå kl\. 08:00/);
  assert.doesNotMatch($("#civiDayArrival").textContent,/fortsatt ved Jernbanetorget/);
  assert.equal(w.CivicationTravelState.getCurrentLocation().placeId,"civi_home_sagene");
  assert.equal(w.CivicationTravelState.getState().currentLocation.placeId,"jernbanetorget","last actual arrival is still recorded");
  assert.equal(JSON.stringify(w.CivicationTravelState.getState().travelLog),arrivalLog,"morning at home does not invent another walk");
  dom.window.close();
  console.log("PASS: confirmed map action advances the same clock and reaches Min dag.");
})();

// The real authored lunch event, original app DOM, shared clock, travel,
// inbox and answer pipeline. Profile signals are a fixture, not earned merits.
(async function checkDeichmanAppointment() {
  const read = rel => fs.readFileSync(path.join(repoRoot, rel), "utf8");
  const dom = new JSDOM(read("Civication.html"), {
    runScripts: "outside-only", pretendToBeVisual: true, url: "https://example.test/Civication.html"
  });
  const w = dom.window;
  const scripts = [
    "core/CivicationStorageAdapter.js", "core/civicationState.js", "core/civicationCalendar.js",
    "systems/day/dayCalendarBridge.js", "core/CivicationTravelState.js",
    "systems/civicationMailEngine.js", "core/civicationEventEngine.js",
    "systems/civicationSceneInteraction.js", "systems/day/dayChoiceDirector.js",
    "systems/civicationPrivatePhaseMailBuilder.js", "systems/civicationNextActionSelector.js",
    "ui/CivicationMiniSectionsUI.js", "ui/CivicationNextActionUI.js",
    "systems/civicationSpatialDayBridge.js", "ui/CivicationHistoryGoPlaceLayer.js"
  ];
  try {
    scripts.forEach(name => w.eval(read("js/Civication/" + name)));
    w.CivicationJsonStore = { fetchJson: async path => JSON.parse(read(path)) };
    w.dispatchEvent(new w.Event("civi:booted"));
    w.CivicationMiniSectionsUI.boot();
    w.CivicationCalendar.setClock({ dayIndex: 1, phase: "lunch", currentMinutes: 720, shiftStartMinutes: 480 });
    const source = await w.CivicationPrivatePhaseMailBuilder.buildPhaseMail("lunch", null, {
      date: "2026-12-04", signals: { profileTags: ["social"], privatePhaseWeights: { social: 1 } }
    });
    assert.equal(source.source_mail_id, "private_lunch_nettverk_profile_002");
    const deichman = { id: "deichman_bjorvika", name: "Deichman Bjørvika", lat: 59.908689, lon: 10.752129 };
    const station = { id: "jernbanetorget", name: "Jernbanetorget", lat: 59.91094, lon: 10.75034 };
    w.PLACES = [deichman, station];
    const engine = new w.CivicationEventEngine({ maxInbox: 8 });
    w.HG_CiviEngine = engine;
    const clock = w.CivicationCalendar;
    const travel = w.CivicationTravelState;
    const board = w.CivicationSpatialDayBridge;
    const ui = w.CivicationNextActionUI;
    const $ = selector => w.document.querySelector(selector);
    const $choice = id => $(`#civiNextActionModalBody [data-choice-id="${id}"]`);
    const tick = () => new Promise(resolve => require("node:timers").setTimeout(resolve, 60));
    const selected = id => w.CivicationMailEngine.getMail(id);
    const outcomes = [];
    w.showToast = text => outcomes.push(text);
    async function clickChoice(id) {
      $choice(id).click();
      for (let retry = 0; retry < 8 && ui.isAnswerInFlight(); retry += 1) await tick();
      assert.equal(ui.isAnswerInFlight(), false, "answer completed");
    }
    engine.enqueueEvent(source);
    const second = { id: "other_pending", phase_tag: "lunch", subject: "Før lunsj", choices: [{ id: "ok", label: "OK" }] };
    engine.enqueueEvent(second);
    assert.equal(engine.getPendingEvent().event.id, second.id);
    const blocked = await engine.answer(source.id, "A");
    assert.equal(blocked.reason, "appointment_not_available");
    assert.equal(selected(source.id).status, "pending", "no implicit meeting from looking at the map");
    assert.equal(board.getMapAppointmentAt(deichman.id), null, "unrelated next action is not a map appointment");
    assert.equal(board.getMapAppointmentAt(deichman.id, source.id).available, false);
    assert.equal(board.getMapAppointmentAt(station.id, source.id), null, "explicit selection cannot bind a different place");
    engine.setInbox(engine.getInbox().filter(row => row.event?.id !== second.id));

    board.decorateMinDay();
    assert.match($("#civiSpatialDayPlan").textContent, /Deichman Bjørvika.*12\.30/);
    $("#civiLifestoryPanel").replaceChildren();
    assert.ok($("#civiDayPlaces #civiSpatialDayPlan"), "story redraw cannot remove the appointment");
    $(`[data-civi-spatial-plan-id="${source.id}"]`).click();
    assert.equal($("#civiHgPlaceMenuTitle").textContent, "Deichman Bjørvika");
    $('[data-place-action="day"]').click();
    assert.equal(clock.getClock().currentMinutes, 720);
    assert.equal(travel.getCurrentLocation(), null);
    board.decorateMinDay();
    $('[data-civi-spatial-appointment-id]').click();
    await tick();
    assert.equal($choice("A"), null);
    assert.equal($choice("C"), null);
    assert.ok($choice("B"), "declining always remains possible");
    const take = place => {
      const result = travel.takeMapTravel(place, travel.previewMapTravel(place));
      assert.equal(result.ok, true);
    };
    clock.setClock({ phase: "workday", currentMinutes: 660 });
    take(station);
    assert.equal(clock.getClock().currentMinutes, 710);
    clock.setClock({ phase: "lunch", currentMinutes: 745 });
    assert.equal(board.getAppointmentForAction(source.id).state, "travel");
    board.decorateNextAction();
    $("[data-civi-spatial-open-map]").click();
    assert.equal($("#civiHgPlaceMenuTitle").textContent, "Deichman Bjørvika");
    const mapAppointment = $('[data-place-action="appointment"]');
    assert.equal(mapAppointment.hidden, true);
    assert.match($("[data-place-travel-hint]").textContent, /Jernbanetorget.*ca\. 340 m.*12:30.*Dra senest kl\. 12:25/);
    $('[data-place-action="travel"]').click();
    assert.equal(mapAppointment.hidden, false);
    assert.equal(w.document.activeElement, mapAppointment);
    assert.match($("[data-place-appointment-hint]").textContent, /framme i tide/);
    assert.equal(selected(source.id).status, "pending");
    mapAppointment.click();
    assert.ok($choice("A"), "the map opens the existing answer, not another event");
    w.CivicationMiniSectionsUI.closePopup();

    // Open the real room by the lazy-loading entry from Min dag. No note,
    // time, or appointment data may be transferred by opening or closing.
    const opener = $("#btnCiviDayPsychology");
    const noteKey = "hg_psychology_workbench_v1";
    const note = JSON.stringify([{ id: "private-test", title: "Privat fiktivt testnotat" }]);
    w.localStorage.setItem(noteKey, note);
    const snapshot = () => JSON.stringify(Object.keys(w.localStorage).sort().map(key => [key, w.localStorage.getItem(key)]));
    const beforeRoom = snapshot();
    const clockBeforeRoom = JSON.stringify(clock.getClock());
    const travelBeforeRoom = JSON.stringify(travel.getState());
    const roomFetches = [];
    w.fetch = async function (url) {
      assert.match(url, /^data\/psychology\//);
      roomFetches.push(url);
      return { ok: true, json: async () => JSON.parse(read(url)) };
    };
    opener.focus();
    opener.click();
    const failed = $("#psychology-room-script");
    assert.ok(failed);
    const warn = w.console.warn;
    w.console.warn = () => {};
    failed.dispatchEvent(new w.Event("error"));
    await tick();
    w.console.warn = warn;
    assert.match($("#civiDayPsychologyStatus").textContent, /Prøv igjen/);
    assert.equal($("#psychology-room-script"), null, "failed loader can be retried");
    opener.click();
    const loading = $("#psychology-room-script");
    assert.notEqual(loading, failed);
    w.eval(read("js/psychologyRoom.js"));
    loading.dispatchEvent(new w.Event("load"));
    await tick();
    assert.ok(roomFetches.length > 0, "room loaded its actual public content");
    assert.equal($("#psychologyRoomOverlay").getAttribute("aria-hidden"), "false");
    const back = $(".psychology-room-day-return");
    assert.equal(back.textContent, "Til Min dag");
    assert.equal(back.hidden, false);
    $('[data-psych-nav="phenomena"]').click();
    assert.equal(back.hidden, false, "return stays available inside the room");
    back.click();
    assert.equal($("#psychologyRoomOverlay").getAttribute("aria-hidden"), "true");
    assert.equal(w.document.activeElement, opener);
    assert.equal(JSON.stringify(clock.getClock()), clockBeforeRoom);
    assert.equal(JSON.stringify(travel.getState()), travelBeforeRoom);
    assert.equal(snapshot(), beforeRoom, "opening and reading did not change storage");
    assert.equal(w.localStorage.getItem(noteKey), note);
    assert.equal(w.CivicationNextActionSelector.getCurrent().id, source.id);
    assert.equal(selected(source.id).status, "pending");

    // Ordinary room entry must not inherit the Civication-specific return.
    await w.PsychologyRoom.open();
    assert.equal(back.hidden, true);
    w.PsychologyRoom.close();
    opener.click();
    await tick();
    assert.equal(back.hidden, false);
    w.document.dispatchEvent(new w.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    assert.equal(back.hidden, true);
    assert.equal(w.document.activeElement, opener);

    board.decorateMinDay();
    $('[data-civi-spatial-appointment-id]').click();
    assert.equal(clock.getClock().currentMinutes, 750, "deadline is inclusive");
    assert.equal(selected(source.id).status, "pending", "physical arrival in the simulation does not answer the mail");
    ui.render();
    assert.ok($choice("A"));
    assert.equal($choice("C"), null);
    await clickChoice("A");
    assert.equal(selected(source.id).status, "resolved");
    assert.equal(selected(source.id).answeredChoiceId, "A");
    assert.equal(board.getMapAppointmentAt(deichman.id, source.id), null, "a completed lunch cannot reopen from its old map context");
    assert.ok(outcomes.some(text => /god prat/.test(text)));
    assert.equal(clock.getClock().currentMinutes, 770, "only the stated 20 minutes are charged for lunch");

    const home = w.CivicationTravelState.getMapHome();
    assert.equal(w.CivicationTravelState.takeMapTravel(home,w.CivicationTravelState.previewMapTravel(home)).ok,true);
    clock.setClock({ dayIndex: 2, phase: "lunch", currentMinutes: 720 });
    assert.equal(board.describeAppointment(source).state, "unavailable", "yesterday's appointment cannot reopen");
    const late = await w.CivicationPrivatePhaseMailBuilder.buildPhaseMail("lunch", null, {
      date: "2026-12-04", runtimeInstanceKey: "__game_day_2",
      signals: { profileTags: ["social"], privatePhaseWeights: { social: 1 } }
    });
    engine.enqueueEvent(late);
    assert.equal(board.getAppointmentForAction(late.id).state, "travel", "the new lunch requires travel because we went home yesterday");
    w.CivicationHistoryGoPlaceLayer.openPlaceMenu(deichman);
    assert.match($("[data-place-travel-hint]").textContent, /Sagene.*12:55.*12\.30.*rekker du ikke/);
    clock.setClock({ phase: "workday", currentMinutes: 660 });
    take(station);
    clock.setClock({ phase: "lunch", currentMinutes: 746 });
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.match($("[data-place-travel-hint]").textContent, /Jernbanetorget.*12:31.*12\.30.*rekker du ikke/);
    assert.equal(mapAppointment.textContent, "Se svar uten å dra");
    mapAppointment.click();
    assert.equal($choice("A"), null);
    assert.ok($choice("B"), "you can decline without spending travel time");
    assert.equal(clock.getClock().currentMinutes, 746);
    assert.equal(selected(late.id).status, "pending", "opening never answers the appointment");
    w.CivicationMiniSectionsUI.closePopup();
    w.CivicationHistoryGoPlaceLayer.openPlaceMenu(deichman);
    $('[data-place-action="travel"]').click();
    assert.match(mapAppointment.textContent, /gi beskjed/);
    mapAppointment.click();
    assert.equal(clock.getClock().currentMinutes, 751);
    ui.render();
    assert.equal($choice("A"), null);
    assert.ok($choice("C"));
    assert.ok($choice("B"));
    assert.equal((await engine.answer(late.id, "A")).reason, "appointment_not_available");
    await clickChoice("C");
    assert.equal(selected(late.id).answeredChoiceId, "C");
    assert.ok(outcomes.some(text => /gått videre/.test(text)));
    assert.equal(clock.getClock().currentMinutes, 751, "sending an ordinary reply does not consume 45 minutes");
    clock.setClock({ dayIndex: 2, currentMinutes: 1435, phase: "day_end" });
    const beforeMidnight = { id: "fixture_midnight", duration_minutes: 20, choices: [{ id: "A", label: "Fullfør" }] };
    engine.enqueueEvent(beforeMidnight);
    assert.equal((await engine.answer(beforeMidnight.id, "A")).ok, true);
    assert.equal(clock.getClock().dayIndex, 2, "an activity cannot acknowledge tomorrow on behalf of the player");
    assert.equal(clock.getClock().currentMinutes, 1439);
    assert.equal(w.localStorage.getItem("visited_places"), null);
    console.log("PASS: the original Deichman lunch responds to place and time in the existing inbox.");
  } finally {
    dom.window.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

// The culture agenda must be useful on Min dag before the rich map has
// caused its first catalog load. Both layers use the real app DOM.
async function checkColdCultureAgenda(mode = "today") {
  const read = rel => fs.readFileSync(path.join(repoRoot, rel), "utf8");
  const dom = new JSDOM(read("Civication.html"), {
    runScripts: "outside-only", pretendToBeVisual: true, url: "https://example.test/Civication.html"
  });
  const w = dom.window;
  try {
    let calls = 0;
    w.setTimeout = require("node:timers").setTimeout;
    let finishCatalog;
    const load = new Promise(resolve => { finishCatalog = resolve; });
    w.CIVICATION_CANVAS_MAP_ENABLED = true;
    w.DataHub = { loadPlacesBase: () => { calls++; return load; } };
    [
      "core/CivicationStorageAdapter.js", "core/civicationState.js", "core/civicationCalendar.js",
      "systems/day/dayCalendarBridge.js", "core/CivicationTravelState.js",
      "ui/CivicationHistoryGoPlaceLayer.js", "systems/civicationSpatialDayBridge.js"
    ].forEach(name => w.eval(read("js/Civication/" + name)));
    w.CivicationCalendar.setClock({ startDateISO: "2026-12-05", dayIndex: mode === "today" ? 5 : 4, phase: "lunch", currentMinutes: 720 });
    const agenda = () => w.document.getElementById("civiCultureDayAgenda");
    const $ = query => w.document.querySelector(query);
    const tickUntil = async check => {
      for (let i = 0; i < 30 && !check(); i++) await new Promise(resolve => require("node:timers").setTimeout(resolve, 20));
      assert.ok(check(), "the day panel should load the real place on demand");
    };
    const raw = JSON.parse(read("data/places/scenekunst/oslo/places_scenekunst/oslo_nye_teater_hovedscenen.json"));
    const places = Array.isArray(raw) ? raw : raw.places || [raw];
    if (mode === "initiative") {
      let retries = 0;
      w.CivicationFriendMessages = { async refreshFriendInitiatives() {
        retries++;
        return w.CivicationHistoryGoPlaceLayer.getPlaces() === null
          ? { ok: false, reason: "catalogue_not_ready", created: 0 }
          : { ok: true, created: 0 };
      } };
      w.CivicationSpatialDayBridge.scheduleRender();
      await tickUntil(() => retries >= 1 && calls === 1);
      finishCatalog(places);
      await tickUntil(() => retries >= 2);
      assert.equal(calls, 1, "friend initiatives use the one shared catalog load");
      assert.equal(w.document.body.classList.contains("civi-mapmode"), false);
      assert.equal(w.CivicationCalendar.getClock().currentMinutes, 720);
      console.log("PASS: a friend's initiative retries after loading places without requiring the map.");
      return;
    }
    if (mode === "future") {
      const forward = '[data-civi-culture-future-map="oslonye_snofall_20261209"]';
      await tickUntil(() => !!$(forward));
      assert.equal(calls, 0, "just viewing the upcoming programme does not pre-load the map");
      $(forward).click();
      assert.equal(calls, 1);
      assert.equal($("#civiHgPlaceMenuTitle"), null, "no invented place card while the source is loading");
      finishCatalog(places);
      await tickUntil(() => /Oslo Nye/.test($("#civiHgPlaceMenuTitle")?.textContent || ""));
      assert.ok(!$(".civi-hg-place-menu").hidden);
      assert.equal(w.CivicationCalendar.getClock().currentMinutes, 720);
      console.log("PASS: future invitation opens the real venue from Min dag on a cold map.");
      return;
    }
    assert.equal(w.CivicationSpatialDayBridge.setCulturePlan("oslonye_snofall_20261209", true).ok, true);
    await tickUntil(() => !!agenda() && calls === 1);
    assert.match(agenda().textContent, /Beregner gangtid/);
    finishCatalog(places);
    await tickUntil(() => /Anbefalt avreise kl\./.test(agenda()?.textContent || ""));
    assert.match(agenda().textContent, /Anbefalt avreise kl\. 17\.15 \(gangtidsanslag\)/);
    assert.ok(agenda().querySelector("[data-civi-culture-agenda-map]"));
    assert.equal(calls, 1);
    assert.equal(w.CivicationCalendar.getClock().currentMinutes, 720);
    assert.equal(w.document.body.classList.contains("civi-mapmode"), false);
    console.log("PASS: Min dag loads the venue catalog for an agenda without opening the map.");
  } finally {
    dom.window.close();
  }
}
Promise.all([checkColdCultureAgenda(), checkColdCultureAgenda("future"), checkColdCultureAgenda("initiative")])
  .catch(error => { console.error(error); process.exitCode = 1; });
