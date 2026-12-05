#!/usr/bin/env node
// Production content/resolver/UI: recover empty phases without losing choices,
// follow the actual job, and keep unmapped jobs out of a former job's story.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const ROOT = path.join(__dirname, "..");
const KEY = "civication_lifestory_v1";
const cleaner = { career_id: "naeringsliv", role_key: "renholder", title: "Renholder" };
const clerk = { career_id: "naeringsliv", role_key: "ekspeditor", title: "Ekspeditør" };
const warehouse = { career_id: "naeringsliv", role_key: "lager_og_driftsmedarbeider", title: "Lager- og driftsmedarbeider" };
const CHAIN = [
  "js/Civication/systems/civicationCareerRoleResolver.js",
  "js/Civication/lifestory/lifestoryContent.js",
  "js/Civication/lifestory/lifestoryState.js",
  "js/Civication/lifestory/lifestoryRunner.js",
  "js/Civication/lifestory/lifestoryEndings.js"
];
async function waitFor(check, label) {
  for (let i = 0; i < 200; i++) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  throw new Error("Timed out: " + label);
}
async function boot({ position = cleaner, save = null, configure = () => {} } = {}) {
  const dom = new JSDOM('<!doctype html><body><header id="civiLifestoryHeaderStatus"></header><section id="civiLifestoryPanel"></section></body>', {
    url: "https://example.test/Civication.html", runScripts: "outside-only"
  });
  const w = dom.window;
  if (save) w.localStorage.setItem(KEY, JSON.stringify(save));
  w.fetch = async resource => {
    const file = path.join(ROOT, String(resource));
    return fs.existsSync(file) ? { ok: true, json: async () => JSON.parse(fs.readFileSync(file, "utf8")) } : { ok: false };
  };
  let active = position;
  let opened = 0;
  w.CivicationState = { getActivePosition: () => active };
  w.CivicationNextActionUI = { open: () => { opened++; } };
  for (const file of CHAIN) w.eval(fs.readFileSync(path.join(ROOT, file), "utf8"));
  await configure(w);
  w.eval(fs.readFileSync(path.join(ROOT, "js/Civication/ui/CivicationLifestoryUI.js"), "utf8"));
  const panel = w.document.getElementById("civiLifestoryPanel");
  const current = () => JSON.parse(w.localStorage.getItem(KEY));
  await waitFor(() => panel.children.length && !panel.querySelector('[data-lifestory-role-status="loading"]'), "initial job adoption");
  return {
    w, panel, current, close: () => dom.window.close(), opened: () => opened,
    setJob(next) { active = next; w.dispatchEvent(new w.Event("updateProfile")); }
  };
}
async function checkRetailRhythm() {
  let phase = "morning";
  const configure = (w) => {
    const phases = ["morning", "forenoon", "workday", "lunch", "afternoon", "dinner", "evening", "day_end"];
    w.CivicationCalendar = {
      DAY_PHASES: phases,
      getClock: () => ({ dayIndex: 1, phase }),
      getPhase: () => phase
    };
    w.eval(fs.readFileSync(path.join(ROOT, "js/Civication/lifestory/civicationSharedPriceCase.js"), "utf8"));
    w.CivicationNextActionSelector = {
      getCurrent: () => ({ id: "start-shift", slot: "go_to_work", isAnswerable: true, choices: [{ id: "go_to_work" }] })
    };
    w.CivicationNextActionUI.answerCurrent = async (id, choice) => {
      assert.equal(id, "start-shift");
      assert.equal(choice, "go_to_work");
      phase = "forenoon";
      w.dispatchEvent(new w.Event("civi:workdayStarted"));
      return { ok: true };
    };
  };
  const app = await boot({ position: clerk, configure });
  assert.equal(app.w.CivicationLifestoryUI.retailCheckpoint("commute").subject, "Før du går på jobb");
  app.panel.querySelector("[data-lifestory-scene='privat_morgen_start']").click();
  app.panel.querySelector("[data-lifestory-choice='sette_av_en_time']").click();
  assert.equal(app.current().tidligereValg.egen_time_satt, true);
  assert.equal(phase, "morning");
  assert.ok(app.panel.querySelector('[data-retail-wait="forenoon"]'));
  assert.equal(app.w.CivicationLifestoryUI.getCurrentSceneInfo().sceneId, null);
  const saved = app.current();
  app.close();

  const restored = await boot({ position: clerk, save: saved, configure });
  const morning = restored.w.CivicationLifestoryUI;
  assert.ok(restored.panel.querySelector('[data-retail-wait="forenoon"]'));
  assert.equal(morning.retailCheckpoint("commute"), null);
  assert.equal(morning.retailCheckpoint("price"), null);
  restored.panel.querySelector("[data-retail-departure]").click();
  assert.equal(morning.getCurrentSceneInfo().sceneId, "apning_01_forste_okt");
  assert.equal(morning.retailCheckpoint("price").subject, "Før du tar den første kunden");
  restored.panel.querySelector("[data-lifestory-choice='sjekk_plakatene']").click();
  assert.equal(morning.retailCheckpoint("price"), null);
  assert.equal(restored.current().tidligereValg.sjekket_priser_foer_aapning, true);
  assert.equal(restored.current().tidligereValg.egen_time_satt, true);
  await new Promise(resolve => setTimeout(resolve, 0)); // finish the departure UI promise
  restored.w.dispatchEvent(new restored.w.Event("civi:dayReady"));
  const reachWait = (target) => {
    for (let i = 0; i < 25; i++) {
      if (restored.panel.querySelector('[data-retail-wait="' + target + '"]')) return;
      const next = restored.panel.querySelector("[data-lifestory-choice]:not([disabled])");
      assert.ok(next, "a playable scene before " + target);
      next.click();
    }
    assert.fail("could not reach " + target);
  };
  const enter = (target) => {
    phase = target;
    restored.w.dispatchEvent(new restored.w.Event("civi:dayPhaseChanged"));
  };
  reachWait("lunch");
  enter("lunch");
  assert.equal(morning.getCurrentSceneInfo().sceneId, "lunsj_01_pausen");
  reachWait("afternoon");
  enter("afternoon");
  assert.equal(morning.getCurrentSceneInfo().sceneId, "varen_01_som_ikke_finnes");
  reachWait("evening");
  enter("evening");
  assert.ok(restored.panel.querySelector("[data-lifestory-choice]"));
  restored.close();
}

