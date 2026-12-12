// Guard that "Start neste dag" preserves the player's reading/focus position
// without jumping when the actual shell calendar refuses to advance.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/Civication/ui/CivicationLifestoryUI.js"), "utf8");
const beginNext = source.indexOf("  async function onNextDay(keyboardActivated = false) {");
const endNext = source.indexOf("  function onRestart() {", beginNext);
const beginFocus = source.indexOf("  function revealNextDay(panel, keyboardActivated) {");
const endFocus = source.indexOf("  function bindDelegation(panel) {", beginFocus);
assert.ok(beginNext > 0 && endNext > beginNext && beginFocus > 0 && endFocus > beginFocus,
  "actual next-day transition and focus helper must remain testable");
const realFunctions = source.slice(beginNext, endNext) + "\n" + source.slice(beginFocus, endFocus);
assert.match(source, /onNextDay\(event\.detail === 0\)/, "keyboard origin is passed from the next-day control");

function setup({ shell = false, blocked = false, throws = false, alreadyAdvanced = false, mapMode = false,
  hasScene = true } = {}) {
  const actions = { scroll: 0, focus: 0, blockedFocus: 0, renders: 0, saves: 0, dispatches: 0, lastFocusOptions: null, attrs: {} };
  const state = { dag: 3, livsdag: 3, dagFerdig: true };
  let shellDay = alreadyAdvanced ? 4 : 3;
  const heading = {
    setAttribute(name, value) { actions.attrs[name] = value; },
    focus(options) { actions.focus++; actions.lastFocusOptions = options; }
  };
  const destination = {
    querySelector(selector) { return selector === "h3" ? heading : null; },
    scrollIntoView(options) {
      assert.equal(options.block, "start");
      actions.scroll++;
    }
  };
  const warning = {
    focus(options) { actions.blockedFocus++; actions.lastFocusOptions = options; }
  };
  const panel = {
    querySelector(selector) {
      if (selector === ".civi-lifestory-scene") return hasScene ? destination : null;
      if (selector === ".civi-lifestory-summary") return destination;
      if (selector === "[data-lifestory-day-blocker]") return scope.continuationError ? warning : null;
      return null;
    }
  };
  const window = {
    CivicationLifestoryRunner: {
      startNextDay(nextState) { nextState.livsdag++; nextState.dag++; nextState.dagFerdig = false; }
    },
    CivicationLifestoryState: { load: () => null, save: () => { actions.saves++; } },
    dispatchEvent: () => { actions.dispatches++; }
  };
  const scope = {
    state, content: {}, window, document: {
      body: { classList: { contains: cls => cls === "civi-mapmode" && mapMode } }
    },
    Event: class { constructor(type) { this.type = type; } },
    dayAdvancePending: false,
    continuationError: "",
    shellStoryUnavailable: () => false,
    getShellDay: () => shell ? shellDay : null,
    syncSharedPrivateState() {},
    ensureShellDayAdvanced: async () => {
      if (throws) throw Error("simulated transient failure");
      if (blocked) {
        scope.continuationError = "Dagslutt har utestående handlinger i Civication.";
        return false;
      }
      if (!alreadyAdvanced) shellDay++;
      return true;
    },
    syncToShellCalendar: () => {
      state.livsdag++; state.dag++; state.dagFerdig = false;
    },
    render: () => { actions.renders++; },
    getPanel: () => panel
  };
  const api = vm.runInNewContext(`(function() {
    ${realFunctions}
    return { runNextDay: onNextDay, revealNextDay };
  })()`, scope);
  return { api, state, actions, scope };
}

test("local Min dag advances, saves and scrolls to the new scene on touch", async () => {
  const { api, state, actions } = setup();
  await api.runNextDay(false);
  assert.equal(state.livsdag, 4);
  assert.equal(state.dagFerdig, false);
  assert.equal(actions.saves, 1);
  assert.equal(actions.renders, 1);
  assert.equal(actions.scroll, 1);
  assert.equal(actions.focus, 0);
});

