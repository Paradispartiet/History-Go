// js/Civication/systems/day/dayCalendarBridge.js
// Dag-fase-bro: utvider CivicationCalendar med dagsfase-modell
// (morning/lunch/afternoon/evening/day_end), faseavansering, daglig oppsummering og flagg.
// Eier ikke kalenderens tid; legger dagsfase-semantikk oppå eksisterende klokke.
(function () {
  function patchCalendar() {
    const cal = window.CivicationCalendar;
    if (!cal || cal.__dayPhasePatched) return;
    cal.__dayPhasePatched = true;

    const DAY_PHASES = ["morning", "forenoon", "workday", "lunch", "afternoon", "dinner", "evening", "day_end"];

    function getSafeClock() {
      const clock = cal.getClock ? cal.getClock() : {};
      return {
        ...(clock || {}),
        phase: String(clock?.phase || "morning"),
        phaseStatus: String(clock?.phaseStatus || "open"),
        dailyFlags:
          clock?.dailyFlags && typeof clock.dailyFlags === "object"
            ? clock.dailyFlags
            : {},
        dailySummary: clock?.dailySummary || null
      };
    }

    function getPhaseMinutes(phase, clock) {
  const shiftStart = Number(clock?.shiftStartMinutes || 8 * 60);

  const anchors = {
    morning: shiftStart - 2 * 60, // 06:00
    forenoon: shiftStart + 60,     // 09:00
    workday: shiftStart + 2 * 60,  // 10:00
    lunch: shiftStart + 4 * 60,    // 12:00
    afternoon: shiftStart + 7 * 60, // 15:00
    dinner: shiftStart + 9 * 60,   // 17:00
    evening: shiftStart + 11 * 60, // 19:00
    day_end: shiftStart + 15 * 60  // 23:00
  };

  return Number(anchors[String(phase)] || shiftStart);
}

function setPhase(phase, options = {}) {
  const current = getSafeClock();
  const next = DAY_PHASES.includes(String(phase))
    ? String(phase)
    : "morning";

  const anchor = getPhaseMinutes(next, current);
  const elapsed = Number(current.currentMinutes);
  // The actual elapsed clock is authoritative on an explicit forward
  // same-day phase transition. If its next nominal anchor is already past,
  // do not rewind; direct legacy setPhase calls and day reset stay unchanged.
  const preserveElapsed = options?.preserveElapsed === true
    && DAY_PHASES.indexOf(current.phase) >= 0
    && DAY_PHASES.indexOf(next) > DAY_PHASES.indexOf(current.phase)
    && Number.isFinite(elapsed) && elapsed >= 0 && elapsed < 24 * 60;

  return cal.setClock({
    phase: next,
    phaseStatus: "open",
    currentMinutes: preserveElapsed ? Math.max(anchor, elapsed) : anchor,
    lastAdvancedAt: Date.now()
  });
}

    function getPhase() {
      return getSafeClock().phase;
    }

    function getPhaseLabel(phase) {
      switch (String(phase || "")) {
        case "morning":
          return "Morgen";
        case "forenoon":
          return "Formiddag";
        case "workday":
          return "Arbeidsdag";
        case "lunch":
          return "Lunsj";
        case "afternoon":
          return "Ettermiddag";
        case "dinner":
          return "Middag";
        case "evening":
          return "Kveld";
        case "day_end":
          return "Dagslutt / Natt";
        default:
          return "Morgen";
      }
    }

function advancePhase(options = {}) {
  const phase = getPhase();
  const idx = DAY_PHASES.indexOf(phase);

  if (idx === -1) return setPhase("morning");
  if (idx >= DAY_PHASES.length - 1) return resetForNewDay();

  return setPhase(DAY_PHASES[idx + 1], options);
}

    function markDailyFlag(key, value = true) {
      const current = getSafeClock();
      const flags = { ...(current.dailyFlags || {}) };
      flags[String(key)] = value;
      return cal.setClock({ dailyFlags: flags });
    }

    function hasDailyFlag(key) {
      const flags = getSafeClock().dailyFlags || {};
      return !!flags[String(key)];
    }

    function setDailySummary(summary) {
      return cal.setClock({ dailySummary: summary || null });
    }

    function getDailySummary() {
      return getSafeClock().dailySummary || null;
    }

    function resetForNewDay() {
  const current = getSafeClock();
  const existingSummary =
    current.dailySummary && typeof current.dailySummary === "object"
      ? current.dailySummary
      : {};

  const carryover =
    existingSummary.nextDayCarryover && typeof existingSummary.nextDayCarryover === "object"
      ? existingSummary.nextDayCarryover
      : {
          visibilityBias: 0,
          processBias: 0,
          fatigue: 0
        };

  return cal.setClock({
    dayIndex: Number(current.dayIndex || 1) + 1,
    currentMinutes: Number(current.shiftStartMinutes || 8 * 60),
    phase: "morning",
    phaseStatus: "open",
    dailyFlags: {},
    dailySummary: {
      choiceLog: [],
      nextDayCarryover: carryover
    },
    lastAdvancedAt: Date.now()
  });
}

    function getPhaseModel() {
      const current = getSafeClock();

      return {
        dayIndex: Number(current.dayIndex || 1),
        phase: current.phase,
        phaseLabel: getPhaseLabel(current.phase),
        phaseStatus: current.phaseStatus,
        dailyFlags: current.dailyFlags || {},
        dailySummary: current.dailySummary || null,
        phases: DAY_PHASES.slice()
      };
    }

    const originalStartShiftForJob =
      typeof cal.startShiftForJob === "function"
        ? cal.startShiftForJob.bind(cal)
        : null;

    cal.DAY_PHASES = DAY_PHASES;
    cal.getPhase = getPhase;
    cal.getPhaseLabel = getPhaseLabel;
    // Read the existing phase anchors without changing the phase owner.
    // Dagslutt is not an ordinary travel window.
    cal.getCurrentPhaseEndMinute = function () {
      const current = getSafeClock();
      const index = DAY_PHASES.indexOf(current.phase);
      return index >= 0 && index < DAY_PHASES.length - 1
        ? getPhaseMinutes(DAY_PHASES[index + 1], current) : null;
    };
    cal.setPhase = setPhase;
    cal.advancePhase = advancePhase;
    cal.markDailyFlag = markDailyFlag;
    cal.hasDailyFlag = hasDailyFlag;
    cal.setDailySummary = setDailySummary;
    cal.getDailySummary = getDailySummary;
    cal.resetForNewDay = resetForNewDay;
    cal.getPhaseModel = getPhaseModel;

    cal.startShiftForJob = function (active) {
      const res = originalStartShiftForJob
        ? originalStartShiftForJob(active)
        : getSafeClock();

      cal.setClock({
        phase: "morning",
        phaseStatus: "open",
        dailyFlags: {},
        dailySummary: null
      });

      return res;
    };
  }

  function initDayCalendarBridge() {
    patchCalendar();
    // Min dag may have rendered its label before this day layer was loaded.
    // Notify read-only consumers that the authoritative phase order exists;
    // this does not advance, reset, or persist the calendar.
    if (window.CivicationCalendar?.__dayPhasePatched
      && typeof window.dispatchEvent === "function" && typeof window.Event === "function") {
      window.dispatchEvent(new window.Event("civi:dayCalendarReady"));
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initDayCalendarBridge);
  } else {
    initDayCalendarBridge();
  }
})();
