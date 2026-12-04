/**
 * @typedef {Record<string, any>} CiviEconomyRecord
 * @typedef {CiviEconomyRecord & { id?: string, name?: string, tiers?: CiviEconomyRecord[] }} CiviEconomyBadge
 * @typedef {CiviEconomyRecord & { balance?: number, pc?: number, last_tick_iso?: string | null, lastTickIso?: string | null, weekly_income?: number, weeklyIncome?: number, history?: unknown[] }} CiviEconomyWallet
 * @typedef {CiviEconomyRecord & { career_id?: string, id?: string, role_id?: string, badge_id?: string, title?: string, name?: string, tier?: number, salary?: number, base_salary?: number, career_mod?: number, curve?: string, status?: string, economy?: CiviEconomyRecord, world_logic?: CiviEconomyRecord }} CiviEconomyCareer
 * @typedef {CiviEconomyRecord & { points?: number, completed?: any[], tierIndex?: number, badgeId?: string, badge_id?: string, label?: string, progress?: number }} CiviEconomyProgress
 * @typedef {CiviEconomyRecord & { ok?: boolean, balance?: number, delta?: number, weekly?: number, reason?: string, career?: CiviEconomyCareer | null, wallet?: CiviEconomyWallet }} CiviEconomyTickResult
 */
function checkTierUpgrades(onlyCareerId) {
  function dispatchProfileUpdate() {
    try { window.dispatchEvent(new Event("updateProfile")); } catch {}
  }

  function getLastQuizCategoryId() {
    const hist = window.HGLearningLog?.getQuizHistory?.() ?? [];
    if (!hist.length) return null;

    // Finn siste på dato (robust hvis array ikke er append)
    let best = null;
    let bestT = -1;

    for (let i = 0; i < hist.length; i++) {
      const h = hist[i];
      const t = h?.date ? Date.parse(h.date) : NaN;
      if (Number.isFinite(t) && t > bestT) {
        bestT = t;
        best = h;
      }
    }

    // Fallback: siste element
    const last = best || hist[hist.length - 1];

    const cid = String(last?.categoryId || "").trim();
    return cid || null;
  }

  function prunePendingOffersToCareer(careerId) {
    if (!careerId) return;

    const getOffers = window.CivicationJobs?.getOffers;
    const setOffers = window.CivicationJobs?.setOffers;
    if (typeof getOffers !== "function" || typeof setOffers !== "function") return;

    const offers = getOffers();
    if (!Array.isArray(offers) || !offers.length) return;

    const nowIso = new Date().toISOString();
    let changed = false;

    const next = offers.map(o => {
      if (!o || o.status !== "pending") return o;

      const oid = String(o.career_id || "").trim();
      if (oid && oid !== careerId) {
        changed = true;
        return {
          ...o,
          status: "expired",
          expired_at: nowIso,
          expired_reason: "other_category_pruned"
        };
      }
      return o;
    });

    if (changed) setOffers(next);
  }

  // 0) Finn hvilken kategori som faktisk skal trigge tilbud
  const targetCareerId = String(onlyCareerId || "").trim() || getLastQuizCategoryId();
  if (!targetCareerId) return;

  // 1) Prune gamle pending offers i andre kategorier
  prunePendingOffersToCareer(targetCareerId);

  const merits =
    JSON.parse(localStorage.getItem("merits_by_category") || "{}");

  const tierState =
    JSON.parse(localStorage.getItem("hg_badge_tiers_v1") || "{}");

  const newTierState = Object.assign({}, tierState);

  /** @type {CiviEconomyBadge[]} */
  const badges =
    Array.isArray(window.BADGES)
      ? /** @type {CiviEconomyBadge[]} */ (window.BADGES)
      : [];

  // 2) Finn kun badge for targetCareerId (ikke loop alle)
  const badge =
    badges.find(b => String(b?.id || "").trim() === targetCareerId);

  if (!badge) return;

  const points =
    Number((merits[badge.id] && merits[badge.id].points) || 0);

  const tierData =
    deriveTierFromPoints(badge, points);

  const tierIndex = tierData.tierIndex;

  const previousTier =
    Number(tierState[badge.id] || -1);

  if (tierIndex > previousTier) {

    /** @type {CiviEconomyCareer | null} */
    let career = null;

    if (Array.isArray(window.HG_CAREERS)) {
      for (let j = 0; j < window.HG_CAREERS.length; j++) {
        const c = /** @type {CiviEconomyCareer} */ (window.HG_CAREERS[j]);
        if (String(c.career_id) === String(badge.id)) {
          career = c;
          break;
        }
      }
    }

    if (career) {
      const tiers = Array.isArray(badge?.tiers) ? badge.tiers : [];

      // push tilbud for nivåer du passerer (innen samme kategori)
      for (let t = previousTier + 1; t <= tierIndex; t++) {
        const thr = Number(tiers[t]?.threshold);
        const lbl = String(tiers[t]?.label || "").trim();

        if (!Number.isFinite(thr) || !lbl) continue;

        window.CivicationJobs?.pushOffer?.({
          career_id: String(badge.id),
          career_name: String(badge.name || badge.id),
          title: lbl,
          threshold: thr,
          points_at_offer: points
        });
      }
    }

    newTierState[badge.id] = tierIndex;
  }

  const tierStateChanged = JSON.stringify(newTierState) !== JSON.stringify(tierState);
  if (tierStateChanged) {
    localStorage.setItem(
      "hg_badge_tiers_v1",
      JSON.stringify(newTierState)
    );
    dispatchProfileUpdate();
  }
}

window.checkTierUpgrades = checkTierUpgrades;