test("keyboard next-day focus moves from replaced button to new heading", async () => {
  const { api, actions } = setup();
  await api.runNextDay(true);
  assert.equal(actions.scroll, 1);
  assert.equal(actions.focus, 1);
  assert.equal(actions.attrs.tabindex, "-1");
  assert.equal(actions.lastFocusOptions.preventScroll, true);
});

test("shell day stays put when pending inbox work blocks day transition", async () => {
  const { api, state, actions } = setup({ shell: true, blocked: true });
  await api.runNextDay(true);
  assert.equal(state.livsdag, 3);
  assert.equal(actions.renders, 1);
  assert.equal(actions.scroll, 0);
  assert.equal(actions.focus, 0);
  assert.equal(actions.blockedFocus, 1, "keyboard users are taken to the blocked-day explanation");
  assert.equal(actions.lastFocusOptions.preventScroll, true, "blocked transition must not scroll");
});

test("touch rejection announces the alert without stealing focus or scrolling", async () => {
  const { api, actions } = setup({ shell: true, blocked: true });
  await api.runNextDay(false);
  assert.equal(actions.blockedFocus, 0);
  assert.equal(actions.scroll, 0);
});

test("unexpected day-transition error stays visible with the current day preserved", async () => {
  const { api, state, scope, actions } = setup({ shell: true, throws: true });
  await api.runNextDay(true);
  assert.match(scope.continuationError, /Dagskiftet kunne ikke fullføres/);
  assert.equal(state.dag, 3);
  assert.equal(actions.blockedFocus, 1);
  assert.equal(actions.scroll, 0);
});

test("canonical shell day transition reveals new scene exactly once", async () => {
  const { api, state, actions } = setup({ shell: true });
  await api.runNextDay(true);
  assert.equal(state.livsdag, 4);
  assert.equal(actions.scroll, 1);
  assert.equal(actions.focus, 1);
});


test("already-advanced shell clock still focuses a newly synchronized story day", async () => {
  const { api, state, actions } = setup({ shell: true, alreadyAdvanced: true });
  await api.runNextDay(true);
  assert.equal(state.livsdag, 4);
  assert.equal(actions.focus, 1);
  assert.equal(actions.scroll, 1);
});

test("do not steal focus or scroll when the map takes over", async () => {
  const { api, actions } = setup({ mapMode: true });
  await api.runNextDay(true);
  assert.equal(actions.scroll, 0);
  assert.equal(actions.focus, 0);
});

test("if a chapter still ends in summary, give summary a focus landing point", async () => {
  const { api, actions } = setup({ hasScene: false });
  await api.runNextDay(true);
  assert.equal(actions.focus, 1);
  assert.equal(actions.scroll, 1);
});

