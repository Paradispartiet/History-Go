#!/usr/bin/env node
// A2: Life Story and Civication share ONE calendar rollover. The shell owns
// mail/weekly processing, the workday runtime owns completed shifts, and
// the role-local story only advances after the calendar has advanced.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const ROOT = path.join(__dirname, "..");
const LOAD = [
  "js/Civication/civicationV2Config.js",
  "js/Civication/core/CivicationStorageAdapter.js",
  "js/Civication/core/civicationJsonStore.js",
  "js/Civication/core/civicationCalendar.js",
  "js/Civication/systems/day/dayCalendarBridge.js",
  "js/Civication/lifestory/lifestoryContent.js",
  "js/Civication/lifestory/lifestoryState.js",
  "js/Civication/lifestory/lifestoryRunner.js",
  "js/Civication/lifestory/lifestoryEndings.js",
  "js/Civication/lifestory/lifestoryShellBridge.js",
  "js/Civication/ui/CivicationLifestoryActions.js",
  "js/Civication/ui/CivicationLifestoryUI.js",
  "js/Civication/systems/day/dayProgressionController.js",
  "js/Civication/systems/civicationWorkdayRuntime.js",
  "js/Civication/systems/civicationDayFlow.js"
];
const delay = () => new Promise(resolve => setTimeout(resolve, 0));
async function waitFor(fn, label) {
  for (let n = 0; n < 150; n++) {
    if (fn()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error("Timed out: " + label);
}
async function start({ resumedJobless = false, finishedChapterDay = 0 } = {}) {
  const dom = new JSDOM('<!doctype html><body>'
    + '<header id="civiLifestoryHeaderStatus"></header>'
    + '<section id="civiLifestoryPanel"></section></body>', {
    url: "https://example.test/Civication.html",
    runScripts: "outside-only"
  });
  const { window } = dom;
  window.fetch = async resource => {
    const file = path.join(ROOT, String(resource).replace(/^\.?\//, ""));
    if (!fs.existsSync(file)) return { ok: false, status: 404 };
    return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(file, "utf8")) };
  };

  let shellState = {};
  let activePosition = null;
  window.CivicationState = {
    getState: () => shellState,
    setState: patch => (shellState = { ...shellState, ...patch }),
    getActivePosition: () => activePosition,
    getInbox: () => []
  };
  const counters = { weeklySave: 0, weeklyFinalize: 0, enqueue: 0, workdayCompleted: 0 };
  window.saveDailySummaryToWeek = () => { counters.weeklySave++; };
  window.finalizeWeekIfNeeded = () => { counters.weeklyFinalize++; };
  let queueItems = [];
  window.CivicationDailyMailBuilder = {
    inspect: () => ({ runtime: { items: queueItems } }),
    enqueueNext: async () => { counters.enqueue++; }
  };
  window.CivicationMailEngine = { getInbox: () => [] };
  window.addEventListener("civi:workdayCompleted", () => { counters.workdayCompleted++; });
  for (const file of LOAD) {
    if (finishedChapterDay && file.endsWith("/CivicationLifestoryUI.js")) {
      const content = await window.CivicationLifestoryContent.loadContent("arbeidsledig");
      const state = window.CivicationLifestoryState.createInitialState(content);
      Object.assign(state, { dag: finishedChapterDay, livsdag: finishedChapterDay, kalenderDag: finishedChapterDay,
        fase: "kveld", dagFerdig: true, spilteScener: content.scenes.map(scene => scene.id) });
      assert.equal(window.CivicationLifestoryEndings.isFinalDay(state, content), true);
      assert.equal(window.CivicationLifestoryRunner.hasPendingPrivateScenes(state, content), false);
      window.CivicationLifestoryState.save(state);
      window.CivicationCalendar.setClock({ dayIndex: finishedChapterDay, phase: "day_end", currentMinutes: 1380 });
    }
    if (resumedJobless && file.endsWith("/CivicationLifestoryUI.js")) {
      const content = await window.CivicationLifestoryContent.loadContent("arbeidsledig");
      const state = window.CivicationLifestoryState.createInitialState(content);
      Object.assign(state, { dag: 1, livsdag: 22, kalenderDag: 22, fase: "ettermiddag",
        rolleBytter: [{ fra: "renholder", til: "arbeidsledig", livsdag: 22, fraDag: 22, tilDag: 1 }] });
      window.CivicationLifestoryState.save(state);
      window.CivicationCalendar.setClock({ dayIndex: 22, phase: "forenoon", currentMinutes: 540 });
    }
    window.eval(fs.readFileSync(path.join(ROOT, file), "utf8"));
  }
  const panel = window.document.getElementById("civiLifestoryPanel");
  const current = () => JSON.parse(window.localStorage.getItem("civication_lifestory_v1"));
  const calendar = window.CivicationCalendar;
  await waitFor(() => panel.querySelector(finishedChapterDay ? "[data-lifestory-next-day]" : resumedJobless ? "[data-jobless-advance]" : "[data-lifestory-choice]") && current(), "Life Story first scene");
  return {
    window, dom, panel, current, calendar, counters,
    setJob: pos => { activePosition = pos; },
    setQueue: items => { queueItems = items; }
  };
}
const phaseButton = "[data-jobless-advance], [data-retail-advance]";
async function followPhaseButton(app, button) {
  const before = app.calendar.getClock();
  const target = button.dataset.joblessAdvance || button.dataset.retailAdvance;
  assert.ok(target && !button.disabled, "Min dag offers a usable next phase");
  button.click();
  await waitFor(() => app.calendar.getPhase() === target &&
    !app.window.CivicationDayProgression.isAdvanceInFlight(), "visible phase action " + target);
  await delay(); // let the button handler finish its final render
  assert.equal(app.calendar.getClock().dayIndex, before.dayIndex, "a phase action cannot roll the day");
  assert.ok(app.calendar.getClock().currentMinutes >= before.currentMinutes, "the phase action cannot rewind time");
}
async function playDay(app, onFirstTransition) {
  let actions = 0, phases = 0;
  while (!app.current().dagFerdig) {
    assert.ok(++actions < 50, "one story day terminates");
    const buttons = Array.from(app.panel.querySelectorAll("[data-lifestory-choice]"));
    const choice = buttons.find(button => !button.textContent.includes("→")) || buttons[0];
    if (choice) {
      choice.click();
    } else {
      await waitFor(() => !app.panel.querySelector('[data-jobless-advance][disabled], [data-retail-advance][disabled]'), "phase button enabled");
      const advance = app.panel.querySelector(phaseButton);
      assert.ok(advance, "after the last choice in a phase, Min dag must show how to continue");
      if (!phases && onFirstTransition) await onFirstTransition(advance);
      await followPhaseButton(app, app.panel.querySelector(phaseButton));
      phases++;
    }
  }
  return phases;
}
async function main() {
  const app = await start();
  const { calendar, counters, window, panel } = app;
  assert.equal(calendar.getClock().dayIndex, 1);
  assert.equal(app.current().kalenderDag, 1, "checkpoint initializes against shell calendar");

  // Button labels and their tone/skill/action hints need an actual text
  // separator. Otherwise textContent (and copied/accessibility text in some
  // environments) fuses the words, e.g. "dagenomsorg".
  const firstDayChoices = Array.from(panel.querySelectorAll(".civi-lifestory-choice"));
  assert.ok(firstDayChoices.some(button => button.querySelector(":scope > small")),
    "the first scene contains a choice with a secondary label");
  for (const button of firstDayChoices) {
    const label = button.querySelector(":scope > span")?.textContent;
    const hint = button.querySelector(":scope > small")?.textContent;
    if (label && hint) assert.ok(button.textContent.includes(label + " " + hint),
      "the secondary label is separated from the choice text");
  }

  // A profile update redraws Min dag while the player is still reading a
  // choice. Keep its keyboard position without selecting it or moving time.
  const originalChoice = panel.querySelector("[data-lifestory-choice]:not(:disabled)");
  const choiceId = originalChoice.getAttribute("data-lifestory-choice");
  const sceneId = originalChoice.getAttribute("data-lifestory-scene");
  const choicesBeforeRefresh = JSON.stringify(app.current().tidligereValg);
  originalChoice.focus();
  window.dispatchEvent(new window.Event("updateProfile"));
  const refreshedChoice = Array.from(panel.querySelectorAll("[data-lifestory-choice]")).find(button =>
    button.getAttribute("data-lifestory-choice") === choiceId && button.getAttribute("data-lifestory-scene") === sceneId);
  assert.notEqual(refreshedChoice, originalChoice, "profile refresh really replaces the choice DOM");
  assert.equal(window.document.activeElement, refreshedChoice, "the unchanged choice keeps keyboard focus");
  window.CivicationLifestoryUI.refresh();
  assert.notEqual(window.document.activeElement, refreshedChoice, "a subsequent background render also replaces the DOM");
  assert.equal(window.document.activeElement.getAttribute("data-lifestory-choice"), choiceId,
    "the subsequent render preserves the same active choice");
  assert.equal(window.document.activeElement.getAttribute("data-lifestory-scene"), sceneId);
  const outsideChoiceControl = window.document.createElement("button");
  window.document.body.append(outsideChoiceControl);
  outsideChoiceControl.focus();
  window.dispatchEvent(new window.Event("updateProfile"));
  assert.equal(window.document.activeElement, outsideChoiceControl, "profile refresh does not steal external focus");
  const previousInboxBridge = window.CivicationWaveAInboxBridge;
  window.CivicationWaveAInboxBridge = { sync: () => outsideChoiceControl.focus() };
  panel.querySelector("[data-lifestory-choice]:not(:disabled)").focus();
  window.dispatchEvent(new window.Event("updateProfile"));
  assert.equal(window.document.activeElement, outsideChoiceControl,
    "a surface that takes focus during rendering retains it");
  window.CivicationWaveAInboxBridge = previousInboxBridge;
  window.document.body.classList.add("civi-mapmode");
  panel.querySelector("[data-lifestory-choice]:not(:disabled)").focus();
  window.dispatchEvent(new window.Event("updateProfile"));
  assert.equal(window.document.activeElement.closest?.("[data-lifestory-choice]"), null,
    "map mode never restores focus into the hidden story");
  window.document.body.classList.remove("civi-mapmode");
  outsideChoiceControl.remove();
  assert.equal(calendar.getClock().dayIndex, 1, "choice focus recovery cannot advance the calendar");
  assert.equal(app.current().dag, 1, "choice focus recovery cannot advance the story");
  assert.equal(JSON.stringify(app.current().tidligereValg), choicesBeforeRefresh, "focus recovery cannot choose a story action");

  // The mail day cannot roll over while a Life Story choice is incomplete.
  calendar.setPhase("day_end");
  const blocked = await window.CivicationDayProgression.advancePhaseIfReady();
  assert.equal(blocked.advanced, false);
  assert.equal(blocked.reason, "lifestory_day_incomplete");
  assert.equal(calendar.getClock().dayIndex, 1);
  assert.equal(counters.weeklySave, 0);
  assert.equal(counters.enqueue, 0);

  // This restores the isolated pre-rollover fixture. setPhase intentionally
  // does not rewind an actual player's clock from the day-end probe.
  calendar.setClock({ phase: "morning", currentMinutes: 480 });
  window.dispatchEvent(new window.Event("civi:dayPhaseChanged"));
  const observedPhases = [];
  const capturePhase = () => observedPhases.push(calendar.getPhase());
  window.addEventListener("civi:dayPhaseChanged", capturePhase);
  const phases = await playDay(app, async first => {
    assert.match(first.textContent, /Fortsett til formiddagen/);
    const morning = calendar.getClock().currentMinutes;
    let opened = 0;
    window.CivicationNextActionUI = { open: () => { opened++; } };
    app.setQueue([{ id: "required-morning", phase: "morning", status: "queued", required: true }]);
    window.dispatchEvent(new window.Event("civi:inboxChanged"));
    assert.equal(panel.querySelector(phaseButton), null, "no bypass while a morning task is open");
    const inbox = panel.querySelector("[data-lifestory-next-action]");
    assert.match(inbox?.textContent || "", /Se hva som gjenstår/);
    inbox.click();
    assert.equal(opened, 1, "player can reach the real answering surface");
    assert.equal(calendar.getClock().currentMinutes, morning, "opening inbox spends no time");
    app.setQueue([]);
    delete window.CivicationNextActionUI;
    window.dispatchEvent(new window.Event("civi:inboxChanged"));
    assert.ok(panel.querySelector(phaseButton), "the transition returns when the queue is clear");
  });
  assert.ok(phases > 0, "the jobless day test traversed actual phase buttons");
  assert.equal(calendar.getPhase(), "evening", "finishing the story does not roll the day");
  const endDay = panel.querySelector("[data-jobless-advance='day_end']");
  assert.match(endDay?.textContent || "", /Avslutt dagen/);
  await followPhaseButton(app, endDay);
  assert.equal(calendar.getPhase(), "day_end");
  window.removeEventListener("civi:dayPhaseChanged", capturePhase);
  assert.deepEqual(observedPhases, Array.from(calendar.DAY_PHASES).slice(1),
    "every phase (including empty phases) is processed exactly once before the day summary");
  const beforeRolloverEnqueues = counters.enqueue;
  const archived = app.current().arkiv.length;
  assert.ok(archived > 0, "day one choices are stored");

  // A transient read failure in the optional action selector must not
  // replace the playable summary with a UI error or move the calendar.
  window.CivicationNextActionSelector = {
    getCurrent: () => { throw Error("selector is temporarily unavailable"); }
  };
  window.CivicationLifestoryUI.render();
  assert.ok(panel.querySelector(".civi-lifestory-summary"),
    "Min dag summary remains visible when the optional selector throws");
  assert.ok(panel.querySelector("[data-lifestory-next-day]"),
    "the existing canonical next-day action remains available to try");
  assert.equal(calendar.getClock().dayIndex, 1,
    "read-only selector failure cannot move the game day");
  delete window.CivicationNextActionSelector;

  // The blocked-player answer link is a real UI action, not an engine
  // bypass: opening the modal must not move the shared calendar.
  let openedAnswerSurface = 0;
  window.CivicationNextActionSelector = {
    getCurrent: () => ({ id: "required-morning", canStartNewDay: false })
  };
  window.CivicationNextActionUI = {
    open: () => { openedAnswerSurface++; return true; }
  };
  // A live inbox update may replace the summary while keyboard focus is on
  // Start neste dag. Restore focus to the real alternative, without moving
  // the calendar, and restore the original action when it returns.
  panel.querySelector("[data-lifestory-next-day]").focus();
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(window.document.activeElement, panel.querySelector("[data-lifestory-next-action]"),
    "newly required inbox action receives focus when the old day button becomes disabled");
  assert.equal(calendar.getClock().dayIndex, 1, "inbox refresh never rolls the calendar");
  window.CivicationNextActionSelector = { getCurrent: () => null };
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(window.document.activeElement, panel.querySelector("[data-lifestory-next-day]"),
    "focus returns to Start neste dag if the inbox shortcut disappears");
  window.CivicationNextActionSelector = {
    getCurrent: () => ({ id: "required-morning", canStartNewDay: false })
  };
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(window.document.activeElement, panel.querySelector("[data-lifestory-next-action]"),
    "focus follows the restored inbox route, rather than falling to body");
  // A player reading the expanded recap must not lose their keyboard position
  // when the shell refreshes the inbox during the finished-day summary.
  const dayRecap = panel.querySelector('details[data-lifestory-disclosure="day-recap"]');
  dayRecap.open = true;
  dayRecap.querySelector("summary").focus();
  const unchangedSummary = panel.querySelector(".civi-lifestory-summary");
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(panel.querySelector(".civi-lifestory-summary"), unchangedSummary,
    "an unchanged inbox notification preserves the mounted summary despite open/focus attributes");
  assert.equal(window.document.activeElement, dayRecap.querySelector("summary"),
    "unchanged updates preserve the original focused disclosure node");
  // A real inbox change still replaces the summary and restores its reading state.
  window.CivicationNextActionSelector = { getCurrent: () => null };
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  const refreshedRecap = panel.querySelector('details[data-lifestory-disclosure="day-recap"]');
  assert.notEqual(panel.querySelector(".civi-lifestory-summary"), unchangedSummary,
    "changed inbox state still updates the summary");
  assert.equal(refreshedRecap.open, true, "expanded recap survives a live inbox refresh");
  assert.equal(window.document.activeElement, refreshedRecap.querySelector("summary"),
    "keyboard focus remains on the refreshed recap disclosure");
  assert.equal(calendar.getClock().dayIndex, 1, "reading recap does not advance the shell day");
  refreshedRecap.open = false;
  window.CivicationNextActionSelector = {
    getCurrent: () => ({ id: "required-morning", canStartNewDay: false })
  };
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.ok(panel.querySelector("[data-lifestory-next-action]"), "pending mail reachable from Min dag");
  assert.equal(panel.querySelector("[data-lifestory-next-day]")?.disabled, true,
    "Start neste dag is disabled while a current mail needs an answer");
  assert.match(panel.textContent, /Åpne innboksen og fullfør/,
    "the player sees why the next day is blocked");
  // A selector can signal mandatory mail before the inbox UI is loaded.
  // Never offer a dead shortcut or falsely allow the next day.
  const inboxOpener = window.CivicationNextActionUI;
  panel.querySelector("[data-lifestory-next-action]").focus();
  delete window.CivicationNextActionUI;
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(window.document.activeElement, panel.querySelector(".civi-lifestory-summary h3"),
    "when both day and inbox actions are unavailable, focus stays on the summary heading");
  assert.equal(panel.querySelectorAll("[data-lifestory-next-action]").length, 0,
    "no inert inbox button when the inbox UI is unavailable");
  assert.match(panel.textContent, /Fullfør den i Civication før du starter neste dag/,
    "blocked day retains actionable guidance without a broken shortcut");
  assert.equal(panel.querySelector("[data-lifestory-next-day]").disabled, true,
    "missing inbox UI does not bypass canonical pending-work gate");
  assert.equal(calendar.getClock().dayIndex, 1, "rendering without the inbox cannot advance the day");
  window.CivicationNextActionUI = inboxOpener;
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(window.document.activeElement, panel.querySelector(".civi-lifestory-summary h3"),
    "reading focus remains on the summary heading when the inbox becomes available again");
  assert.equal(panel.querySelectorAll("[data-lifestory-next-action]").length, 1,
    "inbox shortcut returns exactly once when the real opener is ready");
  panel.querySelector("[data-lifestory-next-action]").click();
  assert.equal(openedAnswerSurface, 1);
  assert.equal(calendar.getClock().dayIndex, 1);
  delete window.CivicationNextActionSelector;
  delete window.CivicationNextActionUI;
  window.CivicationLifestoryUI.render();

  // Dagslutt has its own gate even after the last story choice.
  app.setQueue([{ id: "required-day-end", phase: "day_end", status: "queued", required: true }]);
  let openedPendingInbox = 0;
  window.CivicationNextActionUI = {
    open: () => { openedPendingInbox++; return true; }
  };
  window.CivicationLifestoryUI.render();
  assert.match(panel.textContent, /Du har noe å følge opp i fasen Dagslutt/,
    "Min dag shows a phase-specific prompt before a rejected day transition");
  const earlyInbox = panel.querySelectorAll("[data-lifestory-next-action]");
  assert.equal(earlyInbox.length, 1, "one inbox shortcut even without a selected mail card");
  assert.equal(panel.querySelector("[data-lifestory-next-day]").disabled, false,
    "read-only inbox hint does not change the canonical day gate");
  earlyInbox[0].click();
  assert.equal(openedPendingInbox, 1, "early shortcut delegates to the real inbox");
  assert.equal(calendar.getClock().dayIndex, 1, "opening pending mail cannot move the day");
  assert.equal(app.current().dag, 1, "opening pending mail cannot advance the story");
  delete window.CivicationNextActionUI;
  panel.querySelector("[data-lifestory-next-day]").click();
  await delay();
  assert.equal(app.current().dag, 1);
  assert.equal(calendar.getClock().dayIndex, 1);
  assert.match(panel.textContent, /Dagslutt har utestående handlinger/);
  const blockedWarning = panel.querySelector("[data-lifestory-day-blocker]");
  assert.ok(blockedWarning, "the refused rollover has an accessible explanation");
  assert.equal(blockedWarning.getAttribute("role"), "alert");
  assert.equal(blockedWarning.getAttribute("tabindex"), "-1");
  assert.equal(window.document.activeElement, blockedWarning,
    "keyboard-activated Start neste dag restores focus to the rendered refusal");

  // Focus outside Min dag must remain untouched when an inbox update refreshes
  // the day summary. A focused blocked-day explanation must, in contrast,
  // keep its reading position if its warning still exists after the refresh.
  const outsideButton = window.document.createElement("button");
  outsideButton.type = "button";
  outsideButton.textContent = "External navigation";
  window.document.body.appendChild(outsideButton);
  outsideButton.focus();
  window.CivicationNextActionUI = { open: () => true };
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(window.document.activeElement, outsideButton,
    "inbox refresh never steals keyboard focus from a control outside Min dag");
  const warningBeforeRefresh = panel.querySelector("[data-lifestory-day-blocker]");
  warningBeforeRefresh.focus();
  delete window.CivicationNextActionUI;
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  const warningAfterRefresh = panel.querySelector("[data-lifestory-day-blocker]");
  assert.notEqual(warningAfterRefresh, warningBeforeRefresh,
    "the inbox refresh really replaced a changed summary");
  assert.equal(window.document.activeElement, warningAfterRefresh,
    "a visible blocked-day explanation keeps keyboard focus after refresh");
  assert.equal(calendar.getClock().dayIndex, 1,
    "focus recovery cannot move the canonical calendar");

  // Queued required mail can block the canonical calendar before the
  // selector offers a current card. A refusal must still offer a route to
  // the real inbox, without fabricating an answer or advancing the day.
  let openedBlockedInbox = 0;
  window.CivicationNextActionUI = {
    open: () => { openedBlockedInbox++; return true; }
  };
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.notEqual(panel.querySelector("[data-lifestory-day-blocker]"), blockedWarning,
    "restored inbox shortcut causes a real summary update");
  assert.equal(window.document.activeElement, panel.querySelector("[data-lifestory-day-blocker]"),
    "a player reading the refusal keeps focus on the replacement explanation");
  const outsideControl = window.document.createElement("button");
  window.document.body.append(outsideControl);
  outsideControl.focus();
  delete window.CivicationNextActionUI;
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.equal(window.document.activeElement, outsideControl,
    "an inbox refresh never steals focus from outside the summary");
  window.CivicationNextActionUI = { open: () => { openedBlockedInbox++; return true; } };
  window.document.body.classList.add("civi-mapmode");
  panel.querySelector("[data-lifestory-day-blocker]").focus();
  window.dispatchEvent(new window.Event("civi:inboxChanged"));
  assert.notEqual(window.document.activeElement, panel.querySelector("[data-lifestory-day-blocker]"),
    "map mode does not restore focus into the hidden Min dag summary");
  window.document.body.classList.remove("civi-mapmode");
  outsideControl.remove();
  const recoverInbox = panel.querySelector("[data-lifestory-next-action]");
  assert.ok(recoverInbox, "blocked day offers inbox recovery even without a selected card");
  recoverInbox.click();
  assert.equal(openedBlockedInbox, 1, "recovery delegates to the actual inbox surface");
  assert.equal(calendar.getClock().dayIndex, 1, "opening inbox must not advance the calendar");
  assert.equal(app.current().dag, 1, "opening inbox must not consume the story day");
  delete window.CivicationNextActionUI;
  app.setQueue([]);

  // Even at day_end the queue must be empty; an undelivered mandatory
  // mail cannot be silently discarded when Min dag asks for tomorrow.
  app.setQueue([{ id: "required-day-end", phase: "day_end", status: "queued", required: true }]);
  calendar.setPhase("day_end");
  panel.querySelector("[data-lifestory-next-day]").click();
  await delay();
  assert.equal(calendar.getClock().dayIndex, 1, "queued day-end mail blocks rollover");
  assert.equal(counters.weeklyFinalize, 0);
  assert.equal(counters.enqueue, beforeRolloverEnqueues);
  app.setQueue([]);

  // Explicitly start the next day from the summary. We do not rewind the clock
  // or manufacture a future phase in a fixture to reach this button.
  calendar.setDailySummary({ choiceLog: [{ id: "daily-choice" }] });
  panel.querySelector("[data-lifestory-next-day]").click();
  await waitFor(() => app.current().dag === 2 &&
    !window.CivicationDayProgression.isAdvanceInFlight(), "single rollover including inbox refresh");
  await delay();
  assert.equal(calendar.getClock().dayIndex, 2);
  assert.equal(app.current().kalenderDag, 2);
  assert.equal(app.current().livsdag, 2);
  assert.equal(app.current().arkiv.length, archived, "archived choices survived");
  assert.deepEqual({ ...counters }, {
    weeklySave: 1, weeklyFinalize: 1, enqueue: beforeRolloverEnqueues + 1, workdayCompleted: 0
  }, "weekly review and inbox queue were emitted once; no fake workday");
  assert.equal(app.current().dagFerdig, false, "next Life Story day is playable");

  // An active employment position must still require a real workday.
  const job = { career_id: "renholder", role_key: "renholder", brand_id: "test_brand" };
  app.setJob(job);
  const workday = window.CivicationWorkdayRuntime;
  const flow = window.CivicationDayFlow;
  assert.equal(workday.getWorkdayDayIndex(), 0);
  assert.equal(flow.getNextAction(flow.getFlowState()), "go_to_work");
  const started = flow.goToWork();
  assert.equal(started.ok, true);
  assert.equal(workday.getWorkdayDayIndex(), 0, "starting job does not award a workday");
  flow.finishWorkday();
  flow.finishWorkday();
  assert.equal(workday.getWorkdayDayIndex(), 1, "double completion is idempotent");
  assert.equal(counters.workdayCompleted, 1);
  assert.equal(calendar.getClock().dayIndex, 2, "finishing a shift is not a day rollover");
  assert.equal(app.current().dag, 2, "job workday does not start the next Life Story chapter");

  // The job above is a workday-runtime fixture, not a role-switch fixture.
  // Restore the jobless player's authored story before playing its day two.
  app.setJob(null);
  window.dispatchEvent(new window.Event("civi:dayPhaseChanged"));
  await playDay(app);
  await followPhaseButton(app, panel.querySelector("[data-jobless-advance='day_end']"));
  const beforeSecondRollover = counters.enqueue;
  // The shell's own rollover and the Min dag button share the same calendar.
  const result = await window.CivicationDayProgression.advancePhaseIfReady();
  assert.equal(result.advanced, true);
  assert.equal(calendar.getClock().dayIndex, 3);
  assert.equal(app.current().dag, 3, "shell-only rollover synchronizes story");
  assert.equal(app.current().livsdag, 3);
  assert.equal(counters.weeklyFinalize, 2);
  assert.equal(counters.enqueue, beforeSecondRollover + 1);
  assert.equal(counters.workdayCompleted, 1);
  assert.equal(app.current().kalenderDag, 3);

  // Day three happens on the SAME wall-clock date as day two. A new in-game
  // workday is available and must count once, without a fictitious clock roll.
  app.setJob(job);
  assert.equal(workday.isWorkdayCompletedToday(), false, "new game day unlocks work");
  assert.equal(flow.getNextAction(flow.getFlowState()), "go_to_work");
  flow.goToWork();
  flow.finishWorkday();
  flow.finishWorkday();
  assert.equal(workday.getWorkdayDayIndex(), 2);
  assert.equal(counters.workdayCompleted, 2);
  assert.equal(calendar.getClock().dayIndex, 3);
  assert.equal(app.current().dag, 3);

  // Older workday saves used YYYY-MM-DD and are mapped to the current
  // simulated day once, not treated as completed on every simulated day.
  const legacyDate = new Date().toISOString().slice(0, 10);
  window.CivicationState.setState({
    [workday.WORKDAY_KEY]: {
      schema: workday.WORKDAY_KEY, workday_day_index: 1,
      completed_dates: { [legacyDate]: true }
    }
  });
  assert.equal(workday.isWorkdayCompletedToday(), true, "legacy completed shift retained");
  assert.equal(workday.getRuntime().completion_basis, "calendar_day_v1");
  assert.equal(workday.getRuntime().completed_dates["calendar-day:3"], true);
  calendar.resetForNewDay();
  assert.equal(workday.isWorkdayCompletedToday(), false, "legacy flag does not block next game day");

  // Switching jobs may change role-local narrative day, never the player's
  // shared Civication calendar checkpoint or already-earned global lifetime.
  const State = require("../js/Civication/lifestory/lifestoryState.js");
  const saved = app.current();
  const otherRole = State.selectRole(saved, {
    role: { id: "renholder", startState: { meters: {}, relasjoner: {} } },
    faser: [{ id: "morgen" }], threads: []
  });
  assert.equal(otherRole.kalenderDag, 3);
  assert.equal(otherRole.livsdag, 3);
  assert.equal(otherRole.dag, 1);
  const restored = State.selectRole(otherRole, {
    role: { id: "arbeidsledig", startState: { meters: {}, relasjoner: {} } },
    faser: [{ id: "morgen" }], threads: []
  });
  assert.equal(restored.kalenderDag, 3);
  assert.equal(restored.dag, 3);
  assert.equal(restored.arkiv.length, app.current().arkiv.length);

  app.dom.window.close();
  const resumed = await start({ resumedJobless: true });
  assert.equal(resumed.current().dag, 1);
  assert.equal(resumed.calendar.getClock().currentMinutes, 540);
  assert.equal(resumed.panel.querySelector("[data-lifestory-choice]"), null, "afternoon choice cannot appear at 09:00 after losing work");
  await followPhaseButton(resumed, resumed.panel.querySelector("[data-jobless-advance='afternoon']"));
  assert.equal(resumed.calendar.getClock().currentMinutes, 900);
  assert.ok(resumed.panel.querySelector("[data-lifestory-choice]"), "the same role-local day is playable in the afternoon");
  assert.equal(resumed.current().livsdag, 22);
  resumed.dom.window.close();
  const end = await start({ finishedChapterDay: 30 });
  const close = end.panel.querySelector("[data-lifestory-next-day]");
  assert.match(close.textContent, /Start neste dag$/, "day 30 must not name day 21 or promise a weekly settlement");
  assert.equal(close.disabled, false);
  close.click();
  await waitFor(() => end.calendar.getClock().dayIndex === 31 && end.current().kalenderDag === 31, "day after completed chapter");
  assert.equal(end.current().livsdag, 30, "the finished story remains at its final authored day");
  assert.equal(end.counters.weeklyFinalize, 1, "same canonical end-of-day accounting runs exactly once");
  await delay(); // let the next-day click finish rendering before closing the DOM
  end.dom.window.close();
  console.log("civication lifestory day sync ok (shell blocks, calendar rolls once, workday idempotent)");
}
main().catch(error => { console.error(error); process.exitCode = 1; });


