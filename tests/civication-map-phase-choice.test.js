const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

test("a blocked walk gives access to the current choice without answering or moving", () => {
  const dom = new JSDOM(
    '<footer class="civi-footer"><button data-category="minDag">Min dag</button></footer>' +
      '<h2 id="civiDayHeading" tabindex="-1">Min dag</h2><div id="civiLifestoryPanel"><h3>Lunsjpausen</h3></div>',
    { url: "http://localhost/Civication.html", runScripts: "outside-only", pretendToBeVisual: true }
  );
  const w = dom.window, d = w.document;
  const place = { id: "st_hanshaugen_park", name: "St. Hanshaugen park", lat: 59.928, lon: 10.741 };
  let reason = "phase_tasks", current = { phase: "lunch", isAnswerable: true };
  let shownDay = 0, openedInbox = 0, travelled = 0;
  try {
    d.querySelector("footer button").addEventListener("click", () => shownDay++);
    w.CivicationTravelState = {
      previewMapTravel(destination) {
        assert.equal(destination.id, place.id);
        return { ok: !reason, reason, phase: "lunch", durationMinutes: 42,
          departureMinute: 858, arrivalMinute: 900, distanceMeters: 3024 };
      },
      takeMapTravel() { travelled++; }
    };
    w.CivicationNextActionSelector = { getCurrent: () => current };
    w.CivicationNextActionUI = { open() { openedInbox++; } };
    const file = path.join(__dirname, "../js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
    vm.runInContext(fs.readFileSync(file, "utf8"), dom.getInternalVMContext(), { filename: file });

    const show = () => w.CivicationHistoryGoPlaceLayer.openPlaceMenu(place);
    show();
    const gate = d.querySelector('[data-place-action="phase-choice"]');
    const walk = d.querySelector('[data-place-action="travel"]');
    const menu = d.querySelector(".civi-hg-place-menu");
    assert.equal(gate.hidden, false);
    assert.equal(walk.disabled, true);
    gate.click();
    assert.deepEqual([shownDay, openedInbox, travelled, menu.hidden], [1, 1, 0, true]);

    show();
    current = { phase: "lunch", isStoryCheckpoint: true };
    gate.click();
    assert.equal(d.activeElement, d.querySelector("#civiLifestoryPanel h3"));
    assert.deepEqual([shownDay, openedInbox, travelled], [2, 1, 0]);

    current = { phase: "lunch", isQueued: true };
    show();
    gate.focus();
    reason = null;
    gate.click();
    assert.equal(menu.hidden, false, "stale shortcut leaves the map card in place");
    assert.equal(gate.hidden, true);
    assert.equal(walk.disabled, false);
    assert.equal(d.activeElement, walk);

    reason = "phase_tasks";
    current = { phase: "dinner", isAnswerable: true };
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.equal(gate.hidden, true, "never links to a different phase's choice");
    assert.deepEqual([shownDay, openedInbox, travelled], [2, 1, 0]);
  } finally { dom.window.close(); }
});
