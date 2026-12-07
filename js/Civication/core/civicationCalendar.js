(function () {
  const LS_CLOCK = "hg_civi_calendar_v1";

  const DEFAULT_CLOCK = {
    dayIndex: 1,
    startDateISO: "2026-01-01",
    currentMinutes: 8 * 60,
    shiftStartMinutes: 8 * 60,
    shiftEndMinutes: 16 * 60,
    isLoggedIn: false,
    activeJobKey: null,
    lastAdvancedAt: null
  };

  function safeParse(raw, fallback) {
    try {
      const v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch {
      return fallback;
    }
  }

  function getClock() {
    const raw = safeParse(localStorage.getItem(LS_CLOCK), {});
    return {
      ...DEFAULT_CLOCK,
      ...(raw || {})
    };
  }

  function setClock(patch) {
    const next = {
      ...getClock(),
      ...(patch || {})
    };
    localStorage.setItem(LS_CLOCK, JSON.stringify(next));
    return next;
  }

  function pad2(n) {
    return String(Math.max(0, Number(n || 0))).padStart(2, "0");
  }

  function minutesToLabel(totalMinutes) {
    const mins = Math.max(0, Number(totalMinutes || 0));
    const h = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    return `${pad2(h)}:${pad2(m)}`;
  }

  function normalizeDayAndMinutes(dayIndex, minutes) {
    let d = Number(dayIndex || 1);
    let m = Number(minutes || 0);

    while (m >= 24 * 60) {
      m -= 24 * 60;
      d += 1;
    }

    while (m < 0) {
      m += 24 * 60;
      d = Math.max(1, d - 1);
    }

    return {
      dayIndex: d,
      minutes: m
    };
  }

  function getJobKey(active) {
    if (!active) return null;

    const career = String(active.career_id || "").trim();
    const brand = String(active.brand_id || "").trim();

    return `${career}::${brand}`;
  }

  function startShiftForJob(active) {
    const current = getClock();
    const jobKey = getJobKey(active);

    const next = {
      ...current,
      dayIndex: current.dayIndex || 1,
      currentMinutes: current.shiftStartMinutes || 8 * 60,
      isLoggedIn: true,
      activeJobKey: jobKey,
      lastAdvancedAt: Date.now()
    };

    localStorage.setItem(LS_CLOCK, JSON.stringify(next));
    return next;
  }

  function ensureShiftForActiveJob(active) {
    const current = getClock();
    const jobKey = getJobKey(active);

    if (!jobKey) return current;

    if (current.activeJobKey !== jobKey || current.isLoggedIn !== true) {
      return startShiftForJob(active);
    }

    return current;
  }

  function logoutShift() {
    return setClock({
      isLoggedIn: false,
      lastAdvancedAt: Date.now()
    });
  }

  function advanceByMinutes(minutes) {
    const current = getClock();
    const add = Math.max(0, Number(minutes || 0));

    const normalized = normalizeDayAndMinutes(
      current.dayIndex,
      Number(current.currentMinutes || 0) + add
    );

    return setClock({
      dayIndex: normalized.dayIndex,
      currentMinutes: normalized.minutes,
      lastAdvancedAt: Date.now()
    });
  }

  function getWindow(durationMinutes) {
    const c = getClock();
    const dur = Math.max(5, Number(durationMinutes || 60));

    const start = normalizeDayAndMinutes(
      c.dayIndex,
      c.currentMinutes
    );

    const end = normalizeDayAndMinutes(
      start.dayIndex,
      start.minutes + dur
    );

    return {
      dayIndex: start.dayIndex,
      startsAtMinutes: start.minutes,
      startsAtLabel: minutesToLabel(start.minutes),
      deadlineDayIndex: end.dayIndex,
      deadlineAtMinutes: end.minutes,
      deadlineAtLabel: minutesToLabel(end.minutes),
      durationMinutes: dur
    };
  }

  // Upcoming bookings use game dates, never the device's current date.
  // Strictly after the booking day so an evening choice cannot schedule
  // a meeting retroactively for the same evening.
  function nextWeekdayAfter(dayIndex, weekday) {
    const iso = getGameDate(dayIndex);
    if (!iso || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) return null;
    const actual = new Date(iso + "T00:00:00.000Z").getUTCDay();
    const next = dayIndex + ((weekday - actual + 7) % 7 || 7);
    return getGameDate(next) ? next : null;
  }

  // Only an actual, resolved Ekspeditør position can generate work evidence.
  function snapshotThursdayEmployment() {
    const app = /** @type {any} */ (window);
    if (app.CIVICATION_TEST_MODE || app.OPEN_MODE || app.CivicationState?.isTestMode?.()) return null;
    const active = app.CivicationState?.getActivePosition?.();
    if (!active?.career_id || app.CivicationCareerRoleResolver?.resolveCareerRoleScope?.(active) !== "ekspeditor") return null;
    const key = JSON.stringify([active.career_id, active.brand_id ?? null, active.role_id ?? null,
      active.role_key ?? null, active.hired_at ?? active.accepted_at ?? active.started_at ?? null]);
    const contract = active.nok_salary_contract;
    return { key, careerId: String(active.career_id),
      contract: contract ? { jobId: contract.jobId, sourceId: contract.sourceId,
        employmentPercent: contract.employmentPercent } : null };
  }

  /** @param {any} [story] */
  function getThursdayWorkProof(story = /** @type {any} */ (window).CivicationLifestoryState?.load?.()) {
    const rows = Array.isArray(story?.arkiv) ? story.arkiv : [];
    const booking = rows.find(row => row.sceneId === "d3_kveld_jonas_fast_greie" && row.valgId === "avtal_torsdag_seks");
    const offer = rows.find(row => row.sceneId === "wave_e_c01_torsdag_butikk");
    const played = rows.find(row => row.sceneId === "wave_e_c01_torsdag_vakt");
    const dayIndex = booking?.torsdagKalenderDag;
    if (!Number.isSafeInteger(dayIndex) || !offer || !played || !(rows.indexOf(booking) < rows.indexOf(offer)
        && rows.indexOf(offer) < rows.indexOf(played)) || !["varsle", "ikke_varsle"].includes(offer.valgId)
        || played.valgId !== "jobb_og_overlever" || offer.rolle !== "ekspeditor" || played.rolle !== "ekspeditor"
        || offer.torsdagArbeidsdag !== dayIndex || played.torsdagArbeidsdag !== dayIndex
        || !offer.torsdagArbeidsforhold?.key || offer.torsdagArbeidsforhold.key !== played.torsdagArbeidsforhold?.key
        || offer.torsdagArbeidsforhold.careerId !== played.torsdagArbeidsforhold.careerId
        || !getGameDate(dayIndex)) return null;
    return { id: "torsdag_ekstravakt:" + dayIndex, dayIndex, minutes: 120,
      employment: played.torsdagArbeidsforhold };
  }

  // The signed-in Life Story archive is the source of this calendar
  // projection. Do not duplicate the booking into another local save.
  function getThursdayAgenda(story = /** @type {any} */ (window).CivicationLifestoryState?.load?.()) {
    const items = story?.arkiv || [];
    const booking = items.find((/** @type {any} */ e) => e.sceneId === "d3_kveld_jonas_fast_greie"
      && e.valgId === "avtal_torsdag_seks");
    const dayIndex = booking?.torsdagKalenderDag;
    if (!Number.isSafeInteger(dayIndex) || !getGameDate(dayIndex)) return [];
    const choice = items.find((/** @type {any} */ e) => e.sceneId === "wave_e_c01_torsdag_butikk")?.valgId;
    const outcome = items.find((/** @type {any} */ e) => /^wave_e_c01_torsdag_(motes|forsinket|varslet|ikke_varslet)$/.test(e.sceneId))?.sceneId;
    const acceptedShift = choice === "varsle" || choice === "ikke_varsle";
    const late = getClock().dayIndex > dayIndex;
    const dateISO = getGameDate(dayIndex);
    const meetStatus = outcome?.endsWith("_motes") || outcome?.endsWith("_forsinket") ? "gjennomfort"
      : choice === "varsle" ? "avlyst"
      : outcome?.endsWith("_ikke_varslet") || late ? "ikke_gjennomfort" : "avtalt";
    const entries = [{ id: "torsdag_jonas", dayIndex, dateISO, startMinutes: 18 * 60,
      endMinutes: null, status: meetStatus }];
    if (acceptedShift) {
      const worked = getThursdayWorkProof(story);
      const check = /** @type {any} */ (window).CivicationState?.getWallet?.()?.thursday_shift_v1;
      const cancelled = items.some((/** @type {any} */ row) => row.sceneId === "wave_e_c01_torsdag_vakt" && row.valgId === "meld_forfall");
      const shiftStatus = cancelled ? "avlyst"
        : worked ? (check?.id === worked.id
          ? (check.paidDayIndex ? "utbetalt" : "opptjent") : "gjennomfort")
        : late ? "ikke_bekreftet_utfort" : "avtalt";
      entries.push({ id: "torsdag_ekstravakt", dayIndex, dateISO,
        startMinutes: 18 * 60, endMinutes: 20 * 60, status: shiftStatus });
    }
    const agreedSunday = items.some((/** @type {any} */ row) =>
      (row.sceneId === "wave_e_c01_torsdag_varslet" && row.valgId === "svar")
      || (row.sceneId === "wave_e_c01_torsdag_fredag" && row.valgId === "foresla_sondag"));
    const sunday = dayIndex + 3;
    const sundayISO = getGameDate(sunday);
    if (agreedSunday && story?.tidligereValg?.wa_e_c01_torsdag_sondag_avtalt === true && sundayISO) {
      const result = items.find((/** @type {any} */ row) => row.sceneId === "wave_e_c01_torsdag_sondag");
      entries.push({ id: "sondag_jonas", dayIndex: sunday, dateISO: sundayISO, startMinutes: 16 * 60,
        endMinutes: null, status: result?.valgId === "mot" ? "gjennomfort"
          : result?.valgId === "avlys" ? "avlyst"
          : getClock().dayIndex > sunday ? "ikke_gjennomfort" : "avtalt" });
    }
    return entries;
  }

  function getDisplayModel() {
    const c = getClock();

    return {
      ...c,
      thursdayAgenda: getThursdayAgenda(),
      currentLabel: minutesToLabel(c.currentMinutes),
      shiftStartLabel: minutesToLabel(c.shiftStartMinutes),
      shiftEndLabel: minutesToLabel(c.shiftEndMinutes)
    };
  }

  // Calendar dates follow played days. Reading a date never advances time,
  // charges rent or uses the computer's current month.
  function getGameDate(dayIndex = getClock().dayIndex) {
    const clock = getClock();
    const anchor = String(clock.startDateISO || "");
    const day = Number(dayIndex);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || !Number.isSafeInteger(day) || day < 1) return null;
    const start = new Date(anchor + "T00:00:00.000Z");
    if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== anchor) return null;
    const date = new Date(start.getTime() + (day - 1) * 86400000);
    if (!Number.isFinite(date.getTime())) return null;
    return date.toISOString().slice(0, 10);
  }

  function getMonthPeriod(dayIndex = getClock().dayIndex) {
    const iso = getGameDate(dayIndex);
    if (!iso) return null;
    const date = new Date(iso + "T00:00:00.000Z");
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth();
    return { id: iso.slice(0, 7), dateISO: iso, dayOfMonth: date.getUTCDate(),
      daysInMonth: new Date(Date.UTC(year, month + 1, 0)).getUTCDate() };
  }

  window.CivicationCalendar = {
    getClock,
    setClock,
    getDisplayModel,
    getGameDate,
    nextWeekdayAfter,
    getThursdayAgenda,
    getThursdayWorkProof,
    snapshotThursdayEmployment,
    getMonthPeriod,
    minutesToLabel,
    getWindow,
    advanceByMinutes,
    startShiftForJob,
    ensureShiftForActiveJob,
    logoutShift
  };
})();