async function checkJoblessRhythm() {
  let phase = "morning";
  const phases = ["morning", "forenoon", "workday", "lunch", "afternoon", "dinner", "evening", "day_end"];
  const app = await boot({ position: null, configure(w) {
    w.CivicationCalendar = {
      DAY_PHASES: phases, getClock: () => ({ dayIndex: 1, phase }), getPhase: () => phase,
      advancePhase() { phase = phases[phases.indexOf(phase) + 1]; }
    };
    w.CivicationDailyMailBuilder = {
      inspect: () => ({ runtime: { items: [] } }),
      async enqueueNext(_engine, options) { assert.equal(options.samePhaseOnly, true); }
    };
    for (const name of ["day/dayProgressionController", "civicationNextActionSelector"]) {
      w.eval(fs.readFileSync(path.join(ROOT, "js/Civication/systems", name + ".js"), "utf8"));
    }
  } });
  const progress = app.w.CivicationDayProgression;
  assert.equal(progress.inspect().reason, "lifestory_phase_checkpoint");
  assert.equal((await progress.advancePhaseIfReady()).advanced, false);
  assert.equal(app.w.CivicationNextActionSelector.getCurrent().isStoryCheckpoint, true);
  for (const [scene, choice] of [
    ["privat_morgen_start", null], ["morgen_01_din_egen_plan", "sette_av_en_time"], ["meldekort_01_fristen", "utsett"]
  ]) {
    assert.equal(app.w.CivicationLifestoryUI.getCurrentSceneInfo().sceneId, scene);
    const button = app.panel.querySelector(choice ? '[data-lifestory-choice="' + choice + '"]' : "[data-lifestory-choice]");
    button.click();
  }
  assert.equal(phase, "morning");
  assert.equal(app.w.CivicationLifestoryUI.getCurrentSceneInfo().sceneId, null);
  assert.ok(app.panel.querySelector('[data-jobless-wait="forenoon"]'));
  app.panel.querySelector('[data-jobless-advance="forenoon"]').click();
  await waitFor(() => app.w.CivicationLifestoryUI.getCurrentSceneInfo()?.sceneId === "soknad_01_hullet", "explicit formiddag");
  assert.equal(phase, "forenoon");
  assert.equal((await progress.advancePhaseIfReady()).advanced, false);
  app.panel.querySelector("[data-lifestory-choice]").click();
  app.panel.querySelector('[data-lifestory-choice="mangler_bekreftelsen"]').click();
  assert.equal(app.current().tidligereValg.utsatte_meldekortet, true);
  assert.ok(app.panel.querySelector('[data-jobless-wait="lunch"]'));
  await waitFor(() => app.panel.querySelector('[data-jobless-advance="lunch"]:not([disabled])'), "lunch button ready");
  app.panel.querySelector('[data-jobless-advance="lunch"]').click();
  await waitFor(() => app.w.CivicationLifestoryUI.getCurrentSceneInfo()?.sceneId === "lunsj_01_pausen", "explicit lunch");
  assert.equal(phase, "lunch");
  assert.equal(progress.inspect().canAdvance, false);
  app.close();
}