function mappedEvening({ restoringPrivate = false, source = "museum_commute_pilot", finished = true, holds = false,
  eveningMail = false, morningMail = false, joblessFallback = false,
  activeCulture = false, calendarDay = 28, startPhase = "dinner", minute = null, lunchAt = null, lunchMail = false,
  storyScene = null, cleaningAction = null, cleaningShiftDay = null, workMail = false, cleaningRow = null } = {}) {
  // Exercise the same phase renderer and click handler used by Min dag.
  const controls = sourceText("  function calendarWaitKind(", "  function isRetailRhythmPilot(");
  const mapped = sourceText("  function mappedStoryRhythmKind(", "  function hasMappedCleaningPosition(");
  const phases = ["morning", "forenoon", "workday", "lunch", "afternoon", "dinner", "evening", "day_end"];
  let phase = startPhase, advances = 0;
  const scope = {
    window: {
      CivicationState: { getActivePosition: () => ({ employer_context: { source, place_id: "lilleborg_fabrikker" } }) },
      CivicationCalendar: { DAY_PHASES: phases, getPhase: () => phase,
        getClock: () => ({ currentMinutes: minute }), getPhaseEndMinute: phase => phase === "workday" ? lunchAt : null },
      CivicationLifestoryRunner: { selectNextScene: () => storyScene, getView: () => ({ dagFerdig: finished }) },
      CivicationSpatialDayBridge: {
        activeCultureWindow: () => activeCulture,
        culturePhaseAdvanceAdvice: () => holds && phase === "dinner"
          ? { warning: true, phase: "day_end", title: "Kampen på Jordal" } : null
      },
      CivicationDayProgression: {
        inspect: () => ({ phase, nextQueuedItem: cleaningRow, phaseBundle: { items: cleaningRow ? [cleaningRow] : [] },
          reason: restoringPrivate ? "restoring_private_day" : null,
          canAdvance: !restoringPrivate && !(phase === "evening" && eveningMail) && !(phase === "morning" && morningMail) && !workMail }),
        getOpenItemsForPhase: phase => phase === "lunch" && lunchMail ? [{ id: "lunch" }] : [],
        advancePhaseIfReady: async () => { advances++; phase = phases[phases.indexOf(phase) + 1]; return { advanced: true }; }
      },
      CivicationNextActionUI: { open() {} },
      CivicationNextActionSelector: { getCurrent: () => cleaningAction },
      CivicationWorkdayRuntime: { getRuntime: () => ({
        active: cleaningShiftDay !== null, started_date: "calendar-day:" + cleaningShiftDay
      }) }
    },
    state: { kalenderDag: 28, dagFerdig: finished, rolle: source === "museum_commute_pilot" ? "privatliv" : "renholder" },
    content: { personalOnly: true, threads: [{ id: "test-private", type: "privatliv" }] },
    isJoblessRhythmPilot: () => false, usesJoblessPrivateFallback: () => joblessFallback, hasRetailCalendarRhythm: () => false, isJoblessStoryDay: () => false,
    shellStoryUnavailable: () => false, getShellDay: () => calendarDay,
    EXPLICIT_ROLE_ID: null, LILLEBORG_SCHEDULED_STORY_PHASES: new Set(),
    escapeHtml: x => x, render() {}, revealNextDay() {},
    document: { body: { classList: { contains: () => false } }, querySelector: () => null }
  };
  const api = vm.runInNewContext(`(function() { ${mapped}\n${controls}
    return { ownsCalendarWait, renderCalendarWait, advanceCalendarTo };
  })()`, scope);
  return { ...api, advances: () => advances, phase: () => phase };
}

function sourceText(startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.ok(start >= 0 && end > start);
  return source.slice(start, end);
}

test("a finished mapped museum story warns before skipping an event that requires a ticket, then reaches only day end", async () => {
  const day = mappedEvening({ holds: true });
  assert.match(day.renderCalendarWait("day_end"), /du ikke Kampen på Jordal/);
  assert.match(day.renderCalendarWait("day_end"), /data-calendar-skip="true"/);
  await day.advanceCalendarTo("day_end", null, false, null, null);
  assert.equal(day.advances(), 0, "without the warning the calendar may not advance");
  await day.advanceCalendarTo("day_end", null, false, "day_end", "true");
  assert.equal(day.phase(), "day_end");
  assert.equal(day.advances(), 2);
});

test("a finished Lilleborg story can close an open evening but still cannot skip new mail", async () => {
  const day = mappedEvening({ source: "renholder_commute_pilot", eveningMail: true });
  assert.match(day.renderCalendarWait("day_end"), /data-cleaning-calendar-advance/);
  await day.advanceCalendarTo("day_end", null, false, null, null);
  assert.equal(day.phase(), "evening");
  assert.equal(day.advances(), 1);
  assert.match(day.renderCalendarWait("day_end"), /Se hva som gjenstår/);
});

test("an unfinished or unsynced story and ongoing culture activity cannot use mapped day close", async () => {
  for (const options of [{ finished: false }, { calendarDay: 29 }, { source: "generic" }, { startPhase: "morning" }, { activeCulture: true }]) {
    const day = mappedEvening(options);
    await day.advanceCalendarTo("day_end", null, false, null, null);
    assert.equal(day.advances(), 0);
  }
});


