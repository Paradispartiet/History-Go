// Private weekly meal planning for Civication. Not a second day/scene engine.
// The recipes below are illustrative player choices, NOT verified store stock or prices.
(function () {
  "use strict";

  const KEY = "hg_civi_meal_plans_v1";
  const VERSION = 1;
  const DAYS = ["Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag", "Søndag"];
  const MEALS = {
    breakfast: { label: "Frokost", from: 6 * 60, to: 10 * 60 },
    lunch: { label: "Lunsj", from: 11 * 60, to: 14 * 60 },
    dinner: { label: "Middag", from: 16 * 60, to: 20 * 60 },
    supper: { label: "Kveldsmat", from: 20 * 60, to: 23 * 60 }
  };

  // Ingredients are quantities PER PERSON in the stated units. Nothing in this
  // editorial example catalog claims a retailer carries an item.
  const RECIPES = {
    oats: { name: "Havregrøt med banan", meals: ["breakfast", "supper"], ingredients: [["havregryn", "Havregryn", 70, "g"], ["melk", "Melk", 200, "ml"], ["banan", "Banan", 1, "stk"]] },
    bread: { name: "Brødskiver med ost", meals: ["breakfast", "lunch", "supper"], ingredients: [["brod", "Brød", 100, "g"], ["ost", "Ost", 40, "g"]] },
    yogurt: { name: "Yoghurt med frukt", meals: ["breakfast", "supper"], ingredients: [["yoghurt", "Yoghurt", 150, "g"], ["eple", "Eple", 1, "stk"]] },
    eggs: { name: "Egg og knekkebrød", meals: ["breakfast", "lunch", "supper"], ingredients: [["egg", "Egg", 2, "stk"], ["knekkebrod", "Knekkebrød", 40, "g"]] },
    wraps: { name: "Wrap med bønner og salat", meals: ["lunch", "dinner"], ingredients: [["tortilla", "Tortilla", 1, "stk"], ["bonner", "Bønner", 120, "g"], ["salat", "Salat", 50, "g"]] },
    salad: { name: "Grønnsakssalat med kikerter", meals: ["lunch", "dinner"], ingredients: [["kikerter", "Kikerter", 120, "g"], ["salat", "Salat", 100, "g"], ["tomat", "Tomat", 100, "g"]] },
    soup: { name: "Linsesuppe", meals: ["lunch", "dinner"], ingredients: [["linser", "Linser, tørre", 80, "g"], ["gulrot", "Gulrot", 100, "g"], ["buljong", "Buljong", 250, "ml"]] },
    pasta: { name: "Pasta med tomatsaus", meals: ["dinner"], ingredients: [["pasta", "Pasta, tørr", 100, "g"], ["tomat", "Tomat", 150, "g"], ["lok", "Løk", 60, "g"]] },
    wok: { name: "Grønnsakswok med ris", meals: ["dinner"], ingredients: [["ris", "Ris, tørr", 90, "g"], ["wokgront", "Wokgrønnsaker", 200, "g"], ["soyasaus", "Soyasaus", 20, "ml"]] },
    salmon: { name: "Laks med poteter", meals: ["dinner"], ingredients: [["laks", "Laks", 150, "g"], ["potet", "Potet", 200, "g"], ["brokkoli", "Brokkoli", 120, "g"]] },
    chicken: { name: "Kyllinggryte med ris", meals: ["dinner"], ingredients: [["kylling", "Kylling", 150, "g"], ["ris", "Ris, tørr", 90, "g"], ["gulrot", "Gulrot", 100, "g"]] },
    taco: { name: "Taco med bønner", meals: ["dinner"], ingredients: [["tortilla", "Tortilla", 2, "stk"], ["bonner", "Bønner", 130, "g"], ["tomat", "Tomat", 100, "g"], ["salat", "Salat", 50, "g"]] },
    pizza: { name: "Hjemmelaget grønnsakspizza", meals: ["dinner"], ingredients: [["pizzabunn", "Pizzabunn", 0.5, "stk"], ["ost", "Ost", 80, "g"], ["tomat", "Tomat", 100, "g"], ["paprika", "Paprika", 80, "g"]] },
    omelet: { name: "Omelett og salat", meals: ["lunch", "dinner", "supper"], ingredients: [["egg", "Egg", 2, "stk"], ["ost", "Ost", 30, "g"], ["salat", "Salat", 50, "g"]] },
    fruit: { name: "Frukt og knekkebrød", meals: ["supper"], ingredients: [["eple", "Eple", 1, "stk"], ["knekkebrod", "Knekkebrød", 40, "g"]] }
  };

  // A template is a complete seven-day set of choices; it is applied only by
  // explicit user action and can be freely edited afterwards.
  const TEMPLATES = {
    varied: {
      label: "Variert uke",
      breakfast: ["oats", "bread", "yogurt", "oats", "eggs", "bread", "yogurt"],
      lunch: ["wraps", "salad", "soup", "bread", "wraps", "omelet", "salad"],
      dinner: ["pasta", "wok", "salmon", "chicken", "pizza", "taco", "soup"],
      supper: ["fruit", "yogurt", "bread", "fruit", "eggs", "yogurt", "omelet"]
    },
    green: {
      label: "Grønn uke",
      breakfast: ["oats", "yogurt", "oats", "bread", "oats", "yogurt", "oats"],
      lunch: ["salad", "soup", "wraps", "salad", "soup", "wraps", "salad"],
      dinner: ["wok", "pasta", "soup", "taco", "pizza", "salad", "wok"],
      supper: ["fruit", "bread", "yogurt", "fruit", "bread", "fruit", "yogurt"]
    }
  };

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function gameDayIndex() {
    const index = Number(window.CivicationCalendar?.getClock?.()?.dayIndex);
    return Number.isSafeInteger(index) && index > 0 ? index : 1;
  }
  function getWeekKey(dayIndex = gameDayIndex()) {
    const index = Number(dayIndex);
    if (!Number.isSafeInteger(index) || index < 1) throw new Error("Invalid game day");
    return "game-week-" + String(Math.floor((index - 1) / 7) + 1).padStart(6, "0");
  }
  function weekKey(raw) {
    const result = raw == null ? getWeekKey() : String(raw);
    if (!/^game-week-[0-9]{6}$/.test(result) || result.endsWith("000000")) throw new Error("Invalid game week");
    return result;
  }
  function readStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(KEY) || "{}");
      return parsed && parsed.version === VERSION && parsed.weeks && typeof parsed.weeks === "object" && !Array.isArray(parsed.weeks)
        ? parsed : { version: VERSION, weeks: {} };
    } catch {
      return { version: VERSION, weeks: {} };
    }
  }
  const nokRuntime = /** @type {any} */ (window);
  function nokActive() {
    return nokRuntime.CivicationState?.getWallet?.()?.nok_v1?.active === true;
  }
  function assertLegacyEditor() {
    if (nokActive()) throw new Error("Use the dated NOK meal planner to edit home meals");
  }
  function makeWeek(key) { return { weekKey: key, people: 2, meals: {}, restaurantMeals: {}, restaurantBudgetNok: null }; }
  // The Shop owns dated home-cooked meals in NOK mode. This local private
  // store owns Fysen restaurant plans and weekly restaurant budgets.
  function nokWeek(key) {
    const stored = readStore().weeks[key];
    const overlay = stored && stored.weekKey === key && typeof stored.meals === "object"
      && !Array.isArray(stored.meals) ? clone(stored) : makeWeek(key);
    const output = { ...overlay, meals: {}, people:1 };
    const plan = nokRuntime.HG_CiviShop?.getNokMealWeek?.();
    const first = (Number(key.slice(-6)) - 1) * 7 + 1;
    if (!plan?.ok || !Array.isArray(plan.entries)) return output;
    for (let day = 0; day < 7; day++) {
      const date = window.CivicationCalendar?.getGameDate?.(first + day);
      for (const entry of plan.entries.filter(e => e.date === date)) {
        // Never present the same meal as both home-cooked and restaurant.
        if (output.restaurantMeals?.[day]?.[entry.slot]) continue;
        if (!output.meals[day]) output.meals[day] = {};
        output.meals[day][entry.slot] = entry.mealId;
      }
    }
    return output;
  }
  function getWeek(rawKey) {
    const key = weekKey(rawKey);
    if (nokActive()) return nokWeek(key);
    const stored = readStore().weeks[key];
    return stored && stored.weekKey === key && typeof stored.meals === "object" && !Array.isArray(stored.meals)
      ? clone(stored) : makeWeek(key);
  }
  function saveWeek(value) {
    const store = readStore();
    store.weeks[value.weekKey] = clone(value);
    localStorage.setItem(KEY, JSON.stringify(store));
    return clone(value);
  }
  function validDay(index) { return Number.isInteger(index) && index >= 0 && index < 7; }
  function validMeal(meal) { return Object.prototype.hasOwnProperty.call(MEALS, meal); }
  function validateSlot(day, meal, recipeId) {
    if (!validDay(day) || !validMeal(meal)) throw new Error("Invalid meal slot");
    if (recipeId !== null && (!Object.prototype.hasOwnProperty.call(RECIPES, recipeId) || !RECIPES[recipeId].meals.includes(meal))) {
      throw new Error("Recipe cannot be selected for meal");
    }
  }
  function setMeal(day, meal, recipeId, rawKey) {
    assertLegacyEditor();
    validateSlot(day, meal, recipeId);
    const week = getWeek(rawKey);
    if (!week.meals[day]) week.meals[day] = {};
    if (recipeId === null) delete week.meals[day][meal];
    else week.meals[day][meal] = recipeId;
    if (week.restaurantMeals?.[day]) delete week.restaurantMeals[day][meal];
    return saveWeek(week);
  }
  function setPeople(people, rawKey) {
    assertLegacyEditor();
    if (!Number.isSafeInteger(people) || people < 1 || people > 12) throw new Error("Invalid household size");
    const week = getWeek(rawKey);
    week.people = people;
    return saveWeek(week);
  }
  function applyTemplate(templateId, rawKey) {
    assertLegacyEditor();
    const template = TEMPLATES[templateId];
    if (!template) throw new Error("Unknown template");
    const week = getWeek(rawKey);
    const meals = {};
    for (let day = 0; day < 7; day++) {
      meals[day] = {};
      for (const meal of Object.keys(MEALS)) {
        const recipeId = template[meal][day];
        validateSlot(day, meal, recipeId);
        meals[day][meal] = recipeId;
      }
    }
    week.meals = meals;
    week.restaurantMeals = {};
    return saveWeek(week);
  }
  // Planning only: public Fysen restaurant prices are NOK øre per serving.
  // Never debit PC, simulate eating, contact a restaurant or create AHA records.
  function setRestaurantBudgetNok(amount, rawKey) {
    if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0 || amount > 100000)) {
      throw new Error("Invalid weekly restaurant budget");
    }
    const week = getWeek(rawKey);
    week.restaurantBudgetNok = amount;
    return saveWeek(week);
  }
  function setRestaurantMeal(day, meal, place, rawKey) {
    if (!validDay(day) || !validMeal(meal)) throw new Error("Invalid restaurant meal slot");
    const week = getWeek(rawKey);
    if (!week.restaurantMeals || typeof week.restaurantMeals !== "object") week.restaurantMeals = {};
    if (place === null) {
      if (week.restaurantMeals[day]) delete week.restaurantMeals[day][meal];
      return saveWeek(week);
    }
    if (!place || typeof place !== "object" ||
        typeof place.restaurantId !== "string" || !place.restaurantId.trim() ||
        place.restaurantId.length > 150 ||
        typeof place.name !== "string" || !place.name.trim() || place.name.length > 200 ||
        typeof place.dishName !== "string" || !place.dishName.trim() || place.dishName.length > 300 ||
        !Number.isSafeInteger(place.portions) || place.portions < 1 || place.portions > 12 ||
        (place.priceMinor !== null && place.priceMinor !== undefined &&
          (!Number.isSafeInteger(place.priceMinor) || place.priceMinor < 0 || place.priceMinor > 5000000)) ||
        (place.priceKind !== undefined && !["exact", "from", "multiple", "unspecified"].includes(place.priceKind))) {
      throw new Error("Invalid restaurant meal");
    }
    // A restaurant replaces the pending home-cooked meal at this exact slot.
    // The NOK Shop owns the dated grocery plan, so update it through its owner
    // before saving the private restaurant overlay. No purchase or balance write.
    if (nokActive()) {
      const first = (Number(week.weekKey.slice(-6)) - 1) * 7 + 1;
      const date = window.CivicationCalendar?.getGameDate?.(first + day);
      const today = window.CivicationCalendar?.getGameDate?.();
      if (typeof date !== "string" || typeof today !== "string" || date < today)
        throw new Error("Cannot schedule a restaurant meal in the past");
      const shopping = nokRuntime.CivicationState?.getWallet?.()?.nok_v1?.shopping;
      if (Array.isArray(shopping?.consumptions) &&
          shopping.consumptions.some(item => item?.planEntryKey === date + ":" + meal))
        throw new Error("This home meal has already been eaten");
      const storePlan = shopping?.mealPlan;
      if (storePlan?.version === 1) throw new Error("Convert legacy NOK meal plan before selecting restaurant");
      if (storePlan?.version === 2) {
        const weekPlan = nokRuntime.HG_CiviShop?.getNokMealWeek?.();
        if (!weekPlan?.ok) throw new Error("Invalid dated NOK meal plan");
        const sameWeek = weekPlan.dates?.includes(date);
        if (sameWeek && weekPlan.entries.some(entry => entry.date === date && entry.slot === meal)) {
          const remaining = weekPlan.entries.filter(entry => entry.date !== date || entry.slot !== meal);
          const saved = nokRuntime.HG_CiviShop?.saveNokMealWeek?.(weekPlan.startDate, remaining);
          if (!saved?.ok) throw new Error("Unable to remove home meal from NOK grocery plan");
        }
      }
    }
    if (!week.restaurantMeals[day]) week.restaurantMeals[day] = {};
    week.restaurantMeals[day][meal] = {
      restaurantId: place.restaurantId,
      name: place.name.trim(),
      dishName: place.dishName.trim(),
      portions: place.portions,
      priceMinor: place.priceMinor ?? null,
      priceKind: place.priceKind || "unspecified"
    };
    if (week.meals[day]) delete week.meals[day][meal];
    return saveWeek(week);
  }
  function getRestaurantSummary(rawKey) {
    const week = getWeek(rawKey);
    const budget = Number.isSafeInteger(week.restaurantBudgetNok) &&
      week.restaurantBudgetNok >= 0 && week.restaurantBudgetNok <= 100000
      ? week.restaurantBudgetNok : null;
    const entries = [];
    let pricedTotalMinor = 0;
    let unpriced = 0;
    let fromMeals = 0;
    let unspecifiedPriceKindMeals = 0;
    for (let day = 0; day < 7; day++) {
      for (const meal of Object.keys(MEALS)) {
        const item = week.restaurantMeals?.[day]?.[meal];
        if (!item || typeof item.name !== "string" || typeof item.dishName !== "string" ||
            !Number.isSafeInteger(item.portions) || item.portions < 1 || item.portions > 12) continue;
        const priceMinor = Number.isSafeInteger(item.priceMinor) &&
          item.priceMinor >= 0 && item.priceMinor <= 5000000 ? item.priceMinor : null;
        const priceKind = ["exact", "from", "multiple"].includes(item.priceKind)
          ? item.priceKind : "unspecified"; // Legacy plans did not retain the quote kind.
        if (priceMinor === null) unpriced++;
        else {
          pricedTotalMinor += priceMinor * item.portions;
          if (priceKind === "from" || priceKind === "multiple") fromMeals++;
          if (priceKind === "unspecified") unspecifiedPriceKindMeals++;
        }
        entries.push({
          day, meal, name:item.name, dishName:item.dishName,
          portions:item.portions, priceMinor, priceKind
        });
      }
    }
    const budgetMinor = budget === null ? null : budget * 100;
    return {
      currency:"NOK", budgetNok:budget, budgetMinor,
      plannedMinor:pricedTotalMinor, unpricedMeals:unpriced, fromMeals, unspecifiedPriceKindMeals,
      remainingMinor:budgetMinor === null ? null : budgetMinor - pricedTotalMinor,
      meals:entries
    };
  }

  // An explicit game purchase is the ONLY path from a restaurant plan to the
  // canonical NOK wallet. No booking, payment to a real restaurant or API call.
  function purchaseRestaurantMeal(day, meal, requestId, rawKey) {
    if (!validDay(day) || !validMeal(meal)) return { ok:false, reason:"INVALID_SLOT" };
    if (typeof requestId !== "string" || !/^[a-zA-Z0-9:_-]{8,120}$/.test(requestId))
      return { ok:false, reason:"INVALID_REQUEST_ID" };
    let wallet;
    try { wallet = window.CivicationState?.getWallet?.(); } catch {}
    if (wallet?.nok_v1?.active !== true || wallet.nok_v1.version !== 1 ||
        typeof window.CivicationState?.updateWallet !== "function")
      return { ok:false, reason:"NOK_NOT_ACTIVE" };
    const index = Number(window.CivicationCalendar?.getClock?.()?.dayIndex);
    if (!Number.isSafeInteger(index) || index < 1) return { ok:false, reason:"INVALID_GAME_DAY" };
    const currentWeek = getWeekKey(index);
    const requestedWeek = rawKey == null ? currentWeek : weekKey(rawKey);
    if (requestedWeek !== currentWeek || day !== (index - 1) % 7)
      return { ok:false, reason:"NOT_CURRENT_MEAL_DAY" };
    const place = getWeek(currentWeek).restaurantMeals?.[day]?.[meal];
    if (!place || place.priceKind !== "exact" ||
        !Number.isSafeInteger(place.priceMinor) || place.priceMinor <= 0 ||
        place.priceMinor > 5000000 || !Number.isSafeInteger(place.portions) ||
        place.portions < 1 || place.portions > 12)
      return { ok:false, reason:"EXACT_PRICE_REQUIRED" };
    const receipts = wallet.nok_v1.restaurantPurchases ?? [];
    if (!Array.isArray(receipts) || receipts.some(row => !row || typeof row !== "object" ||
        typeof row.requestId !== "string" || typeof row.weekKey !== "string" ||
        !validDay(row.day) || !validMeal(row.meal) ||
        !Number.isSafeInteger(row.amountMinor) || row.amountMinor < 0) ||
        new Set(receipts.map(row => row.requestId)).size !== receipts.length)
      return { ok:false, reason:"INVALID_PURCHASE_HISTORY" };
    const slot = receipts.find(row =>
      row.weekKey === currentWeek && row.day === day && row.meal === meal);
    if (slot) return slot.requestId === requestId
      ? { ok:true, applied:false, reason:"ALREADY_PURCHASED", receipt:clone(slot) }
      : { ok:false, reason:"MEAL_ALREADY_PURCHASED" };
    if (receipts.some(row => row.requestId === requestId))
      return { ok:false, reason:"REQUEST_ID_CONFLICT" };
    const amountMinor = place.priceMinor * place.portions;
    const balance = wallet.balance;
    const balanceMinor = typeof balance === "number" && Number.isFinite(balance)
      ? Math.round(balance * 100) : null;
    if (balanceMinor === null || !Number.isSafeInteger(balanceMinor) ||
        Math.abs(balance * 100 - balanceMinor) > 0.000001)
      return { ok:false, reason:"INVALID_NOK_BALANCE" };
    if (amountMinor > balanceMinor) return { ok:false, reason:"INSUFFICIENT_FUNDS" };
    const date = window.CivicationCalendar?.getGameDate?.(index);
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
      return { ok:false, reason:"INVALID_GAME_DATE" };
    const receipt = {
      requestId, weekKey:currentWeek, day, meal,
      restaurantId:place.restaurantId, dishName:place.dishName,
      portions:place.portions, amountMinor, gameDateISO:date
    };
    try {
      window.CivicationState.updateWallet({
        ...wallet, balance:(balanceMinor - amountMinor) / 100,
        nok_v1:{ ...wallet.nok_v1,
          restaurantPurchases:receipts.concat(receipt) }
      });
    } catch { return { ok:false, reason:"WALLET_WRITE_FAILED" }; }
    return { ok:true, applied:true, receipt:clone(receipt) };
  }

  // Read-only finance bridge. Existing PC balances MUST NOT be displayed as NOK.
  // The NOK runtime, when activated, keeps the same canonical wallet and 1 PC = 1 NOK.
  // A forecast is never a charge, reservation, or proof of available funds at checkout.
  function getRestaurantFinanceSnapshot(rawKey) {
    const restaurant = getRestaurantSummary(rawKey);
    let wallet = null;
    try { wallet = window.CivicationState?.getWallet?.() || null; } catch {}
    const nokActive = wallet?.nok_v1?.active === true && wallet.nok_v1.version === 1;
    const receipts = nokActive && Array.isArray(wallet.nok_v1.restaurantPurchases)
      ? wallet.nok_v1.restaurantPurchases : [];
    const purchased = receipts.filter(row =>
      row && row.weekKey === weekKey(rawKey) && validDay(row.day) &&
      validMeal(row.meal) && Number.isSafeInteger(row.amountMinor) &&
      row.amountMinor >= 0);
    const purchasedSlots = purchased.map(row => row.day + ":" + row.meal);
    const paidSlots = new Set(purchasedSlots);
    const unpaidPlannedMinor = restaurant.meals.reduce((sum, entry) =>
      paidSlots.has(entry.day + ":" + entry.meal) || entry.priceMinor === null
        ? sum : sum + entry.priceMinor * entry.portions, 0);
    const dining = nokActive ? settledDiningReceipts(wallet) : [];
    const diningMinor = Array.isArray(dining) ? dining.filter(r=>r.weekKey===weekKey(rawKey))
      .reduce((sum,r)=>sum+r.amountMinor,0) : null;
    const purchasedMinor = purchased.reduce((sum, row) => sum + row.amountMinor, 0);
    const rawBalance = nokActive ? wallet.balance : null;
    const rounded = typeof rawBalance === "number" && Number.isFinite(rawBalance)
      ? Math.round(rawBalance * 100) : null;
    const balanceMinor = rounded !== null && Number.isSafeInteger(rounded) &&
      Math.abs(rawBalance * 100 - rounded) < 0.000001 ? rounded : null;
    return {
      ...restaurant,
      nokActive,
      balanceMinor,
      afterKnownPlansMinor: balanceMinor === null ? null : balanceMinor - unpaidPlannedMinor,
      unpaidPlannedMinor, purchasedMinor, purchasedSlots, diningPurchasedMinor:diningMinor,
      remainingMinor:restaurant.remainingMinor===null||diningMinor===null?null:restaurant.remainingMinor-diningMinor,
      hasUncertainPrices: diningMinor===null || restaurant.unpricedMeals > 0 || restaurant.fromMeals > 0 ||
        restaurant.unspecifiedPriceKindMeals > 0,
      // This projection does not edit balance or create any payment history.
    };
  }

  function getRecipes(meal) {
    if (!validMeal(meal)) throw new Error("Invalid meal type");
    return Object.entries(RECIPES).filter(([, value]) => value.meals.includes(meal))
      .map(([id, value]) => ({ id, name: value.name }));
  }
  function getShoppingList(rawKey, pantry = {}) {
    const week = getWeek(rawKey);
    if (nokActive()) {
      const servings = {};
      for (const chosen of Object.values(week.meals))
        for (const id of Object.values(chosen)) servings[id] = (servings[id] || 0) + 1;
      const preview = nokRuntime.HG_CiviShop?.previewNokMealPlan?.(servings);
      return preview?.ok ? preview.ingredients.filter(i => i.missing > 0).map(i => ({
        id:i.productId, name:i.title, unit:i.baseUnit, required:i.required, quantity:i.missing
      })) : [];
    }
    const people = Number.isSafeInteger(week.people) && week.people >= 1 && week.people <= 12 ? week.people : 2;
    const totals = new Map();
    for (let day = 0; day < 7; day++) {
      for (const meal of Object.keys(MEALS)) {
        const id = week.meals[day]?.[meal];
        if (!Object.prototype.hasOwnProperty.call(RECIPES, id || "")) continue;
        if (!RECIPES[id].meals.includes(meal)) continue;
        for (const [ingredientId, name, amount, unit] of RECIPES[id].ingredients) {
          const key = ingredientId + ":" + unit;
          const row = totals.get(key) || { id: ingredientId, name, unit, required: 0 };
          row.required += amount * people;
          totals.set(key, row);
        }
      }
    }
    return [...totals.values()].map(row => {
      const available = Number(pantry[row.id]);
      const atHome = Number.isFinite(available) && available > 0 ? available : 0;
      return { ...row, quantity: Math.max(0, Math.round((row.required - atHome) * 100) / 100) };
    }).filter(row => row.quantity > 0).sort((a, b) => a.name.localeCompare(b.name, "no"));
  }
  // Ingredient IDs for the player's actual planned meals on one game day.
  // No retailer, inventory or real price is inferred from recipe ingredients.
  function getIngredientIdsByMeal(dayIndex = gameDayIndex()) {
    if (!Number.isSafeInteger(dayIndex) || dayIndex < 1) throw new Error("Invalid game day");
    const day = (dayIndex - 1) % 7;
    const chosen = getWeek(getWeekKey(dayIndex)).meals[day] || {};
    const output = {};
    for (const meal of Object.keys(MEALS)) {
      const recipeId = chosen[meal];
      if (nokActive()) {
        const preview = nokRuntime.HG_CiviShop?.getNokMealPreview?.(recipeId);
        if (preview?.ok) output[meal] = preview.ingredients.map(i => i.productId);
        continue;
      }
      if (!Object.prototype.hasOwnProperty.call(RECIPES, recipeId || "")) continue;
      if (!RECIPES[recipeId].meals.includes(meal)) continue;
      output[meal] = [...new Set(RECIPES[recipeId].ingredients.map(item => item[0]))];
    }
    return output;
  }
  /** @param {{ dayIndex?: number, currentMinutes?: number, recentlyAte?: boolean }} [options] */
  function suggestionForTime({ dayIndex = gameDayIndex(), currentMinutes, recentlyAte = false } = {}) {
    if (recentlyAte || typeof currentMinutes !== "number" || !Number.isInteger(currentMinutes) || currentMinutes < 0 || currentMinutes >= 1440) return null;
    if (!Number.isSafeInteger(dayIndex) || dayIndex < 1) return null;
    const meal = Object.keys(MEALS).find(key => currentMinutes >= MEALS[key].from && currentMinutes < MEALS[key].to);
    if (!meal) return null;
    const day = (dayIndex - 1) % 7;
    const week = getWeek(getWeekKey(dayIndex));
    const id = week.meals[day]?.[meal];
    if (nokActive()) {
      const preview = nokRuntime.HG_CiviShop?.getNokMealPreview?.(id);
      return preview?.ok ? { dayIndex, meal, mealLabel: MEALS[meal].label,
        recipeId:id, name:preview.title, source:"user_week_plan", verifiedStoreAvailability:false } : null;
    }
    if (!Object.prototype.hasOwnProperty.call(RECIPES, id || "") || !RECIPES[id].meals.includes(meal)) return null;
    return { dayIndex, meal, mealLabel: MEALS[meal].label, recipeId: id, name: RECIPES[id].name, source: "user_week_plan", verifiedStoreAvailability: false };
  }

  // Context for a meal choice in the current game day. This is a
  // projection of the player's existing plan, never a meal or purchase.
  function getCurrentMealContext(meal) {
    const clock = window.CivicationCalendar?.getClock?.();
    const dayIndex = clock?.dayIndex;
    const minutes = clock?.currentMinutes;
    if (!validMeal(meal) || !Number.isSafeInteger(dayIndex) || dayIndex < 1
      || !Number.isInteger(minutes) || minutes < MEALS[meal].from || minutes >= MEALS[meal].to) return null;
    const day = (dayIndex - 1) % 7;
    const finance = getRestaurantFinanceSnapshot(getWeekKey(dayIndex));
    const restaurant = finance.meals.find(entry => entry.day === day && entry.meal === meal);
    if (restaurant) {
      const paid = finance.purchasedSlots.includes(day + ":" + meal);
      const totalMinor = restaurant.priceMinor === null ? null : restaurant.priceMinor * restaurant.portions;
      return { meal, mealLabel: MEALS[meal].label, kind: "restaurant",
        name: restaurant.dishName, restaurantName: restaurant.name, totalMinor,
        priceKind: restaurant.priceKind, paid, nokActive: finance.nokActive,
        balanceMinor: finance.balanceMinor, remainingMinor: finance.remainingMinor,
        insufficientFunds: !paid && finance.nokActive && finance.balanceMinor !== null
          && totalMinor !== null && totalMinor > finance.balanceMinor
          && ["exact", "from", "multiple"].includes(restaurant.priceKind) };
    }
    const home = suggestionForTime({ dayIndex, currentMinutes: minutes });
    return home?.meal === meal
      ? { meal, mealLabel: MEALS[meal].label, kind: "home", name: home.name }
      : { meal, mealLabel: MEALS[meal].label, kind: "unplanned" };
  }

  // Read-only budget estimate for one serving on a specific public menu.
  // A quote is NOT a place mapping, payment, reservation or confirmed stock.
  // Curated identity crosswalk: Fysen catalog slug is distinct from its
  // database id. The building and restaurant may use different addresses.
  // Sources: Fysen docs/oslo-restaurant-master-2026-10-13.csv
  // (blob d07119f7455d204a2239a267aa214dd5be27b1ee);
  // HG data/places/naeringsliv/oslo/places_naeringsliv_oslo_oppdag_kvadraturen_batch_02/cafe_engebret.json
  // (blob 2d6686584ae825991211be239257027e0667f4d7).
  const FYSEN_PLACE_LINKS = Object.freeze({
    "engebret-cafe-oslo": Object.freeze({
      placeId:"cafe_engebret", placeName:"Café Engebret",
      restaurantAddress:"Bankplassen 1, 0151 Oslo",
      buildingAddress:"Bankplassen 1B, 0151 Oslo",
      latitude:59.9089512,longitude:10.742127100000062,
      menuHosts:Object.freeze(["engebret-cafe.no","www.engebret-cafe.no"])
    }),
    // Fysen master blob d07119f7455d204a2239a267aa214dd5be27b1ee;
    // HG frognerseteren blob 977d2b59346f43e192aa079a36d0ab7e3bac949a.
    // Same building, different concepts: only the Finstua menu is authorized.
    "frognerseteren-finstua-oslo": Object.freeze({
      placeId:"frognerseteren",placeName:"Frognerseteren – Restaurant Finstua",
      restaurantAddress:"Holmenkollveien 200, 0791 Oslo",buildingAddress:"Holmenkollveien 200, 0791 Oslo",
      latitude:59.97754451986929,longitude:10.677378363757521,
      menuHosts:Object.freeze(["frognerseteren.no","www.frognerseteren.no"]),
      menuPaths:Object.freeze(["/restaurant-finstua-meny","/restaurant-finstua-meny/"])
    })
  });
  function hasCuratedDiningPlace(placeId) {
    return typeof placeId==="string"&&Object.values(FYSEN_PLACE_LINKS).some(link=>link.placeId===placeId);
  }
  function matchesDiningPlace(placeId,slug) {
    return typeof slug==="string"&&Object.prototype.hasOwnProperty.call(FYSEN_PLACE_LINKS,slug)
      &&FYSEN_PLACE_LINKS[slug].placeId===placeId;
  }
  function normalizedAddress(value) {
    return typeof value==="string" ? value.toLowerCase().trim().replace(/\s+/g," ").replace(/\s*,\s*/g,",") : "";
  }
  function resolveFysenPlace(restaurant) {
    const slug=restaurant?.slug;
    if(typeof slug!=="string"||!Object.prototype.hasOwnProperty.call(FYSEN_PLACE_LINKS,slug))return null;
    const link=FYSEN_PLACE_LINKS[slug];
    if(restaurant.city!=="Oslo"||typeof restaurant.id!=="string"||!restaurant.id.trim()
      || ![link.restaurantAddress,link.buildingAddress].map(normalizedAddress).includes(normalizedAddress(restaurant.address))
      || !Number.isFinite(restaurant.latitude)||!Number.isFinite(restaurant.longitude)
      || Math.abs(restaurant.latitude)>90||Math.abs(restaurant.longitude)>180)return null;
    const radians=n=>n*Math.PI/180;
    const a=Math.sin(radians(restaurant.latitude-link.latitude)/2)**2
      +Math.cos(radians(link.latitude))*Math.cos(radians(restaurant.latitude))*Math.sin(radians(restaurant.longitude-link.longitude)/2)**2;
    const meters=6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
    if(meters>50)return null;
    return {placeId:link.placeId,placeName:link.placeName,restaurantId:restaurant.id,restaurantSlug:slug,
      restaurantAddress:link.restaurantAddress,buildingAddress:link.buildingAddress,
      source:"curated_fysen_historygo_crosswalk"};
  }
  function previewCafeVisit(row, restaurantId, nowMillis=Date.now()) {
    const r=row?.restaurant, d=row?.dish, m=row?.menu;
    const fail=reason=>({ok:false,reason});
    if(typeof restaurantId!=="string" || !restaurantId.trim() || r?.id!==restaurantId
      || r?.city!=="Oslo" || typeof r.name!=="string" || !r.name.trim()
      || typeof r.address!=="string" || !r.address.trim() || typeof d?.name!=="string" || !d.name.trim())
      return fail("BRANCH_REQUIRED");
    if(!["exact","canonical"].includes(row?.match?.type))return fail("DISH_MATCH_REQUIRED");
    if(d.currency!=="NOK" || d.priceKind!=="exact" || !Number.isSafeInteger(d.priceMinor)
      || d.priceMinor<=0 || d.priceMinor>5000000)return fail("EXACT_PRICE_REQUIRED");
    const seen=Date.parse(m?.observedAt||""),checked=Date.parse(m?.lastCheckedAt||""),until=Date.parse(m?.freshUntil||"");
    let source;
    try {source=new URL(m?.sourceUrl);} catch{return fail("MENU_EVIDENCE_REQUIRED");}
    if(source.protocol!=="https:"||source.username||source.password||!Number.isFinite(nowMillis)
      || ![seen,checked,until].every(Number.isFinite) || seen>checked || checked>nowMillis || until<=nowMillis)
      return fail("MENU_EVIDENCE_REQUIRED");
    const dayIndex=window.CivicationCalendar?.getClock?.()?.dayIndex;
    if(!Number.isSafeInteger(dayIndex)||dayIndex<1)return fail("INVALID_GAME_DAY");
    const finance=getRestaurantFinanceSnapshot(getWeekKey(dayIndex));
    if(!finance.nokActive||finance.balanceMinor===null)return fail("NOK_NOT_ACTIVE");
    const amountMinor=d.priceMinor;
    return {ok:true,restaurantId,restaurantName:r.name,address:r.address,dishName:d.name,amountMinor,
      mapLink:resolveFysenPlace(r),
      menuSourceUrl:source.href,menuCheckedAt:m.lastCheckedAt,menuFreshUntil:m.freshUntil,
      dayIndex,balanceMinor:finance.balanceMinor,afterPurchaseMinor:finance.balanceMinor-amountMinor,
      affordable:amountMinor<=finance.balanceMinor,
      afterKnownPlansAndPurchaseMinor:finance.afterKnownPlansMinor===null?null:finance.afterKnownPlansMinor-amountMinor,
      remainingRestaurantBudgetMinor:finance.remainingMinor===null?null:finance.remainingMinor-amountMinor,
      hasUncertainPlans:finance.hasUncertainPrices,priceOnly:true};
  }

  // Only the curated branch's own menu can authorize an eventual
  // simulated restaurant purchase. Price-only lookups remain more general.
  function validateDiningSelection(row, placeId, nowMillis=Date.now()) {
    const q=previewCafeVisit(row,row?.restaurant?.id,nowMillis);
    if(!q.ok)return q;
    if(!q.mapLink||q.mapLink.placeId!==placeId)return {ok:false,reason:"BRANCH_REQUIRED"};
    const source=new URL(q.menuSourceUrl),link=FYSEN_PLACE_LINKS[q.mapLink.restaurantSlug];
    if(source.port||!link.menuHosts.includes(source.hostname)
      ||(link.menuPaths&&!link.menuPaths.includes(source.pathname)))
      return {ok:false,reason:"DIRECT_MENU_REQUIRED"};
    return q;
  }
  function prepareDiningSelection(row, nowMillis=Date.now()) {
    const q=validateDiningSelection(row,resolveFysenPlace(row?.restaurant)?.placeId,nowMillis);
    if(!q.ok)return q;
    const calendar=window.CivicationCalendar;
    if(typeof calendar?.setClock!=="function")return {ok:false,reason:"CALENDAR_UNAVAILABLE"};
    // Copy only the normalized public fields, never live user/profile data.
    const r=row.restaurant,d=row.dish,m=row.menu;
    const selection={dayIndex:q.dayIndex,placeId:q.mapLink.placeId,row:{
      restaurant:{id:r.id,slug:r.slug,name:r.name,city:r.city,address:r.address,latitude:r.latitude,longitude:r.longitude},
      dish:{name:d.name,priceMinor:d.priceMinor,priceKind:d.priceKind,currency:d.currency},
      menu:{sourceUrl:m.sourceUrl,observedAt:m.observedAt,lastCheckedAt:m.lastCheckedAt,freshUntil:m.freshUntil},
      match:{type:row.match.type}
    }};
    try{calendar.setClock({diningSelection:selection});}catch{return {ok:false,reason:"CALENDAR_WRITE_FAILED"};}
    const stored=calendar.getClock()?.diningSelection;
    if(JSON.stringify(stored)!==JSON.stringify(selection))return {ok:false,reason:"CALENDAR_WRITE_FAILED"};
    return {ok:true,selection,quote:q};
  }
  function getDiningSelection(placeId,nowMillis=Date.now()) {
    const clock=window.CivicationCalendar?.getClock?.();
    const selected=clock?.diningSelection;
    if(selected?.dayIndex!==clock?.dayIndex||selected?.placeId!==placeId)return null;
    const q=validateDiningSelection(selected.row,placeId,nowMillis);
    return q.ok?{...clone(selected),quote:q}:null;
  }
  // One authoritative payment receipt per accepted appointment, distinct
  // from planned breakfast/lunch/dinner. Stored together with wallet debit.
  function settledDiningReceipts(wallet) {
    const rows=wallet?.nok_v1?.socialDiningPurchases??[];
    if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.mailId!=="string"||!r.mailId
      ||typeof r.weekKey!=="string"||!/^game-week-[0-9]{6}$/.test(r.weekKey)
      ||!Number.isSafeInteger(r.dayIndex)||r.dayIndex<1
      ||typeof r.gameDateISO!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(r.gameDateISO)
      ||typeof r.restaurantId!=="string"||!r.restaurantId||typeof r.dishName!=="string"||!r.dishName
      ||!Number.isSafeInteger(r.amountMinor)||r.amountMinor<=0||r.amountMinor>5000000
      ||r.activity?.mailId!==r.mailId||r.activity?.dayIndex!==r.dayIndex
      ||r.activity?.kind!=="shared_dining"||r.activity?.endMinute-r.activity?.startMinute!==30
      ||r.activity?.costNok!==r.amountMinor/100)
      ||new Set(rows.map(r=>r.mailId)).size!==rows.length)return null;
    return rows;
  }
  function getSettledDiningReceipts() {
    try{const rows=settledDiningReceipts(window.CivicationState?.getWallet?.());return rows?clone(rows):null;}
    catch{return null;}
  }
  let diningPaymentInFlight=false;
  // Called only at completion of an accepted simulated appointment.
  function settleSocialDining(mailId,nowMillis=Date.now()) {
    const fail=reason=>({ok:false,reason});
    if(typeof mailId!=="string"||!mailId.trim()||mailId.length>240)return fail("INVALID_APPOINTMENT");
    if(diningPaymentInFlight)return fail("PAYMENT_IN_FLIGHT");
    diningPaymentInFlight=true;
    try {
      const state=window.CivicationState,calendar=window.CivicationCalendar;
      const wallet=state?.getWallet?.(),clock=calendar?.getClock?.();
      if(wallet?.nok_v1?.active!==true||wallet.nok_v1.version!==1||typeof state.updateWallet!=="function")return fail("NOK_NOT_ACTIVE");
      const receipts=settledDiningReceipts(wallet);
      if(!receipts)return fail("INVALID_PURCHASE_HISTORY");
      const existing=receipts.find(r=>r.mailId===mailId);
      if(existing)return {ok:true,applied:false,receipt:clone(existing)};
      if(receipts.some(r=>!clock?.leisureHistory?.some(a=>a.id===r.activity.id)))
        return fail("CALENDAR_RECOVERY_PENDING");
      const appt=window.CivicationMailEngine?.getAcceptedWalkAppointments?.(clock?.dayIndex)?.find(p=>p.id===mailId);
      if(appt?.kind!=="restaurant_visit"||appt.status!=="accepted"||appt.dayIndex!==clock?.dayIndex
        ||appt.phase!==clock.phase||clock.currentMinutes!==appt.startMinute||appt.endMinute!==appt.startMinute+30
        ||!appt.friendId||!appt.placeName||window.CivicationSpatialDayBridge?.canCompleteSocialDining?.(appt)!==true)
        return fail("INVALID_APPOINTMENT");
      const pos=window.CivicationTravelState?.getCurrentLocation?.();
      if(pos?.status!=="arrived"||pos.dayIndex!==clock.dayIndex||pos.placeId!==appt.placeId
        ||!Number.isInteger(pos.calendarMinute)||pos.calendarMinute>clock.currentMinutes)return fail("NOT_AT_RESTAURANT");
      const q=validateDiningSelection(appt.diningRow,appt.placeId,nowMillis);
      if(!q.ok)return q;
      if(!q.affordable)return fail("INSUFFICIENT_FUNDS");
      if(q.amountMinor!==appt.amountMinor||q.restaurantId!==appt.restaurantId||q.dishName!==appt.dishName)return fail("QUOTE_CHANGED");
      const date=calendar.getGameDate?.(clock.dayIndex);
      if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))return fail("INVALID_GAME_DATE");
      const receipt={mailId,dayIndex:clock.dayIndex,weekKey:getWeekKey(clock.dayIndex),gameDateISO:date,
        restaurantId:q.restaurantId,restaurantSlug:q.mapLink.restaurantSlug,dishName:q.dishName,amountMinor:q.amountMinor,
        sourceUrl:q.menuSourceUrl,checkedAt:q.menuCheckedAt,activity:{
          id:clock.dayIndex+":civi_shared_walk:"+mailId,mailId,dayIndex:clock.dayIndex,kind:"shared_dining",
          friendId:appt.friendId,friendName:appt.friendName,relationshipSeed:appt.relationshipSeed,
          placeId:appt.placeId,placeName:appt.placeName,phase:appt.phase,
          startMinute:appt.startMinute,endMinute:appt.endMinute,costNok:q.amountMinor/100}};
      try{state.updateWallet({...wallet,balance:q.afterPurchaseMinor/100,
        nok_v1:{...wallet.nok_v1,socialDiningPurchases:[...receipts,receipt]}});}catch{}
      // updateWallet may persist before a UI event handler throws. Verify
      // the receipt rather than assuming that a thrown call did not pay.
      const saved=settledDiningReceipts(state.getWallet());
      const committed=saved?.find(r=>r.mailId===mailId);
      return committed&&JSON.stringify(committed)===JSON.stringify(clone(receipt))
        ? {ok:true,applied:true,receipt:clone(committed)}:fail("WALLET_WRITE_FAILED");
    }catch{return fail("PAYMENT_UNAVAILABLE");}
    finally{diningPaymentInFlight=false;}
  }

  window.CivicationMealPlan = Object.freeze({
    DAYS: Object.freeze(DAYS.slice()),
    MEALS: Object.freeze(clone(MEALS)),
    templates: () => Object.entries(TEMPLATES).map(([id, data]) => ({ id, label: data.label })),
    getWeekKey, getWeek, getRecipes, setMeal, setPeople, applyTemplate,
    getShoppingList, getIngredientIdsByMeal, suggestionForTime,
    setRestaurantBudgetNok, setRestaurantMeal, getRestaurantSummary,
    getRestaurantFinanceSnapshot, getCurrentMealContext, purchaseRestaurantMeal, previewCafeVisit, resolveFysenPlace, prepareDiningSelection, getDiningSelection,
    validateDiningSelection, hasCuratedDiningPlace, matchesDiningPlace, getSettledDiningReceipts, settleSocialDining
  });
})();