async function checkJoblessMailOwnershipAfterRollover() {
  const first = await boot({ position: null, configure(w) {
    w.CivicationCalendar = { getClock: () => ({ dayIndex: 2 }) };
  } });
  const save = first.current();
  first.close();
  save.dag = 2;
  save.livsdag = 2;
  save.kalenderDag = 2;
  save.spilteScener.push("meldekort_01_fristen");
  const restored = await boot({ position: null, save, configure(w) {
    w.CivicationCalendar = { getClock: () => ({ dayIndex: 2 }) };
  } });
  const reserve = restored.w.CivicationLifestoryUI.reservesJoblessStoryMail;
  assert.equal(reserve("arbeidsledig_nav_002"), true, "played report does not return as legacy mail");
  assert.equal(reserve("arbeidsledig_nav_001"), false, "older save without a document choice keeps the fallback");
  assert.equal(reserve("arbeidsledig_soknad_002"), false, "real job offer stays independent");
  restored.close();
}

async function checkHandoverAndThirdShift() {
  const Content = require("../js/Civication/lifestory/lifestoryContent.js");
  const State = require("../js/Civication/lifestory/lifestoryState.js");
  const Runner = require("../js/Civication/lifestory/lifestoryRunner.js");
  const read = file => JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
  const manifest = read("data/Civication/lifestory/manifest.json");
  const entry = manifest.roles.ekspeditor;
  const content = Content.buildContent({
    role: read(entry.role), roleScenes: read(entry.scenes), roleThreads: read(entry.threads),
    phaseDefinitions: read(manifest.shared.phaseDefinitions), lifeScenes: read(manifest.life.scenes),
    lifeThreads: read(manifest.life.threads)
  });

  for (const cut of [false, true]) {
    const save = State.createInitialState(content);
    for (let i = 0; !save.dagFerdig; i++) {
      assert.ok(i < 55, "first shift must terminate");
      const scene = Runner.selectNextScene(save, content);
      Runner.applyChoice(save, content, scene.id,
        scene.id === "lukking_01_fem_minutter" && cut ? "kutt_hjornene" : scene.valg[0].id);
    }
    Runner.startNextDay(save, content);
    save.kalenderDag = 2;
    let phase = "morning";
    let day = 2;
    const phases = ["morning", "forenoon", "workday", "lunch", "afternoon", "dinner", "evening", "day_end"];
    const configure = (w) => {
      w.CivicationCalendar = {
        DAY_PHASES: phases, getClock: () => ({ dayIndex: day, phase }), getPhase: () => phase,
        advancePhase() { phase = phases[phases.indexOf(phase) + 1]; }
      };
      w.CivicationDailyMailBuilder = {
        inspect: () => ({ runtime: { items: [] } }),
        async enqueueNext(_engine, options) { assert.equal(options.samePhaseOnly, true); }
      };
      w.eval(fs.readFileSync(path.join(ROOT, "js/Civication/systems/day/dayProgressionController.js"), "utf8"));
      w.CivicationNextActionSelector = {
        getCurrent: () => phase === "morning" ? {
          id: "start-second-shift", slot: "go_to_work", isAnswerable: true, choices: [{ id: "go_to_work" }]
        } : null
      };
      w.CivicationNextActionUI.answerCurrent = async (id, choice) => {
        assert.equal(id, "start-second-shift");
        assert.equal(choice, "go_to_work");
        phase = "forenoon";
        w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
        return { ok: true };
      };
    };

    const app = await boot({ position: clerk, save, configure });
    const ui = app.w.CivicationLifestoryUI;
    const followup = cut ? "d2_morgen_rotet_etter_deg" : "d2_morgen_lukkingen_synes";
    for (let i = 0; !app.panel.querySelector("[data-retail-departure]"); i++) {
      assert.ok(i < 20, "private morning should reach the departure button");
      assert.ok(ui.retailCheckpoint("commute"), "commute waits for private morning");
      assert.notEqual(ui.getCurrentSceneInfo().sceneId, followup, "no handover conversation at home");
      app.panel.querySelector("[data-lifestory-choice]:not([disabled])").click();
    }
    app.panel.querySelector("[data-retail-departure]").click();
    await waitFor(() => phase === "forenoon", "second shift begins");
    for (let i = 0; ui.getCurrentSceneInfo().sceneId !== followup; i++) {
      assert.ok(i < 15, "second shift must lead to the actual handover outcome");
      app.panel.querySelector("[data-lifestory-choice]:not([disabled])").click();
    }
    const progress = app.w.CivicationDayProgression;
    assert.equal(progress.inspect().storyCheckpoint.id, "retail-story:" + followup);
    assert.equal((await progress.advancePhaseIfReady()).advanced, false);
    const before = app.current();
    app.close();

    const restored = await boot({ position: clerk, save: before, configure });
    assert.equal(restored.w.CivicationLifestoryUI.getCurrentSceneInfo().sceneId, followup);
    const selected = cut ? "innrom_og_fiks" : "ta_imot";
    restored.panel.querySelector('[data-lifestory-choice="' + selected + '"]').click();
    assert.ok(restored.current().tidligereValg[cut ? "innrommet_snarveien" : "fortalte_om_lukkingen"]);
    assert.equal(restored.current().arkiv.filter(row => row.sceneId === followup).length, 1);
    const thirdSave = restored.current();
    restored.close();
    for (let i = 0; !thirdSave.dagFerdig; i++) {
      assert.ok(i < 55, "second shift must terminate");
      const scene = Runner.selectNextScene(thirdSave, content);
      const choice = scene.id === "d2_ettermiddag_nokkelen"
        ? (cut ? "en_uke_til" : "ta_ansvaret") : scene.valg[0].id;
      Runner.applyChoice(thirdSave, content, scene.id, choice);
    }
    Runner.startNextDay(thirdSave, content);
    day = thirdSave.kalenderDag = 3;
    phase = "morning";
    const third = await boot({ position: clerk, save: thirdSave, configure });
    const ui3 = third.w.CivicationLifestoryUI;
    assert.equal(!!third.current().tidligereValg.ekspeditor_disknokkel_utlevert, !cut);
    assert.equal(!!third.current().tidligereValg.ekspeditor_returfullmakt_aktiv, !cut);
    for (let i = 0; !third.panel.querySelector("[data-retail-departure]"); i++) {
      assert.ok(i < 20, "third morning must lead to departure");
      assert.notEqual(ui3.getCurrentSceneInfo().sceneId, "d3_stamkunden_prismatch");
      third.panel.querySelector("[data-lifestory-choice]:not([disabled])").click();
    }
    assert.equal(ui3.getCurrentSceneInfo().sceneId, null, "price match is not a morning map action");
    third.panel.querySelector("[data-retail-departure]").click();
    await waitFor(() => phase === "forenoon", "third shift begins");
    for (let i = 0; ui3.getCurrentSceneInfo().sceneId !== "d3_stamkunden_prismatch"; i++) {
      assert.ok(i < 15, "price match must be playable at work");
      third.panel.querySelector("[data-lifestory-choice]:not([disabled])").click();
    }
    assert.equal(ui3.calendarStoryCheckpoint("forenoon").id, "retail-story:d3_stamkunden_prismatch");
    const priceChoice = cut ? "gi_etter_igjen" : "hold_regelen_vennlig";
    third.panel.querySelector('[data-lifestory-choice="' + priceChoice + '"]').click();
    assert.equal(ui3.getCurrentSceneInfo().sceneId, cut ? "d3_pris_02_meld_avslag" : "d3_pris_02_lene_svarer");
    assert.equal(!!third.current().tidligereValg.d3_pris_avvik_apent, cut);
    assert.equal(!!third.current().tidligereValg.d3_pris_lene_spurt, !cut);
    third.close();
  }
}