test("a private jobless morning is shown as morning, without skipping its mail", async () => {
  const day = mappedEvening({ startPhase: "morning", morningMail: true, joblessFallback: true });
  const menu = day.renderCalendarWait("day_end");
  assert.match(menu, /<h3>Morgen<\/h3>/);
  assert.match(menu, /data-lifestory-next-action/);
  assert.doesNotMatch(menu, /Avslutt dagen|Kvelden er ferdig/);
  await day.advanceCalendarTo("day_end", null, false, null, null);
  assert.equal(day.advances(), 0);
});

test("a free morning shows the live clock and the next stop without advancing", () => {
  for (const minute of [490, 510]) {
    const day = mappedEvening({ startPhase: "morning", joblessFallback: true, lunchMail: true, minute, lunchAt: 720 });
    const menu = day.renderCalendarWait("day_end");
    assert.match(menu, /Du har morgenen fri/);
    assert.ok(menu.includes(`Kl. 08.${minute - 480}. Lunsjen begynner kl. 12.00.`));
    assert.match(menu, /Fortsett til lunsjen/);
    assert.equal(day.advances(), 0);
  }
});

test("a private morning with yesterday's queue loading shows no premature advance", async () => {
  const day = mappedEvening({ startPhase: "morning", joblessFallback: true, restoringPrivate: true });
  const menu = day.renderCalendarWait("day_end");
  assert.match(menu, /<h3>Morgen<\/h3>/);
  assert.match(menu, /role="status">Henter dagens hendelser/);
  assert.doesNotMatch(menu, /data-jobless-advance|data-lifestory-next-action|Kvelden er ferdig/);
  await day.advanceCalendarTo("day_end", null, false, null, null);
  assert.equal(day.advances(), 0);
});

test("Min dag names the present Lilleborg assignment instead of suggesting it is already afternoon", () => {
  const action = { id: "week-two-case", source: "day_phase", phase: "forenoon", isQueued: true,
    slot: "primary_work_mail", subject: "Den usynlige renholderen" };
  const storyScene = { id: "private-afternoon", threadId: "test-private" };
  const base = { storyScene, source: "renholder_commute_pilot", startPhase: "forenoon", workMail: true,
    cleaningShiftDay: 28, cleaningAction: action };
  const menu = mappedEvening(base).renderCalendarWait("afternoon", storyScene);
  assert.match(menu, /På jobb på Lilleborg/);
  assert.match(menu, /Den usynlige renholderen/);
  assert.match(menu, /data-cleaning-current-action="week-two-case">Åpne arbeidsoppgaven/);
  assert.doesNotMatch(menu, /Neste: ettermiddagen|data-cleaning-calendar-advance/);

  const alreadyOpen = mappedEvening({ ...base, cleaningRow: action, cleaningAction: {
    ...action, source: "inbox", phase: "reflection", slot: "", isAnswerable: true
  } }).renderCalendarWait("afternoon", storyScene);
  assert.match(alreadyOpen, /data-cleaning-current-action="week-two-case">Åpne arbeidsoppgaven/);

  const next = mappedEvening({ ...base, cleaningAction: { ...action, id: "hms", slot: "task_gate",
    isQueued: false, isAnswerable: true, subject: "Avklar toalettsonen" } }).renderCalendarWait("afternoon", storyScene);
  assert.match(next, /data-cleaning-current-action="hms">Åpne neste gjøremål/);
  for (const variant of [
    { cleaningShiftDay: 27 }, { startPhase: "lunch" }, { restoringPrivate: true },
    { cleaningAction: { ...action, phase: "workday" } },
    { cleaningAction: { ...action, source: "inbox", slot: "private_message" } },
    { cleaningAction: { ...action, isStoryCheckpoint: true } }
  ]) {
    const ignored = mappedEvening({ ...base, ...variant }).renderCalendarWait("afternoon", storyScene);
    assert.doesNotMatch(ignored, /data-cleaning-current-action|Den usynlige renholderen/);
  }
});