(function () {

/** @param {number} day */
function getThursdayProofForClosedDay(day) {
  const app = /** @type {any} */ (window);
  if (app.CIVICATION_TEST_MODE || app.OPEN_MODE || app.CivicationState?.isTestMode?.()) return null;
  const calendar = app.CivicationCalendar;
  if (calendar?.getClock?.()?.dayIndex !== day + 1) return null;
  const proof = calendar?.getThursdayWorkProof?.();
  return proof?.dayIndex === day && proof.minutes === 120 ? proof : null;
}

/** @param {any} proof */
function getThursdayPC(proof) {
  const careerId = proof.employment.careerId;
  const career = Array.isArray(window.HG_CAREERS)
    ? window.HG_CAREERS.find((/** @type {CiviEconomyCareer} */ row) => row.career_id === careerId) : null;
  const badge = window.BADGES?.find((/** @type {CiviEconomyBadge} */ row) => row.id === careerId);
  if (!career || !badge) return 0;
  try {
    const tier = deriveTierFromPoints(badge, Number(readMeritsByCategorySafe()?.[careerId]?.points || 0))?.tierIndex || 0;
    const weekly = calculateWeeklySalary(career, tier);
    // Pilot PC policy: prorate a 40-hour game workweek, rounded to PC,
    // with one PC minimum for a documented two-hour shift at a paid job.
    return Number.isFinite(weekly) && weekly > 0 ? Math.max(1, Math.round(weekly * proof.minutes / 2400)) : 0;
  } catch { return 0; }
}

// Freeze employment and the applicable wage at the end of each *played* day.
// This prevents a job selected on payout day from being credited for the entire
// preceding week. The canonical wallet persists these checkpoints for reloads.
function recordCompletedGameDay(rawDay) {
  const day = Number(rawDay);
  if (!Number.isSafeInteger(day) || day < 1) return;
  const state = window.CivicationState;
  if (!state?.getWallet || !state?.updateWallet) return;
  const wallet = normalizeWallet(state.getWallet());
  if (wallet.nok_v1?.active === true) return recordNokPayrollDay(day, wallet);
  let start = Number(wallet.last_tick_day_index);
  if (!Number.isSafeInteger(start) || start < 1 || start > day) {
    // Old saves start here without creating back-pay for earlier days.
    wallet.last_tick_day_index = day;
    start = day;
  }
  if (day < start) return;
  const previous = Array.isArray(wallet.completed_game_days_v1)
    ? wallet.completed_game_days_v1.filter((r) => Number.isSafeInteger(r?.dayIndex) && r.dayIndex >= start)
    : [];
  if (previous.some((r) => r.dayIndex === day)) return;
  const careerId = String(state.getActivePosition?.()?.career_id || "").trim();
  /** @type {CiviEconomyCareer | null} */
  const career = Array.isArray(window.HG_CAREERS)
    ? /** @type {CiviEconomyCareer | null} */ (window.HG_CAREERS.find(
        /** @param {CiviEconomyCareer} c */
        (c) => String(c?.career_id || "") === careerId
      ) || null)
    : null;
  const badge = Array.isArray(window.BADGES)
    ? window.BADGES.find((b) => String(b?.id || "") === careerId)
    : null;
  let weeklyNet = 0;
  if (career && badge) {
    const merits = readMeritsByCategorySafe();
    const points = Number(merits?.[careerId]?.points || 0);
    let tier = 0;
    try { tier = Number(deriveTierFromPoints(badge, points)?.tierIndex || 0); } catch {}
    const weeklySalary = Math.floor(calculateWeeklySalary(career, tier));
    const expense = Math.floor(Number(career.economy?.weekly_expenses?.base || 0)
      * Number(career.economy?.weekly_expenses?.risk_modifier || 1));
    weeklyNet = weeklySalary - (Number.isFinite(expense) ? expense : 0);
  }
  // Eligibility is based on the first completed day without work; returning
  // to a job cancels the unemployment streak, including across job changes.
  const currentState = state.getState?.() || {};
  const sinceDay = Number(currentState.unemployed_since_day_index);
  if (!careerId && (!Number.isSafeInteger(sinceDay) || sinceDay < 1)) {
    state.setState?.({ unemployed_since_day_index: day });
  } else if (careerId && currentState.unemployed_since_day_index != null) {
    state.setState?.({ unemployed_since_day_index: null, unemployed_since_week: null });
  }
  // One record per completed day; same-day retries never accrue twice.
  const proof = wallet.thursday_shift_v1 == null ? getThursdayProofForClosedDay(day) : null;
  const extraPC = proof ? getThursdayPC(proof) : 0;
  if (proof && extraPC > 0) wallet.thursday_shift_v1 = { id: proof.id, dayIndex: day,
    mode: "PC", extraPC, paidDayIndex: null };
  wallet.completed_game_days_v1 = previous.concat({ dayIndex: day, careerId, weeklyNet });
  state.updateWallet(wallet);
}

/** @returns {void | CiviEconomyTickResult} */
function tickPCIncomeWeekly() {

  const state = window.CivicationState.getState();
  /** @type {CiviEconomyRecord} */
  const stateView = /** @type {CiviEconomyRecord} */ (state);
  let wallet = normalizeWallet(
    window.CivicationState.getWallet()
  );
  if (wallet.nok_v1?.active === true) {
    const billing = generateNokInvoices(wallet);
    if (!billing.ok) return billing;
    // Billing may have persisted invoices; do not overwrite them with the
    // older wallet snapshot when paying earned salary.
    return settleNokPayroll(normalizeWallet(window.CivicationState.getWallet()));
  }

  /** @type {CiviEconomyCareer | null} */
  const active =
    /** @type {CiviEconomyCareer | null} */ (window.CivicationState.getActivePosition());

  const now = new Date();

  // Weekly wallet settlement follows Civication's actual days, not Mondays.
  // Migrate existing wallets without granting retroactive earnings.
  const dayIndex = Number(window.CivicationCalendar?.getClock?.()?.dayIndex);
  if (!Number.isSafeInteger(dayIndex) || dayIndex < 1) return;
  const lastDay = Number(wallet.last_tick_day_index);
  if (!Number.isSafeInteger(lastDay) || lastDay < 1 || lastDay > dayIndex) {
    wallet.last_tick_day_index = dayIndex;
    window.CivicationState.updateWallet(wallet);
    if (!active?.career_id && (!Number.isSafeInteger(Number(stateView.unemployed_since_day_index)) || Number(stateView.unemployed_since_day_index) < 1)) {
      window.CivicationState.setState({ unemployed_since_day_index: dayIndex });
    }
    return;
  }
  if (dayIndex - lastDay < 7) return;

  const settlementDay = lastDay + 7;
  const records = Array.isArray(wallet.completed_game_days_v1)
    ? wallet.completed_game_days_v1.filter((r) => Number.isSafeInteger(r?.dayIndex)
      && r.dayIndex >= lastDay && r.dayIndex < settlementDay)
    : [];
  // Daily snapshots are authoritative when available; old saves with none
  // retain the legacy whole-week calculation until their first full week.
  // Sum integer weekly-net shares before dividing, so floating-point
  // rounding cannot turn seven 170-PC days into 169 PC at settlement.
  const shift = wallet.thursday_shift_v1;
  const shiftDue = shift?.mode === "PC" && shift.paidDayIndex === null
    && Number.isSafeInteger(shift.extraPC) && shift.extraPC > 0
    && records.some(r => r.dayIndex === shift.dayIndex);
  const recordedNet = records.length
    ? Math.floor(records.reduce((sum, r) => sum + (Number.isFinite(Number(r.weeklyNet)) ? Number(r.weeklyNet) : 0), 0) / 7)
      + (shiftDue ? shift.extraPC : 0)
    : null;
  const thisWeek = typeof weekKey === "function" ? weekKey(now) : null;
  const stampSettledWeek = () => {
    wallet.last_tick_day_index = settlementDay;
    if (shiftDue) wallet.thursday_shift_v1 = { ...shift, paidDayIndex: settlementDay };
    if (Array.isArray(wallet.completed_game_days_v1)) {
      wallet.completed_game_days_v1 = wallet.completed_game_days_v1.filter((r) => Number(r?.dayIndex) >= settlementDay);
    }
    wallet.last_tick_iso = now.toISOString(); // diagnostic timestamp, not the game clock
    window.CivicationState.updateWallet(wallet);
  };

  // =========================================================
  // GLOBAL RULES (hent fra CIVI_CAREER_RULES hvis tilgjengelig)
  // =========================================================

  let navAfterWeeks = 0;
  let navWeeklyPc = 0;

  if (Array.isArray(window.CIVI_CAREER_RULES)) {
    const any = /** @type {CiviEconomyRecord} */ (window.CIVI_CAREER_RULES[0]);
    navAfterWeeks =
      Number(any?.global_rules?.unemployment?.nav_after_weeks || 0);
    navWeeklyPc =
      Number(any?.global_rules?.unemployment?.nav_weekly_pc || 0);
  }

  // =========================================================
  // ARBEIDSLEDIG
  // =========================================================

  if (!active?.career_id) {

    // Retain wages earned earlier this week before losing the job.
    if (recordedNet !== null) wallet.balance += recordedNet;
    const sinceDay = Number(stateView.unemployed_since_day_index);
    if (!Number.isSafeInteger(sinceDay) || sinceDay < 1 || sinceDay > settlementDay) {
      window.CivicationState.setState({
        unemployed_since_day_index: settlementDay,
        unemployed_since_week: thisWeek
      });
      stampSettledWeek();
      return;
    }

    const weeksPassed = Math.floor((settlementDay - sinceDay) / 7);

    if (weeksPassed >= navAfterWeeks && navWeeklyPc > 0) {
      wallet.balance += Math.floor(navWeeklyPc);
    }

    stampSettledWeek();
    return;
  }

  // =========================================================
  // I JOBB
  // =========================================================

  /** @type {CiviEconomyCareer | null} */
  const career =
    Array.isArray(window.HG_CAREERS)
      ? /** @type {CiviEconomyCareer | null} */ (window.HG_CAREERS.find(
          /** @param {CiviEconomyCareer} c */
          c => String(c.career_id) === String(active.career_id)
        ) || null)
      : null;

  if (!career) {
    // An unavailable current job must not erase wages from recorded days.
    if (recordedNet !== null) wallet.balance += recordedNet;
    stampSettledWeek();
    return;
  }

  const merits =
    JSON.parse(
      localStorage.getItem("merits_by_category") || "{}"
    );

  const points =
    Number(merits[active.career_id]?.points || 0);

  const badge =
    /** @type {CiviEconomyBadge | undefined} */ (window.BADGES?.find(
      /** @param {CiviEconomyBadge} b */
      b => b.id === active.career_id
    ));

  if (!badge) {
    if (recordedNet !== null) wallet.balance += recordedNet;
    stampSettledWeek();
    return;
  }

  const { tierIndex } =
    deriveTierFromPoints(badge, points);

  // 1️⃣ Lønn

  const weeklyIncome =
    calculateWeeklySalary(career, tierIndex);

  if (recordedNet === null) wallet.balance += Math.floor(weeklyIncome);
  else wallet.balance += recordedNet;

  // 2️⃣ Utgifter

  const baseExpense =
    Number(career?.economy?.weekly_expenses?.base || 0);

  const riskMod =
    Number(career?.economy?.weekly_expenses?.risk_modifier || 1);

  if (recordedNet === null) wallet.balance -= Math.floor(baseExpense * riskMod);

  // 3️⃣ Maintenance

  const minQuiz =
    Number(
      career?.world_logic?.maintenance?.min_quiz_per_weeks || 0
    );

  if (minQuiz > 0) {

    /** @type {number} */
    const done =
      Number(
        window.CivicationObligationEngine?.getQuizCountLastWeek?.(active.career_id) ?? 0
      );

    if (done < minQuiz) {

      const strikes =
        Number(stateView.strikes || 0) + 1;

      let stability = "STABLE";

      if (strikes === 1) stability = "WARNING";
      if (strikes >= 2) stability = "FIRED";

      window.CivicationState.setState({
        strikes,
        stability,
        lastMaintenanceFailAt: Date.now()
      });
    }
  }

  // 4️⃣ Layoff

  const layoffChance =
    Number(
      career?.economy?.risk?.layoff_chance_per_week || 0
    );

  if (layoffChance > 0 && Math.random() < layoffChance) {

    const prev = active;

    window.CivicationState.setActivePosition(null);

    window.CivicationState.setState({
      unemployed_since_week: thisWeek,
      unemployed_since_day_index: settlementDay
    });

    try {
      window.CivicationPsyche?.registerCollapse?.(
        prev?.career_id,
        "layoff"
      );
    } catch (e) {}

    stampSettledWeek();
    return;
  }

  // 5️⃣ Capital

  const capitalState =
    stateView?.economy?.capital || {};

  if (window.CAPITAL_ENGINE?.applyCareerCapital) {

    const updated =
      window.CAPITAL_ENGINE.applyCareerCapital(
        career,
        tierIndex,
        capitalState
      );

    window.CivicationState.setState({
      economy: { capital: updated }
    });
  }

  window.CivicationState.setState({
    unemployed_since_week: null,
    unemployed_since_day_index: null
  });

  stampSettledWeek();
}
  

/**
 * @param {CiviEconomyCareer | CiviEconomyRecord | null | undefined} career
 * @param {number} tierIndex
 * @returns {number}
 */
function calculateWeeklySalary(career, tierIndex) {

  const tier =
    (Number.isFinite(tierIndex) ? tierIndex : 0) + 1;

  let byTier = null;

  if (career &&
      career.economy &&
      career.economy.salary_by_tier) {

    byTier = career.economy.salary_by_tier;
  }

  let weekly = 0;

  if (byTier &&
      Object.prototype.hasOwnProperty.call(byTier, String(tier))) {

    weekly = Number(byTier[String(tier)]);

  } else if (byTier &&
             Object.prototype.hasOwnProperty.call(byTier, tier)) {

    weekly = Number(byTier[tier]);
  }

  if (!Number.isFinite(weekly)) {
    weekly = 0;
  }

  let rounding = "nearest";

  /** @type {CiviEconomyRecord} */
  const careersGlobalRules =
    /** @type {CiviEconomyRecord} */ (window.HG_CAREERS);

  if (careersGlobalRules &&
      careersGlobalRules.global_rules &&
      careersGlobalRules.global_rules.salary &&
      careersGlobalRules.global_rules.salary.rounding) {

    rounding =
      careersGlobalRules.global_rules.salary.rounding;
  }

  switch (rounding) {

    case "floor":
      weekly = Math.floor(weekly);
      break;

    case "ceil":
      weekly = Math.ceil(weekly);
      break;

    case "nearest":
    default:
      weekly = Math.round(weekly);
      break;
  }

  return weekly;
}

window.calculateWeeklySalary = calculateWeeklySalary;

function payWeeklySalary(player, career, tierIndex) {

  const weekly =
    calculateWeeklySalary(career, tierIndex);

  player.balance =
    (Number(player.balance) || 0) + weekly;

  return weekly;
}



/** @returns {CiviEconomyRecord} */
function getCapital() {

  return JSON.parse(
    localStorage.getItem("hg_capital_v1") || "{}"
  );
}



/** @param {CiviEconomyRecord} cap */
function saveCapital(cap) {

  localStorage.setItem(
    "hg_capital_v1",
    JSON.stringify(cap)
  );

  window.dispatchEvent(
    new Event("updateProfile")
  );
}


/**
 * @param {string} careerId
 * @param {number} points
 * @returns {number | null}
 */
function getWeeklySalaryFromBadges(careerId, points) {
  if (!Array.isArray(window.BADGES) || !Array.isArray(window.CIVI_CAREER_RULES)) {
    return null;
  }

  const badge = /** @type {CiviEconomyBadge | undefined} */ (window.BADGES.find(
    /** @param {CiviEconomyBadge} b */
    b => b.id === careerId
  ));
  if (!badge) return null;

  const { tierIndex } = deriveTierFromPoints(badge, points);
  if (!Number.isFinite(tierIndex)) return null;

  const rules = /** @type {CiviEconomyCareer | undefined} */ (window.CIVI_CAREER_RULES.find(
    /** @param {CiviEconomyCareer} c */
    c => c.career_id === careerId
  ));
  if (!rules || !rules.economy?.salary_by_tier) return null;

  // tierIndex er 0-basert → +1
  return rules.economy.salary_by_tier[String(tierIndex + 1)] ?? null;
}

  

/**
 * @param {CiviEconomyWallet | CiviEconomyRecord | null | undefined} w
 * @returns {CiviEconomyWallet}
 */
function normalizeWallet(w) {

    if (!w || typeof w !== "object") {
      return { balance: 0, last_tick_iso: null };
    }

    let balance = 0;

    if (Number.isFinite(Number(w.balance))) {
      balance = Number(w.balance);
    } else if (Number.isFinite(Number(w.pc))) {
      balance = Number(w.pc);
    }

    const out = Object.assign({}, w);
    out.balance = balance;
    out.last_tick_iso = w.last_tick_iso || null;

    return out;
  }

  
function qualifiesForCareer(player, career) {

  if (!career.required_badges) return true;

  return career.required_badges.every(function (req) {

    let tier = 0;

    if (player.badges &&
        Object.prototype.hasOwnProperty.call(player.badges, req.badge)) {

      tier = player.badges[req.badge];
    }

    return tier >= req.min_tier;
  });
}



/** @returns {CiviEconomyRecord} */
function readMeritsByCategorySafe() {
  try {
    const merits = JSON.parse(localStorage.getItem("merits_by_category") || "{}");
    return merits && typeof merits === "object" ? merits : {};
  } catch {
    return {};
  }
}

/** @returns {CiviEconomyRecord | null} */
function getHomeSnapshotSafe() {
  try {
    const snap = window.CivicationHome?.getHomeSnapshot?.();
    if (snap && typeof snap === "object") return snap;
  } catch {}
  try {
    const state = window.CivicationHome?.getState?.();
    return state && typeof state === "object" ? state : null;
  } catch {}
  return null;
}

/** @param {CiviEconomyRecord | null} home @returns {number} */
function getHomeRent(home) {
  const candidates = [
    home?.currentDistrict?.rent,
    home?.district?.rent,
    home?.home?.currentDistrict?.rent,
    home?.state?.currentDistrict?.rent,
    home?.state?.home?.currentDistrict?.rent,
    home?.state?.home?.rent,
    home?.rent,
    home?.lastRentAmount
  ];
  for (const value of candidates) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

/** @returns {string} */
function currentEconomyWeekKey() {
  try {
    if (typeof weekKey === "function") return String(weekKey(new Date()));
  } catch {}
  try {
    if (typeof window.weekKey === "function") return String(window.weekKey(new Date()));
  } catch {}
  return new Date().toISOString().slice(0, 10);
}

/** @param {string | null | undefined} iso @returns {string | null} */
function economyWeekKeyFromIso(iso) {
  if (!iso) return null;
  try {
    if (typeof weekKey === "function") return String(weekKey(new Date(iso)));
  } catch {}
  try {
    if (typeof window.weekKey === "function") return String(window.weekKey(new Date(iso)));
  } catch {}
  return null;
}

/** @param {number} balance @returns {CiviEconomyRecord} */
function getAffordabilitySnapshot(balance) {
  const base = {
    balance,
    canAffordVisiblePacksCount: null,
    cheapestVisiblePackPrice: null,
    cheapestVisiblePackId: null,
    canAffordCheapestVisiblePack: null,
    notes: []
  };
  try {
    const visible = window.HG_CiviShop?.getVisiblePacks?.();
    if (!Array.isArray(visible)) {
      base.notes.push("visible_packs_async_or_unavailable");
      return base;
    }
    let cheapest = null;
    let count = 0;
    for (const pack of visible) {
      if (!pack || typeof pack !== "object") continue;
      const price = Number(pack.price_pc ?? pack.price ?? pack.pc ?? pack.cost);
      if (!Number.isFinite(price)) continue;
      if (balance >= price) count += 1;
      if (!cheapest || price < cheapest.price) cheapest = { id: pack.id ?? pack.pack_id ?? null, price };
    }
    return {
      ...base,
      canAffordVisiblePacksCount: count,
      cheapestVisiblePackPrice: cheapest ? cheapest.price : null,
      cheapestVisiblePackId: cheapest ? cheapest.id : null,
      canAffordCheapestVisiblePack: cheapest ? balance >= cheapest.price : null,
      notes: base.notes
    };
  } catch {
    base.notes.push("visible_packs_async_or_unavailable");
    return base;
  }
}

/** @returns {CiviEconomyRecord} */
function getEconomySnapshot() {
  const warnings = [];
  let rawWallet = null;
  try { rawWallet = window.CivicationState?.getWallet?.() || null; } catch {}
  if (!rawWallet || typeof rawWallet !== "object") warnings.push("wallet_missing");
  const wallet = normalizeWallet(rawWallet || { balance: 0, last_tick_iso: null });
  const balance = Number(wallet.balance || 0);

  /** @type {CiviEconomyCareer | null} */
  let activePosition = null;
  try { activePosition = window.CivicationState?.getActivePosition?.() || null; } catch {}
  const careerId = String(activePosition?.career_id || "").trim();
  if (!careerId) warnings.push("no_active_position");

  /** @type {CiviEconomyCareer | null} */
  const career = careerId && Array.isArray(window.HG_CAREERS)
    ? (window.HG_CAREERS.find(c => c && String(/** @type {CiviEconomyCareer} */ (c).career_id) === careerId) || null)
    : null;
  if (careerId && !career) warnings.push("no_career_data");

  /** @type {CiviEconomyBadge | null} */
  const badge = careerId && Array.isArray(window.BADGES)
    ? (window.BADGES.find(b => b && String(b.id) === careerId) || null)
    : null;
  const merits = readMeritsByCategorySafe();
  const points = Number(merits?.[careerId]?.points || 0);
  let tierIndex = 0;
  try { tierIndex = badge ? Number(deriveTierFromPoints(badge, points).tierIndex || 0) : 0; } catch { tierIndex = 0; }
  const tierLabel = badge?.tiers?.[tierIndex]?.label || null;
  const weeklySalary = career ? calculateWeeklySalary(career, tierIndex) : 0;
  const baseExpense = Number(career?.economy?.weekly_expenses?.base || 0);
  const riskMod = Number(career?.economy?.weekly_expenses?.risk_modifier || 1);
  const weeklyJobExpenses = Number.isFinite(baseExpense * riskMod) ? baseExpense * riskMod : 0;
  const weeklyNetBeforeHome = weeklySalary - weeklyJobExpenses;
  const home = getHomeSnapshotSafe();
  const homeRent = getHomeRent(home);
  const estimatedNetAfterHome = weeklySalary - weeklyJobExpenses - homeRent;
  const lastTickIso = wallet.last_tick_iso || null;
  const gameDay = Number(window.CivicationCalendar?.getClock?.()?.dayIndex);
  const lastSettledDay = Number(wallet.last_tick_day_index);
  const hasGameWeek = Number.isSafeInteger(gameDay) && gameDay >= 1
    && Number.isSafeInteger(lastSettledDay) && lastSettledDay >= 1
    && lastSettledDay <= gameDay;
  const currentWeekKey = Number.isSafeInteger(gameDay) && gameDay >= 1
    ? "game-week-" + String(Math.floor((gameDay - 1) / 7) + 1)
    : null;
  const alreadyTickedThisWeek = hasGameWeek && gameDay - lastSettledDay < 7;
  const canTickNow = hasGameWeek && gameDay - lastSettledDay >= 7;
  if (alreadyTickedThisWeek) warnings.push("already_ticked_this_week");
  if (estimatedNetAfterHome < 0) warnings.push("negative_estimated_net");
  if (["pressure", "crisis"].includes(String(home?.housingPressure || home?.state?.home?.housingPressure || ""))) warnings.push("rent_pressure");

  return {
    wallet,
    activePosition,
    career,
    badge,
    merits,
    tierIndex,
    tierLabel,
    weeklySalary,
    weeklyJobExpenses,
    weeklyNetBeforeHome,
    home,
    homeRent,
    estimatedNetAfterHome,
    balance,
    lastTickIso,
    tickStatus: { lastTickIso, currentWeekKey, dayIndex: gameDay, lastSettledDay, alreadyTickedThisWeek, canTickNow },
    affordability: getAffordabilitySnapshot(balance),
    warnings
  };
}


  
// NOK payroll remains inside the canonical economy owner. Activation and job
// contracts are supplied by explicit migration/job acceptance, never by a
// badge or this calculation. No completed day means no earned salary.
/** @param {any} proof @param {any} config */
function getThursdayNok(proof, config) {
  const contract = proof.employment.contract;
  const calculator = /** @type {any} */ (window).CivicationNokBudget;
  const job = contract && calculator?.resolveSalaryJob?.(config, {
    jobId: contract.jobId, careerId: proof.employment.careerId
  });
  if (!job || job.source !== contract.sourceId || !Number.isFinite(contract.employmentPercent)
      || contract.employmentPercent <= 0 || contract.employmentPercent > 100) return null;
  try {
    const sample = calculator.preview(config, { employed: true, jobId: job.id,
      employmentPercent: contract.employmentPercent });
    // Existing frozen retail contracts only contain a monthly source rate.
    // The pilot converts that one known full-time rate at 37.5 h/week.
    // No fallback rate is inferred for any other job.
    const explicitRate = Number(job.hourlyRateNok);
    const rate = Number.isFinite(explicitRate) && explicitRate > 0 ? explicitRate
      : job.id === "retail_assistant_tariff_1" ? job.grossMonthlyNok * 12 / (52 * 37.5) : 0;
    const grossCents = Math.round(rate * 100 * proof.minutes / 60);
    // Withholding estimate based on this contract's existing payroll model,
    // not a Norwegian overtime premium or external tax advice.
    const taxCents = Math.round(grossCents * sample.monthlyTax / sample.monthlyGross);
    if (!Number.isSafeInteger(grossCents) || grossCents <= 0 || !Number.isSafeInteger(taxCents)
        || taxCents < 0 || taxCents > grossCents) return null;
    return { id: proof.id, dayIndex: proof.dayIndex, mode: "NOK", grossCents, taxCents,
      sourceId: job.source, jobId: job.id, paidDayIndex: null };
  } catch { return null; }
}

/** @param {number} day @param {CiviEconomyWallet} wallet */
function recordNokPayrollDay(day, wallet) {
  const nok = wallet.nok_v1;
  const calendar = window.CivicationCalendar;
  const currentDay = Number(calendar?.getClock?.()?.dayIndex);
  const last = nok.lastRecordedDayIndex ?? (nok.startedDayIndex - 1);
  const period = calendar?.getMonthPeriod?.(day);
  if (nok.version !== 1 || !Number.isSafeInteger(last) || day !== last + 1
      || !Number.isSafeInteger(currentDay) || day >= currentDay || !period) return;
  const active = window.CivicationState.getActivePosition?.();
  const contract = active?.nok_salary_contract;
  let gross = 0;
  let tax = 0;
  let sourceId = null;
  if (active?.career_id && contract) {
    const calculator = /** @type {any} */ (window).CivicationNokBudget;
    const job = calculator?.resolveSalaryJob?.(nok.config, { jobId: contract.jobId });
    if (!job || contract.sourceId !== job.source
        || typeof contract.employmentPercent !== "number"
        || !Number.isFinite(contract.employmentPercent)
        || contract.employmentPercent < 0 || contract.employmentPercent > 100) return;
    if (!calculator?.preview) return;
    const preview = calculator.preview(nok.config, { employed: true, employmentPercent: contract.employmentPercent, jobId: contract.jobId });
    gross = Math.round(preview.monthlyGross * 100);
    tax = Math.round(preview.monthlyTax * 100);
    sourceId = contract.sourceId;
  } else if (active?.career_id) return; // Unmapped jobs must not receive fabricated pay.
  if (!Number.isSafeInteger(gross) || !Number.isSafeInteger(tax) || gross < tax || tax < 0) return;
  // Allocate the month's integer cents across its actual days, with no lost
  // rounding cents when all 28/29/30/31 days are completed.
  const share = (/** @type {number} */ amount) => Math.floor(amount * period.dayOfMonth / period.daysInMonth)
    - Math.floor(amount * (period.dayOfMonth - 1) / period.daysInMonth);
  let electricity = null;
  if (nok.housing?.electricityProfileId && nok.housing.acceptedDateISO <= period.dateISO) {
    try { electricity = window.CivicationNokBudget?.getElectricityProfile?.(
      nok.config, nok.housing.electricityProfileId); } catch { return; }
    if (!electricity || electricity.id !== nok.housing.electricityProfileId) return;
  }
  const proof = wallet.thursday_shift_v1 == null ? getThursdayProofForClosedDay(day) : null;
  const extra = proof ? getThursdayNok(proof, nok.config) : null;
  window.CivicationState.updateWallet({ ...wallet,
    ...(extra ? { thursday_shift_v1: extra } : {}), nok_v1: { ...nok,
    lastRecordedDayIndex: day, earnedDays: [...(nok.earnedDays || []), {
      dayIndex: day, monthId: period.id, grossCents: share(gross) + (extra?.grossCents || 0),
      taxCents: share(tax) + (extra?.taxCents || 0), sourceId,
      ...(extra ? { extraShiftId: extra.id } : {}),
      ...(contract ? { jobId: contract.jobId, employmentPercent: contract.employmentPercent } : {}),
      ...(electricity ? { electricityCents: share(electricity.monthlyCents),
        electricitySourceId: electricity.source, electricityMilliKwh: share(electricity.monthlyConsumptionMilliKwh) } : {})
    }] } });
}

/** @param {CiviEconomyWallet} wallet @returns {CiviEconomyRecord} */
function settleNokPayroll(wallet) {
  const nok = wallet.nok_v1;
  const period = window.CivicationCalendar?.getMonthPeriod?.();
  if (nok.version !== 1 || !period) return { ok: false, reason: "INVALID_NOK_CALENDAR" };
  const days = /** @type {CiviEconomyRecord[]} */ (nok.earnedDays || []);
  const due = days.filter(d => d.monthId < period.id);
  if (!due.length) return { ok: true, skipped: true };
  if (new Set(due.map(d => d.dayIndex)).size !== due.length || due.some(d =>
      !Number.isSafeInteger(d.grossCents) || !Number.isSafeInteger(d.taxCents)
      || d.taxCents < 0 || d.grossCents < d.taxCents
      || (d.electricityCents != null && (!Number.isSafeInteger(d.electricityCents) || d.electricityCents < 0
        || typeof d.electricitySourceId !== "string" || !d.electricitySourceId.trim()
        || !Number.isSafeInteger(d.electricityMilliKwh) || d.electricityMilliKwh < 0))
      || window.CivicationCalendar?.getMonthPeriod?.(d.dayIndex)?.id !== d.monthId)) {
    return { ok: false, reason: "INVALID_EARNED_DAYS" };
  }
  const months = [...new Set(due.map(d => d.monthId))].sort();
  const ledger = /** @type {CiviEconomyRecord[]} */ (nok.payrollLedger || []);
  if (months.some(id => ledger.some(entry => entry.monthId === id))) return { ok: false, reason: "DUPLICATE_PAYROLL" };
  const entries = months.map(monthId => {
    const rows = due.filter(d => d.monthId === monthId);
    return { monthId, grossCents: rows.reduce((sum, d) => sum + d.grossCents, 0),
      taxCents: rows.reduce((sum, d) => sum + d.taxCents, 0), paidDateISO: period.dateISO };
  });
  if (nok.invoices != null && !Array.isArray(nok.invoices)) return { ok: false, reason: "INVALID_INVOICES" };
  const invoices = /** @type {CiviEconomyRecord[]} */ (nok.invoices || []);
  const electricityInvoices = [];
  for (const monthId of months) {
    const rows = due.filter(d => d.monthId === monthId && d.electricityCents != null);
    if (!rows.length) continue;
    const sources = [...new Set(rows.map(d => d.electricitySourceId))];
    if (sources.length !== 1) return { ok: false, reason: "ELECTRICITY_SOURCE_CONFLICT" };
    const amountCents = rows.reduce((sum, d) => sum + d.electricityCents, 0);
    const milliKwh = rows.reduce((sum, d) => sum + d.electricityMilliKwh, 0);
    if (!Number.isSafeInteger(amountCents) || !Number.isSafeInteger(milliKwh))
      return { ok: false, reason: "INVALID_ELECTRICITY_AMOUNT" };
    const id = "electricity:" + encodeURIComponent(sources[0]) + ":" + monthId;
    if (invoices.some(i => !i || i.id === id)) return { ok: false, reason: "DUPLICATE_ELECTRICITY_INVOICE" };
    const dueDateISO = new Date(Date.UTC(Number(monthId.slice(0, 4)), Number(monthId.slice(5, 7)), 1)).toISOString().slice(0, 10);
    electricityInvoices.push({ id, contractId: "electricity:" + sources[0], sourceId: sources[0],
      title: "Strøm (" + monthId + ") – estimert forbruk", monthId, dueDateISO,
      amountNok: amountCents / 100, estimatedConsumptionKwh: milliKwh / 1000,
      priceKind: "effective_statistical_unit_price_with_assumed_consumption", status: "pending" });
  }
  const net = entries.reduce((sum, entry) => sum + entry.grossCents - entry.taxCents, 0);
  const before = wallet.balance;
  if (typeof before !== "number" || !Number.isFinite(before)
      || Math.abs(before * 100 - Math.round(before * 100)) > 0.000001
      || !Number.isSafeInteger(net) || net < 0 || !Number.isSafeInteger(Math.round(before * 100) + net)) {
    return { ok: false, reason: "INVALID_PAYROLL_AMOUNT" };
  }
  const balance = (Math.round(before * 100) + net) / 100;
  const shift = wallet.thursday_shift_v1;
  const paidShift = shift?.mode === "NOK" && shift.paidDayIndex === null
    && due.some(row => row.dayIndex === shift.dayIndex && row.extraShiftId === shift.id);
  window.CivicationState.updateWallet({ ...wallet, balance,
    ...(paidShift ? { thursday_shift_v1: { ...shift, paidDayIndex: window.CivicationCalendar.getClock().dayIndex } } : {}),
    nok_v1: { ...nok,
    earnedDays: days.filter(d => d.monthId >= period.id), payrollLedger: [...ledger, ...entries],
    ...(electricityInvoices.length ? { invoices: [...invoices, ...electricityInvoices] } : {}) } });
  return { ok: true, netNok: net / 100, balance };
}

/** @param {CiviEconomyWallet} wallet @returns {CiviEconomyRecord} */
function generateNokInvoices(wallet) {
  const nok = wallet.nok_v1;
  if (nok?.active !== true || nok.version !== 1) return { ok: false, reason: "NOK_NOT_ACTIVE" };
  if (nok.recurringBills != null && !Array.isArray(nok.recurringBills)) return { ok: false, reason: "INVALID_BILLING_CONTRACT" };
  const contracts = /** @type {CiviEconomyRecord[]} */ (nok.recurringBills || []);
  if (!contracts.length) return { ok: true, skipped: true };
  if (contracts.some(c => !c || typeof c !== "object")) return { ok: false, reason: "INVALID_BILLING_CONTRACT" };
  const calendar = window.CivicationCalendar;
  const current = calendar?.getMonthPeriod?.();
  const start = calendar?.getMonthPeriod?.(nok.startedDayIndex);
  if (!Number.isSafeInteger(nok.startedDayIndex) || !start || !current || start.dateISO > current.dateISO) {
    return { ok: false, reason: "INVALID_BILLING_PERIOD" };
  }
  const validDate = (/** @type {unknown} */ value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00.000Z");
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  };
  if (new Set(contracts.map(c => c.id)).size !== contracts.length || contracts.some(c =>
      typeof c.id !== "string" || !c.id.trim() || typeof c.sourceId !== "string" || !c.sourceId.trim()
      || !validDate(c.firstDueDateISO) || (c.endsOnISO != null && (!validDate(c.endsOnISO) || c.endsOnISO < c.firstDueDateISO))
      || typeof c.amountNok !== "number" || !Number.isFinite(c.amountNok) || c.amountNok < 0
      || !Number.isSafeInteger(Math.round(c.amountNok * 100))
      || Math.abs(c.amountNok * 100 - Math.round(c.amountNok * 100)) > 0.000001)) {
    return { ok: false, reason: "INVALID_BILLING_CONTRACT" };
  }
  const firstMonth = Number(start.id.slice(0, 4)) * 12 + Number(start.id.slice(5, 7)) - 1;
  const lastMonth = Number(current.id.slice(0, 4)) * 12 + Number(current.id.slice(5, 7)) - 1;
  if (lastMonth - firstMonth > 1200) return { ok: false, reason: "BILLING_PERIOD_TOO_LONG" };
  if (nok.invoices != null && !Array.isArray(nok.invoices)) return { ok: false, reason: "INVALID_INVOICES" };
  const invoices = /** @type {CiviEconomyRecord[]} */ (nok.invoices || []);
  if (invoices.some(i => !i || typeof i !== "object")) return { ok: false, reason: "INVALID_INVOICES" };
  if (new Set(invoices.map(i => i.id)).size !== invoices.length) return { ok: false, reason: "INVOICE_NOT_UNIQUE" };
  const added = [];
  for (let index = firstMonth; index <= lastMonth; index++) {
    const year = Math.floor(index / 12);
    const month = index % 12;
    const period = String(year).padStart(4, "0") + "-" + String(month + 1).padStart(2, "0");
    const monthDays = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    for (const contract of contracts) {
      const day = Math.min(Number(contract.firstDueDateISO.slice(8, 10)), monthDays);
      const due = period + "-" + String(day).padStart(2, "0");
      if (due < contract.firstDueDateISO || due < start.dateISO || (contract.endsOnISO && due > contract.endsOnISO)) continue;
      const id = "nok:" + encodeURIComponent(contract.id) + ":" + period;
      const existing = invoices.find(i => i.id === id);
      if (existing) {
        if (existing.sourceId !== contract.sourceId || existing.amountNok !== contract.amountNok || existing.dueDateISO !== due) {
          return { ok: false, reason: "BILLING_CONTRACT_CONFLICT" };
        }
        continue;
      }
      added.push({ id, contractId: contract.id, sourceId: contract.sourceId,
        amountNok: contract.amountNok, dueDateISO: due, monthId: period, status: "pending" });
    }
  }
  if (!added.length) return { ok: true, skipped: true };
  window.CivicationState.updateWallet({ ...wallet, nok_v1: { ...nok, invoices: [...invoices, ...added] } });
  return { ok: true, created: added.length };
}

// A payment consumes an existing, source-bound invoice. It cannot invent a
// charge from a UI amount, activate NOK mode or grant an overdraft.
/** @param {string} invoiceId @returns {CiviEconomyRecord} */
function payNokInvoice(invoiceId) {
  if (typeof invoiceId !== "string" || !invoiceId.trim()) return { ok: false, reason: "INVALID_INVOICE_ID" };
  const owner = window.CivicationState;
  const wallet = owner?.getWallet?.();
  const nok = wallet?.nok_v1;
  if (nok?.active !== true || nok?.version !== 1) return { ok: false, reason: "NOK_NOT_ACTIVE" };
  const invoices = /** @type {CiviEconomyRecord[]} */ (Array.isArray(nok.invoices) ? nok.invoices : []);
  const matches = invoices.filter((invoice) => invoice?.id === invoiceId);
  if (matches.length !== 1) return { ok: false, reason: "INVOICE_NOT_UNIQUE" };
  const invoice = matches[0];
  if (invoice.status === "paid") return { ok: true, skipped: true, reason: "ALREADY_PAID" };
  if (invoice.status !== "pending" || typeof invoice.sourceId !== "string" || !invoice.sourceId.trim()) {
    return { ok: false, reason: "INVALID_INVOICE" };
  }
  const date = window.CivicationCalendar?.getGameDate?.();
  const due = String(invoice.dueDateISO || "");
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(due) ? new Date(due + "T00:00:00.000Z") : null;
  if (!date || !parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== due) {
    return { ok: false, reason: "INVALID_DATE" };
  }
  if (date < due) return { ok: false, reason: "NOT_DUE" };
  const amount = invoice.amountNok;
  const balance = wallet.balance;
  if (typeof amount !== "number" || typeof balance !== "number" || !Number.isFinite(amount)
      || !Number.isFinite(balance) || amount < 0
      || !Number.isSafeInteger(Math.round(amount * 100)) || !Number.isSafeInteger(Math.round(balance * 100))
      || Math.abs(balance * 100 - Math.round(balance * 100)) > 0.000001
      || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) {
    return { ok: false, reason: "INVALID_AMOUNT" };
  }
  const amountCents = Math.round(amount * 100);
  const balanceCents = Math.round(balance * 100);
  if (balanceCents < amountCents) return { ok: false, reason: "NOT_ENOUGH_PC", amountNok: amount };
  const nextBalance = (balanceCents - amountCents) / 100;
  owner.updateWallet({ ...wallet, balance: nextBalance, nok_v1: { ...nok,
    invoices: invoices.map((entry) => entry === invoice
      ? { ...entry, status: "paid", paidDateISO: date } : entry) } });
  return { ok: true, invoiceId, paidNok: amount, balance: nextBalance };
}

/** @param {CiviEconomyRecord} config @returns {CiviEconomyRecord} */
function migrateNokEconomy(config) {
  if (config?.status !== "active" || config?.migration?.activated !== true
      || config?.currency?.id !== "PC" || config?.currency?.nokPerPC !== 1) {
    return { ok: false, reason: "NOK_CONFIG_NOT_APPROVED" };
  }
  const owner = window.CivicationState;
  const wallet = owner?.getWallet?.();
  if (!wallet || typeof wallet.balance !== "number" || !Number.isFinite(wallet.balance)
      || !Number.isSafeInteger(Math.round(wallet.balance * 100))
      || Math.abs(wallet.balance * 100 - Math.round(wallet.balance * 100)) > 0.000001) {
    return { ok: false, reason: "INVALID_OPENING_BALANCE" };
  }
  if (wallet.nok_v1 != null) {
    return wallet.nok_v1.active === true && wallet.nok_v1.version === 1
      ? { ok: true, skipped: true, reason: "ALREADY_MIGRATED" }
      : { ok: false, reason: "UNKNOWN_NOK_STATE" };
  }
  if (wallet.completed_game_days_v1 != null && (!Array.isArray(wallet.completed_game_days_v1)
      || wallet.completed_game_days_v1.length > 0)) return { ok: false, reason: "UNSETTLED_LEGACY_PAYROLL" };
  const active = owner.getActivePosition?.();
  const contract = active?.nok_salary_contract;
  const job = window.CivicationNokBudget?.resolveSalaryJob?.(config, { jobId: contract?.jobId });
  if (active?.career_id && (!contract || !job
      || contract.sourceId !== job.source || typeof contract.employmentPercent !== "number"
      || !Number.isFinite(contract.employmentPercent) || contract.employmentPercent <= 0
      || contract.employmentPercent > 100)) return { ok: false, reason: "ACTIVE_JOB_NOT_MAPPED" };
  const clock = window.CivicationCalendar?.getClock?.();
  const date = window.CivicationCalendar?.getGameDate?.();
  if (!Number.isSafeInteger(clock?.dayIndex) || clock.dayIndex < 1 || !date) {
    return { ok: false, reason: "INVALID_NOK_CALENDAR" };
  }
  let frozenConfig;
  try {
    frozenConfig = JSON.parse(JSON.stringify(config));
    const calculator = /** @type {any} */ (window).CivicationNokBudget;
    if (!calculator?.preview) return { ok: false, reason: "NOK_CALCULATOR_UNAVAILABLE" };
    const sample = calculator.preview(frozenConfig, { employed: true });
    if (!Number.isFinite(sample.monthlyNet) || sample.monthlyNet < 0) return { ok: false, reason: "INVALID_NOK_CONFIG" };
  } catch { return { ok: false, reason: "INVALID_NOK_CONFIG" }; }
  // All older wallet fields remain intact. No multiplied balance, retroactive
  // salary, benefits, new purchases or housing agreement are fabricated here.
  owner.updateWallet({ ...wallet, nok_v1: { active: true, version: 1,
    startedDayIndex: clock.dayIndex, activatedDateISO: date, openingBalanceNok: wallet.balance,
    lastRecordedDayIndex: clock.dayIndex - 1, config: frozenConfig,
    earnedDays: [], payrollLedger: [], recurringBills: [], invoices: [] } });
  return { ok: true, balance: wallet.balance, startedDayIndex: clock.dayIndex };
}

/** @param {string} districtId @param {string|null} [offerId] @returns {CiviEconomyRecord} */
function acceptNokHousing(districtId, offerId = null) {
  const owner = window.CivicationState;
  const wallet = owner?.getWallet?.();
  const nok = wallet?.nok_v1;
  if (nok?.active !== true || nok.version !== 1) return { ok: false, reason: "NOK_NOT_ACTIVE" };
  const offers = /** @type {CiviEconomyRecord[]} */ (Array.isArray(nok.config?.housingOffers) ? nok.config.housingOffers : []);
  const matching = offers.filter(o => o?.districtId === districtId);
  if (!matching.length) return { ok: false, reason: "HOUSING_PRICE_NOT_MAPPED" };
  if (new Set(matching.map(o => o.id)).size !== matching.length)
    return { ok:false, reason:"DUPLICATE_HOUSING_OFFER" };
  const selected = offerId == null
    ? (matching.length === 1 ? matching : matching.filter(o => o.defaultOffer === true))
    : matching.filter(o => o.id === offerId);
  if (selected.length !== 1) return {
    ok:false, reason:offerId == null ? "HOUSING_OFFER_SELECTION_REQUIRED" : "HOUSING_OFFER_NOT_FOUND"
  };
  const offer = selected[0];
  if (typeof offer.id !== "string" || !offer.id.trim() || typeof offer.sourceId !== "string" || !offer.sourceId.trim()
      || typeof offer.monthlyRentNok !== "number" || !Number.isFinite(offer.monthlyRentNok) || offer.monthlyRentNok < 0
      || !Number.isSafeInteger(Math.round(offer.monthlyRentNok * 100))
      || Math.abs(offer.monthlyRentNok * 100 - Math.round(offer.monthlyRentNok * 100)) > 0.000001) {
    return { ok: false, reason: "INVALID_HOUSING_OFFER" };
  }
  // Validate region and room count against the immutable source table.
  // This check applies only to versioned source-mapped offers: older test
  // fixtures and saved contracts remain supported without invented mapping.
  if (offer.referenceAreaId != null) {
    const refs = nok.config?.costOfLiving?.rentSources;
    const matchingRefs = Array.isArray(refs)
      ? refs.filter(item => item?.id === offer.referenceAreaId) : [];
    const reference = matchingRefs.length === 1 ? matchingRefs[0] : null;
    const monthlyReference = reference?.pricesByRoomsNok?.[String(offer.roomCount)];
    if (!reference || !Number.isSafeInteger(offer.roomCount) ||
        offer.roomCount < 1 || offer.roomCount > 5 ||
        !Number.isSafeInteger(monthlyReference) ||
        monthlyReference !== offer.monthlyRentNok ||
        reference.source !== offer.sourceId ||
        reference.year !== offer.referenceYear ||
        reference.priceKind !== offer.referencePriceKind ||
        (offer.floorAreaSqm != null && (!Number.isSafeInteger(offer.floorAreaSqm) ||
          offer.floorAreaSqm <= 0 || offer.floorAreaSqm > 1000)))
      return { ok:false, reason:"INVALID_HOUSING_REFERENCE" };
  }
  if (offer.electricityProfileId) {
    let electricity;
    try { electricity = window.CivicationNokBudget?.getElectricityProfile?.(
      nok.config, offer.electricityProfileId); } catch {}
    if (!electricity || electricity.id !== offer.electricityProfileId)
      return { ok: false, reason: "ELECTRICITY_PRICE_NOT_MAPPED" };
  }
  if (nok.housing?.districtId === districtId && nok.housing?.offerId === offer.id) return { ok: true, skipped: true };
  const date = window.CivicationCalendar?.getGameDate?.();
  if (!date || typeof nok.activatedDateISO !== "string" || date < nok.activatedDateISO) return { ok: false, reason: "INVALID_NOK_CALENDAR" };
  const sequence = Number(nok.housingSequence || 0) + 1;
  if (!Number.isSafeInteger(sequence) || sequence < 1) return { ok: false, reason: "INVALID_HOUSING_SEQUENCE" };
  const contractId = "rent:" + offer.id + ":" + sequence;
  if ((nok.recurringBills != null && !Array.isArray(nok.recurringBills))
      || (nok.invoices != null && !Array.isArray(nok.invoices))) return { ok: false, reason: "INVALID_HOUSING_STATE" };
  const contracts = /** @type {CiviEconomyRecord[]} */ (Array.isArray(nok.recurringBills) ? nok.recurringBills : []);
  if (contracts.some(c => !c || typeof c !== "object")) return { ok: false, reason: "INVALID_HOUSING_STATE" };
  if (contracts.some(c => c.id === contractId)) return { ok: false, reason: "DUPLICATE_HOUSING_CONTRACT" };
  const previousId = nok.housing?.contractId;
  const invoices = /** @type {CiviEconomyRecord[]} */ (Array.isArray(nok.invoices) ? nok.invoices : []);
  if (invoices.some(i => !i || typeof i !== "object")) return { ok: false, reason: "INVALID_HOUSING_STATE" };
  owner.updateWallet({ ...wallet, nok_v1: { ...nok, housingSequence: sequence,
    housing: { districtId, offerId: offer.id, contractId, acceptedDateISO: date,
      ...(offer.roomCount ? { roomCount: offer.roomCount } : {}),
      ...(offer.referenceAreaId ? { referenceAreaId: offer.referenceAreaId,
        referenceYear: offer.referenceYear } : {}),
      ...(offer.electricityProfileId ? { electricityProfileId: offer.electricityProfileId } : {}) },
    recurringBills: [...contracts.map(c => c.id === previousId
      ? { ...c, endsOnISO: c.endsOnISO && c.endsOnISO < date ? c.endsOnISO : date } : c),
      { id: contractId, sourceId: offer.sourceId, districtId, amountNok: offer.monthlyRentNok, firstDueDateISO: date }],
    invoices: invoices.map(i => i.contractId === previousId && i.status === "pending" && i.dueDateISO >= date
      ? { ...i, status: "cancelled", cancellationReason: "housing_changed" } : i) } });
  return { ok: true, contractId };
}

// A prepaid ticket is a purchase, never a calendar-month bill or automatic renewal.
/** @param {CiviEconomyWallet} [wallet] @returns {CiviEconomyRecord} */
function getNokTransportStatus(wallet = window.CivicationState?.getWallet?.()) {
  const nok = wallet?.nok_v1;
  if (nok?.active !== true || nok.version !== 1) return { ok: false, reason: "NOK_NOT_ACTIVE" };
  const offer = nok.config?.budget?.transport;
  if (!offer || typeof offer.id !== "string" || !offer.id.trim()
      || typeof offer.source !== "string" || !offer.source.trim()
      || offer.periodDays !== 30 || offer.purchaseMode !== "optional_prepaid_no_auto_renewal"
      || typeof offer.priceNok !== "number" || !Number.isFinite(offer.priceNok) || offer.priceNok <= 0
      || !Number.isSafeInteger(Math.round(offer.priceNok * 100))
      || Math.abs(offer.priceNok * 100 - Math.round(offer.priceNok * 100)) > 0.000001)
    return { ok: false, reason: "TRANSPORT_PRICE_NOT_MAPPED" };
  const calendar = window.CivicationCalendar;
  const clock = calendar?.getClock?.();
  if (!Number.isSafeInteger(nok.startedDayIndex) || nok.startedDayIndex < 1
      || !Number.isSafeInteger(clock?.dayIndex) || clock.dayIndex < nok.startedDayIndex
      || !Number.isSafeInteger(clock.currentMinutes) || clock.currentMinutes < 0 || clock.currentMinutes >= 1440)
    return { ok: false, reason: "INVALID_NOK_CALENDAR" };
  const now = clock.dayIndex * 1440 + clock.currentMinutes;
  if (!Number.isSafeInteger(now + 30 * 1440) || !calendar.getGameDate(clock.dayIndex + 30))
    return { ok: false, reason: "INVALID_NOK_CALENDAR" };
  const passes = nok.transportPasses || [];
  if (!Array.isArray(passes) || passes.some(p => !p || typeof p.id !== "string"
      || !Number.isSafeInteger(p.startsAtGameMinute) || !Number.isSafeInteger(p.expiresAtGameMinute)
      || p.expiresAtGameMinute - p.startsAtGameMinute !== 30 * 1440)
      || new Set(passes.map(p => p.id)).size !== passes.length)
    return { ok: false, reason: "INVALID_TRANSPORT_HISTORY" };
  const current = passes.filter(p => p.expiresAtGameMinute > now);
  if (current.length > 1 || current.some(p => p.startsAtGameMinute > now))
    return { ok: false, reason: "INVALID_TRANSPORT_HISTORY" };
  return { ok: true, offer, current: current[0] || null, now,
    validUntilDateISO: current[0] ? calendar.getGameDate(Math.floor(current[0].expiresAtGameMinute / 1440)) : null,
    validUntilTime: current[0] ? calendar.minutesToLabel(current[0].expiresAtGameMinute % 1440) : null };
}

/** @returns {CiviEconomyRecord} */
function purchaseNokTransportPass() {
  const owner = window.CivicationState;
  const wallet = owner?.getWallet?.();
  const status = getNokTransportStatus(wallet);
  if (!status.ok) return status;
  if (status.current) return { ok: true, skipped: true, reason: "TRANSPORT_PASS_ACTIVE" };
  const balance = wallet.balance;
  const cents = Math.round(balance * 100);
  const priceCents = Math.round(status.offer.priceNok * 100);
  if (typeof balance !== "number" || !Number.isFinite(balance) || !Number.isSafeInteger(cents)
      || Math.abs(balance * 100 - cents) > 0.000001) return { ok: false, reason: "INVALID_OPENING_BALANCE" };
  if (cents < priceCents) return { ok: false, reason: "NOT_ENOUGH_PC" };
  const nok = wallet.nok_v1;
  const passes = nok.transportPasses || [];
  const id = "transport:" + status.offer.id + ":" + status.now;
  if (passes.some(p => p.id === id)) return { ok: false, reason: "DUPLICATE_TRANSPORT_PURCHASE" };
  const pass = { id, offerId: status.offer.id, sourceId: status.offer.source,
    amountNok: status.offer.priceNok, startsAtGameMinute: status.now,
    expiresAtGameMinute: status.now + status.offer.periodDays * 1440 };
  owner.updateWallet({ ...wallet, balance: (cents - priceCents) / 100,
    nok_v1: { ...nok, transportPasses: [...passes, pass] } });
  return { ok: true, pass, balance: (cents - priceCents) / 100 };
}

window.CivicationEconomyEngine = {
  getNokTransportStatus,
  purchaseNokTransportPass,
  acceptNokHousing,
  migrateNokEconomy,
  payNokInvoice,
  // Explicit scenario preview. A selected budget job is not an actual job,
  // nor permission to pay salary or support into the player's wallet.
  /** @param {CiviEconomyRecord} config @param {CiviEconomyRecord} scenario */
  getNokBudgetPreview(config, scenario = {}) {
    const calculator = /** @type {any} */ (window).CivicationNokBudget;
    if (!calculator?.preview) return null;
    const result = calculator.preview(config, scenario);
    const wallet = window.CivicationState?.getWallet?.();
    return { ...result, mode: "scenario_preview", activated: false,
      actualBalance: typeof wallet?.balance === "number" && Number.isFinite(wallet.balance)
        ? wallet.balance : null,
      gameMonth: window.CivicationCalendar?.getMonthPeriod?.() || null };
  },
  tickWeekly: tickPCIncomeWeekly,
  recordCompletedDay: recordCompletedGameDay,
  getEconomySnapshot
};

window.HG_CiviEconomySnapshot = getEconomySnapshot;

})();