async function main() {
  await checkRetailRhythm();
  await checkHandoverAndThirdShift();
  await checkJoblessRhythm();
  await checkJoblessMailOwnershipAfterRollover();
  // The shell may already be ready before this UI subscribes to boot events.
  const app = await boot();
  assert.equal(app.current().rolle, "renholder");
  assert.ok(app.panel.querySelector("[data-lifestory-choice]"));
  app.panel.querySelector("[data-lifestory-choice]").click();
  assert.equal(app.current().arkiv.length, 1);
  assert.ok(app.panel.querySelector(".civi-lifestory-konsekvens"), "choice has visible feedback");
  const beforeUnsupported = app.current();

  app.setJob(warehouse);
  await waitFor(() => app.panel.querySelector("[data-lifestory-personal-only]"), "unmapped job keeps private life");
  assert.equal(app.panel.querySelector('[data-lifestory-role-status="unavailable"]'), null,
    "a formal job without a work pack no longer disables the entire Life Story");
  assert.ok(app.panel.querySelector("[data-lifestory-choice]"),
    "private choices remain available without pretending the former job is current");
  assert.ok(app.w.CivicationLifestoryUI.getCurrentSceneInfo()?.sceneId,
    "the current private scene comes from the authored story");
  assert.equal(app.w.CivicationLifestoryUI.getDaySyncState()?.dagFerdig, false,
    "an unfinished private day still gates canonical calendar rollover");
  assert.doesNotMatch(app.panel.textContent, /Meldekort må sendes/,
    "former NAV unemployment work is not replayed as private life");
  assert.deepEqual(app.current(), beforeUnsupported,
    "entering private-only presentation does not fabricate a new role or choice");

  const reload = await boot({ position: warehouse, save: app.current() });
  assert.ok(reload.panel.querySelector('[data-lifestory-personal-only]'), "reload restores private mode");
  assert.deepEqual(reload.current().arkiv, beforeUnsupported.arkiv);
  reload.close();
  app.setJob(cleaner);
  await waitFor(() => app.panel.querySelector("[data-lifestory-choice]"), "return to cleaner");
  assert.deepEqual(app.current().arkiv, beforeUnsupported.arkiv);

  // A position change while the manifest is being fetched is not discarded.
  const resolve = app.w.CivicationLifestoryContent.resolveRoleIdForActivePosition;
  let release, resolving = false;
  app.w.CivicationLifestoryContent.resolveRoleIdForActivePosition = async active => {
    if (active.role_key === "ekspeditor") {
      resolving = true;
      await new Promise(done => { release = done; });
    }
    return resolve(active);
  };
  app.setJob(clerk);
  await waitFor(() => resolving, "delayed mapping");
  app.setJob(cleaner);
  release();
  await waitFor(() => app.panel.querySelector("[data-lifestory-choice]"), "cancelled switch returns to the already adopted job");
  assert.deepEqual(app.current().arkiv, beforeUnsupported.arkiv);
  resolving = false;
  app.setJob(clerk);
  await waitFor(() => resolving, "second delayed mapping");
  app.setJob(warehouse);
  release();
  await waitFor(() => app.panel.querySelector('[data-lifestory-personal-only]'), "latest job wins");
  assert.equal(app.current().rolle, "renholder", "stale clerk mapping was never committed");

  // A failed lookup can actually be retried; failure is not memoized.
  const warnings = [];
  const warn = app.w.console.warn;
  app.w.console.warn = (...args) => warnings.push(args);
  app.w.CivicationLifestoryContent.resolveRoleIdForActivePosition = async () => { throw new Error("temporary lookup failure"); };
  app.setJob(clerk);
  await waitFor(() => app.panel.querySelector("[data-lifestory-retry]"), "recoverable error");
  assert.equal(warnings.length, 1, "lookup failure is logged once");
  app.w.console.warn = warn;
  assert.equal(app.w.CivicationLifestoryUI.getDaySyncState().dagFerdig, false, "failed mapping cannot skip unfinished story");
  app.w.CivicationLifestoryContent.resolveRoleIdForActivePosition = resolve;
  app.panel.querySelector("[data-lifestory-retry]").click();
  await waitFor(() => app.current().rolle === "ekspeditor", "retry adopts correct role");
  app.setJob(null);
  await waitFor(() => app.current().rolle === "arbeidsledig", "job loss resumes unemployment story");
  assert.deepEqual(app.current().rolleTilstander.renholder.arkiv, beforeUnsupported.arkiv);
  app.close();

  const missingResolver = await boot({ configure(w) {
    delete w.CivicationCareerRoleResolver;
  } });
  assert.ok(missingResolver.panel.querySelector('[data-lifestory-role-status="error"]'),
    "missing resolver has a recoverable explanation instead of a permanent spinner");
  assert.ok(missingResolver.panel.querySelector("[data-lifestory-next-action]"));
  missingResolver.w.eval(fs.readFileSync(path.join(ROOT, CHAIN[0]), "utf8"));
  missingResolver.panel.querySelector("[data-lifestory-retry]").click();
  await waitFor(() => missingResolver.current().rolle === "renholder" &&
    missingResolver.panel.querySelector("[data-lifestory-choice]"), "retry after resolver arrives");
  missingResolver.close();

  // Real content with an empty opening phase: reach the first authored scene
  // without inventing a choice, an extra story day, or a calendar rollover.
  const opening = await boot({ configure(w) {
    const load = w.CivicationLifestoryContent.loadContent;
    w.CivicationLifestoryContent.loadContent = async id => {
      const content = await load(id);
      return { ...content, faser: [{ id: "tom_start", navn: "Tidlig morgen" }, ...content.faser] };
    };
  } });
  assert.ok(opening.panel.querySelector("[data-lifestory-choice]"));
  assert.notEqual(opening.current().fase, "tom_start");
  assert.equal(opening.current().dag, 1);
  assert.equal(opening.current().arkiv.length, 0);
  opening.close();

  const quiet = await boot({ configure(w) {
    const load = w.CivicationLifestoryContent.loadContent;
    w.CivicationLifestoryContent.loadContent = async id => {
      const content = await load(id);
      return { ...content, scenes: content.scenes.filter(scene => scene.dag !== 1) };
    };
  } });
  assert.equal(quiet.current().dagFerdig, true, "empty day has an actionable summary");
  assert.equal(quiet.current().arkiv.length, 0, "empty phases do not fabricate choices");
  quiet.panel.querySelector("[data-lifestory-next-day]").click();
  assert.equal(quiet.current().dag, 2);
  assert.ok(quiet.panel.querySelector("[data-lifestory-choice]"), "next authored day remains playable");
  const nextSceneHeading = quiet.panel.querySelector(".civi-lifestory-scene h3");
  assert.ok(nextSceneHeading, "the next day has a readable heading");
  assert.equal(quiet.w.document.activeElement, nextSceneHeading,
    "the removed Start neste dag button transfers keyboard focus to day 2");
  assert.equal(nextSceneHeading.getAttribute("tabindex"), "-1",
    "programmatic heading focus must not insert a new tab stop");
  quiet.close();

  // Pausing a real Wave scene must survive load-time empty-phase recovery.
  let pausedId;
  const paused = await boot({ configure: async w => {
    const content = await w.CivicationLifestoryContent.loadContent("renholder");
    const state = w.CivicationLifestoryState.createInitialState(content);
    const runner = w.CivicationLifestoryRunner;
    for (let i = 0; i < 200; i++) {
      const scene = runner.selectNextScene(state, content);
      if (scene?.id.startsWith("wave_a_c17_")) {
        pausedId = scene.id;
        state.threadState[scene.threadId].status = "dormant";
        state.tidligereValg["wa_paused_" + scene.threadId] = "active";
        w.CivicationLifestoryState.save(state);
        const load = w.CivicationLifestoryContent.loadContent;
        w.CivicationLifestoryContent.loadContent = async id => {
          const loaded = await load(id);
          return { ...loaded, scenes: loaded.scenes.filter(s =>
            s.dag !== state.dag || s.fase !== state.fase || s.id === pausedId) };
        };
        return;
      }
      if (scene) runner.applyChoice(state, content, scene.id, scene.valg[0].id);
      else if (state.dagFerdig) runner.startNextDay(state, content);
      else runner.advance(state, content);
    }
    throw new Error("Wave C17 entry not reached");
  } });
  assert.ok(paused.panel.querySelector("[data-lifestory-empty-phase]"));
  assert.equal(paused.current().dagFerdig, false);
  assert.ok(!paused.current().spilteScener.includes(pausedId));
  paused.panel.querySelector('[data-wave-a-command="resume"]').click();
  assert.equal(paused.panel.querySelector("[data-lifestory-choice]").getAttribute("data-lifestory-scene"), pausedId,
    "resume restores exactly the paused scene");
  paused.close();
  await dayEventJourney();
  console.log("civication player journey ok (startup, choices, empty phases, pause/reload, unmapped job, race, retry, job loss)");
}

