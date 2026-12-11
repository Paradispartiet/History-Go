"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const ROOT = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

async function until(predicate, label) {
  for (let n = 0; n < 100; n++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail(label);
}

test("mapped museum private choices wait for the calendar and reject a stale evening button", async () => {
  const dom = new JSDOM('<body><section id="civiLifestoryPanel"></section></body>', {
    url: "https://example.test/Civication.html", runScripts: "outside-only"
  });
  const w = dom.window;
  try {
    const position = { career_id: "kunst", role_scope: "kunst_publikum_og_formidling", title: "Museumsvert",
      employer_context: { place_id: "munch_museet", source: "museum_commute_pilot" } };
    w.CivicationState = { getActivePosition: () => position };
    w.fetch = async resource => {
      const file = String(resource).replace(/^\.?\//, "");
      try { return { ok: true, json: async () => JSON.parse(read(file)) }; }
      catch { return { ok: false, status: 404 }; }
    };
    const load = (...files) => files.forEach(file => w.eval(read("js/Civication/" + file)));
    load("core/CivicationStorageAdapter.js", "core/civicationJsonStore.js", "core/civicationCalendar.js",
      "systems/day/dayCalendarBridge.js", "systems/civicationCareerRoleResolver.js",
      "lifestory/lifestoryContent.js", "lifestory/lifestoryState.js", "lifestory/lifestoryRunner.js",
      "lifestory/lifestoryEndings.js");
    const C = w.CivicationLifestoryContent, S = w.CivicationLifestoryState, cal = w.CivicationCalendar;
    const saved = S.createInitialState(await C.loadContent("arbeidsledig"));
    const sceneId = "wave_g_c05_arkivet_og_middagen";
    Object.assign(saved, { dag: 26, livsdag: 26, kalenderDag: 26, fase: "kveld",
      threadState: { wave_g_c05: { status: "active", step: 0, lastSceneId: null } },
      tidligereValg: { wa_f_c05_status: "skille_dokumentert" },
      privatHistorie: { flagg: { wa_f_c05_status: "skille_dokumentert" }, flaggDager: { wa_f_c05_status: 22 },
        spilteScener: [], arkiv: [], relasjoner: {} }
    });
    S.save(saved);
    cal.setClock({ dayIndex: 26, phase: "lunch", currentMinutes: 720 });
    const trace = [];
    let newAfternoonMail = false;
    w.CivicationDayProgression = {
      inspect: () => ({ canAdvance: !newAfternoonMail, phase: cal.getPhase() }),
      getOpenItemsForPhase: phase => phase === "dinner" ? [{id:"middag"}] : [],
      advancePhaseIfReady: async () => {
        const before = cal.getPhase();
        trace.push(before);
        if (before === "lunch") newAfternoonMail = true;
        cal.setPhase(cal.DAY_PHASES[cal.DAY_PHASES.indexOf(before) + 1]);
        w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
        return { advanced: true };
      }
    };
    w.CivicationSpatialDayBridge = {
      culturePhaseAdvanceAdvice: target => target === "evening" && cal.getPhase() === "lunch"
        ? { phase: "evening", warning: false, title: "besøk hos Sara" } : null
    };
    load("ui/CivicationLifestoryUI.js");
    const panel = w.document.getElementById("civiLifestoryPanel");
    const choice = () => panel.querySelector('[data-lifestory-scene="' + sceneId + '"][data-lifestory-choice]');
    const advance = () => panel.querySelector('[data-museum-private-advance="evening"]');
    await until(advance, "Museum player should see an evening wait, not a dinner choice at lunch");
    const ui = w.CivicationLifestoryUI;
    assert.equal(choice(), null);
    assert.equal(ui.getCurrentSceneInfo().sceneId, null, "no early map marker");
    assert.equal(ui.calendarStoryCheckpoint("lunch"), null, "the future scene does not block lunch");
    assert.equal(cal.getClock().currentMinutes, 720);
    assert.equal(advance().textContent, "Fortsett til middagstid",
      "the label names an intervening phase with open tasks, not the later story");
    advance().click();
    await until(() => cal.getPhase() === "afternoon" && advance() && !advance().disabled,
      "a choice materialized on phase entry must stop the shared advancement loop");
    assert.deepEqual(trace, ["lunch"]);
    newAfternoonMail = false;
    ui.refresh();
    advance().click();
    await until(() => cal.getPhase() === "dinner" && advance() && !advance().disabled,
      "stop at the advertised phase before the evening appointment");
    assert.ok(panel.textContent.includes("Fortsett til kvelden"));
    advance().click();
    await until(choice, "canonical phase advancement should make the waiting choice playable");
    await new Promise(resolve => w.setTimeout(resolve, 0));
    assert.deepEqual(trace, ["lunch", "afternoon", "dinner"]);
    assert.equal(cal.getClock().currentMinutes, 1140);
    assert.equal(ui.calendarStoryCheckpoint("evening").id, "museum-private-story:" + sceneId);
    const oldButton = choice();
    cal.setClock({ phase: "lunch", currentMinutes: 720 });
    oldButton.click();
    assert.ok(!S.load().spilteScener.includes(sceneId), "a stale evening button must not answer at lunch");
    cal.setClock({ phase: "evening", currentMinutes: 1140 });
    ui.refresh();
    choice().click();
    assert.equal(S.load().spilteScener.filter(id => id === sceneId).length, 1);
    assert.equal(cal.getClock().dayIndex, 26);
    assert.equal(cal.getClock().currentMinutes, 1140);
  } finally { dom.window.close(); }
});