// Exercise the real selector, modal and mail writer. The day-program/engine
// fixtures are explicit boundaries: this verifies UI routing, not the authored
// coverage or economic balancing of every career package.
async function dayEventJourney() {
  const scripts = [
    "js/Civication/systems/civicationMailEngine.js",
    "js/Civication/systems/civicationNextActionSelector.js",
    "js/Civication/ui/CivicationNextActionUI.js"
  ];
  let row, runtime, phase = "forenoon", deliveries = 0, answers = 0, advances = 0;
  let lifeLabel = "Aleneforelder";
  const app = await boot({ position: warehouse, configure(w) {
    const scope = w.CivicationCareerRoleResolver.resolveCareerRoleScope(warehouse);
    row = { id: "journey_delivery", subject: "En skadet pall", situation: ["Du oppdager en skade før varen sendes."],
      mail_class: "daily_workday", role_scope: scope, status: "queued", phase,
      choices: [{ id: "report", label: "Meld fra før utsending" }] };
    runtime = { role_scope: scope, items: [row] };
    w.CivicationCalendar = { getPhase: () => phase };
    w.CivicationLifePositions = { getLifeContext: () => ({ primary_life_position: { label: lifeLabel } }) };
    w.CivicationDayProgression = {
      inspect: () => ({ phase, phaseLabel: phase === "day_end" ? "Dagslutt" : "Formiddag",
        reason: phase === "day_end" ? "at_last_phase" : "pending", canAdvance: false,
        openItemsInPhase: row ? 1 : 0,
        pendingItem: row?.status === "delivered" ? row : null,
        nextQueuedItem: row?.status === "queued" ? row : null,
        phaseBundle: { items: row ? [row] : [] } }),
      advancePhaseIfReady: () => { advances++; return { advanced: false }; }
    };
    w.CivicationDailyMailBuilder = {
      inspect: () => ({ runtime }),
      startToday: () => { throw new Error("valid preview must not rebuild the day"); },
      enqueueNext: () => {
        deliveries++;
        row.status = "delivered";
        w.CivicationMailEngine.sendMail(row);
        return { enqueued: true };
      }
    };
    w.HG_CiviEngine = { answer: async (id, choice) => {
      assert.equal(id, "journey_delivery");
      assert.equal(choice, "report");
      answers++;
      row.status = "answered";
      row = null;
      w.CivicationMailEngine.sendMail({ id: "journey_followup", subject: "Kollegaen følger opp",
        situation: ["Skaden er meldt fra om."], mail_class: "daily_workday", role_scope: scope,
        choices: [{ id: "read", label: "Les tilbakemeldingen" }] });
      return { ok: true };
    } };
    for (const file of scripts) w.eval(fs.readFileSync(path.join(ROOT, file), "utf8"));
  } });
  const { w, panel } = app;
  const savedStory = w.localStorage.getItem(KEY);
  await waitFor(() => panel.querySelector("[data-lifestory-personal-only]"), "job does not suppress private scene");
  assert.match(panel.textContent, /Lager- og driftsmedarbeider/);
  assert.ok(panel.querySelector("[data-lifestory-choice]"), "private play remains in Min dag");
  assert.doesNotMatch(panel.textContent, /En skadet pall|Du oppdager en skade/,
    "work inbox preview no longer displaces private story in Min dag");
  assert.equal(w.CivicationMailEngine.getMail(row.id), null, "reading private story never delivers queued mail");
  assert.equal(deliveries + answers + advances, 0, "reading Min dag has no gameplay side effects");
  w.CivicationNextActionUI.open();
  await waitFor(() => w.document.querySelector("[data-civi-next-action-open-queued]"), "canonical queued surface");
  assert.equal(w.document.querySelectorAll("[data-civi-next-action-answer]").length, 0);
  w.document.querySelector("[data-civi-next-action-open-queued]").click();
  await waitFor(() => w.document.querySelector("[data-civi-next-action-answer]"), "delivered choice");
  assert.equal(deliveries, 1);
  assert.ok(panel.querySelector("[data-lifestory-personal-only]"),
    "opening the work inbox does not replace the personal narrative");
  const answer = w.document.querySelector("[data-civi-next-action-answer]");
  answer.click(); answer.click();
  await waitFor(() => !w.CivicationNextActionUI.isAnswerInFlight() &&
    w.CivicationMailEngine.getMail("journey_delivery")?.resolved === true,
  "work answer is committed without overwriting Min dag");
  assert.equal(answers, 1, "double click routes one consequence through the real mail writer");
  assert.equal(w.CivicationMailEngine.getMail("journey_delivery").resolved, true);
  assert.equal(w.CivicationMailEngine.getMail("journey_followup").resolved, false);
  assert.equal(w.localStorage.getItem(KEY), savedStory, "daily events do not fabricate Life Story progress");

  lifeLabel = "Student";
  w.dispatchEvent(new w.Event("civi:lifePositionChanged"));
  assert.ok(panel.querySelector("[data-lifestory-personal-only]"),
    "a changed private life position does not switch back to a former job story");
  // An inbox event from a former job is hidden even if a legacy selector can
  // still see it during the handover. The recovery button remains available.
  const formerChoice = w.document.querySelector("[data-civi-next-action-answer]");
  let releaseJobDay;
  w.CivicationDailyMailBuilder.startToday = () => new Promise(resolve => { releaseJobDay = resolve; });
  app.setJob({ career_id: "naeringsliv", role_key: "sjafor", title: "Sjåfør" });
  await waitFor(() => panel.textContent.includes("Sjåfør"), "new unsupported job");
  assert.equal(panel.querySelector("[data-lifestory-day-event]"), null);
  assert.equal(w.document.querySelector("[data-civi-next-action-answer]"), null, "already open modal removes former job choices");
  formerChoice.click();
  w.CivicationNextActionUI.open();
  await waitFor(() => releaseJobDay, "new job day is loading");
  assert.equal(w.document.querySelector("[data-civi-next-action-answer]"), null, "loading cannot expose stale inbox choices");
  releaseJobDay({ ok: false });
  await waitFor(() => w.document.querySelector("[data-civi-next-action-retry]"), "failed new job recovery stays closed to old choices");
  assert.equal(w.document.querySelector("[data-civi-next-action-answer]"), null);
  assert.equal(answers, 1, "former job cannot receive another consequence during handover");
  app.setJob(warehouse);
  await waitFor(() => panel.querySelector("[data-lifestory-personal-only]"), "return to private life with an active job");
  w.CivicationMailEngine.archiveMail("journey_followup");
  phase = "day_end";
  w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
  assert.ok(panel.querySelector("[data-lifestory-personal-only]"),
    "end-of-day inbox remains separate from the private scene");
  assert.equal(advances, 0, "private-story rendering never rolls the calendar");
  app.close();

  const recovery = await boot({ position: warehouse, configure(w) {
    for (const file of scripts) w.eval(fs.readFileSync(path.join(ROOT, file), "utf8"));
  } });
  recovery.w.CivicationNextActionUI.open();
  const doc = recovery.w.document;
  await waitFor(() => doc.querySelector("[data-civi-next-action-retry]"), "recoverable missing daily builder");
  assert.match(doc.getElementById("civiNextActionModalBody").textContent, /Dagens hendelser kunne ikke hentes/);
  assert.doesNotMatch(doc.getElementById("civiNextActionModalBody").textContent, /role_scope|missing_daily_mail_builder/);
  recovery.w.DEBUG = true;
  recovery.w.CivicationNextActionUI.render();
  assert.match(doc.querySelector(".civi-next-action-debug-error").textContent, /missing_daily_mail_builder/);
  recovery.w.DEBUG = false;
  let starts = 0;
  recovery.w.CivicationDailyMailBuilder = {
    startToday: () => {
      starts++;
      recovery.w.CivicationMailEngine.sendMail({ id: "recovered", subject: "Hendelsen er tilbake", situation: ["Du kan fortsette dagen."],
        mail_class: "daily_private", choices: [{ id: "continue", label: "Fortsett" }] });
      return { ok: true };
    }
  };
  doc.querySelector("[data-civi-next-action-retry]").click();
  await waitFor(() => doc.querySelector("[data-civi-next-action-answer]"), "retry recovers work event in inbox");
  assert.equal(starts, 1);
  assert.equal(doc.querySelector("[data-civi-next-action-retry]"), null);
  assert.ok(recovery.panel.querySelector("[data-lifestory-personal-only]"),
    "recovered work inbox does not replace personal story");
  recovery.close();
}
main().catch(error => { console.error(error); process.exitCode = 1; });
