// js/ui/place-card-status-surface.js
// Read-only PlaceCard status surface.
// Uses HGProfileProgressReader; writes no progress and changes no gameplay.
(function (global) {
  "use strict";

  const BOUND_FLAG = "__HG_PLACE_CARD_STATUS_SURFACE_BOUND__";
  const ROW_ATTR = "data-pc-progress-status";
  let currentPlace = null;

  function getReader() {
    return global.HGProfileProgressReader || null;
  }

  function safeText(value) {
    return String(value == null ? "" : value).trim();
  }

  function ensureStylesheet(href) {
    if (document.querySelector(`link[href="${href}"]`)) return;
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = href;
    document.head.appendChild(stylesheet);
  }

  function ensureScript(src) {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing && existing.type !== "application/x-history-go-deferred") return existing;
    existing?.remove();
    const script = document.createElement("script");
    script.src = src;
    // Dynamically inserted classic scripts are async by default. The Place
    // presentation chain has explicit decorator/adapter dependencies, so keep
    // execution in insertion order instead of relying on network timing.
    script.async = false;
    script.defer = true;
    document.body.appendChild(script);
    return script;
  }

  // Preload versioned Place Sheet styles and mark the canonical owner flags.
  // The existing owners then reuse these links instead of re-inserting stale
  // unversioned CSS after the larger PlaceCard typography has loaded.
  function loadPlaceSheetTypographyStyles() {
    const version = "20261216-sources-popup2";
    const styles = [
      ["data-hg-place-unified-style", "css/place-unified-surface.css"],
      ["data-hg-place-sheet-style", "css/place-sheet.css"],
      ["data-hg-place-sheet-phase6-style", "css/place-sheet-phase6.css"],
      ["data-hg-place-sheet-reading-style", "css/place-sheet-reading.css"],
      ["data-hg-place-sheet-sources-style", "css/place-sheet-sources.css?v=20261216-popup2"],
      ["data-hg-place-sheet-learning-style", "css/place-sheet-learning.css"],
      ["data-hg-place-sheet-special-style", "css/place-sheet-special.css"]
    ];
    for (const [flag, path] of styles) {
      if (document.querySelector(`link[${flag}="1"]`)) continue;
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `${path}?v=${version}`;
      link.setAttribute(flag, "1");
      document.head.appendChild(link);
    }
  }

  function loadPlacePopupV2() {
    loadPlaceSheetTypographyStyles();
    ensureStylesheet("css/place-popup-v2.css");
    if (!global.__HG_PLACE_POPUP_V2_INSTALLED__) ensureScript("js/ui/place-popup-v2.js");
    ensureScript("js/ui/place-popup-sport-training.js");
    ensureStylesheet("css/place-popup-tabs.css");
    ensureScript("js/ui/place-popup-tabs.js?v=20261225-criciuma-details-pt2-media-pt1-source-figure-v984");
    ensureScript("js/ui/place-popup-direct-tabs.js");
    // Unified Place Surface is a primary PlaceCard presentation layer, not a
    // low-priority post-ready extra. Its own installer waits fail-closed for
    // popup/direct-tab dependencies before patching the public entry points.
    ensureScript("dist/web/place-unified-surface.js?v=20261216-sources-popup2-details-pt2-media-pt1-remount1-place-label-v922-source-figure-v984-map-credit1-snl1");
    ensureScript("js/ui/nature-detailed-map.js?v=20261229-fossveien-river-v11");
    ensureScript("js/ui/place-rounds-visual-collections.js?v=20261225-criciuma-20270102-people-credit1-20270102-portrait-rights1-details-pt2-nature-pt-v1077-fossveien-river-v11");
    ensureScript("js/ui/micro-place-card.js");
    ensureScript("js/ui/place-collection-knowledge-routing.js");
    ensureStylesheet("css/place-rounds-fill-layout.css");
    ensureScript("js/ui/place-rounds-fill-layout.js");
    ensureStylesheet("css/place-popup-shortcuts.css");
    ensureScript("js/ui/place-popup-shortcuts.js");
    ensureStylesheet("css/place-onsite-surface.css?v=20261027-about-image-inset1");
    ensureScript("js/ui/place-onsite-surface.js?v=20261225-unified-area-v14-place-label-v922");
  }

  function loadPlaceLearningSurface() {
    // Canonical politics data is shared by popup, fagverk and place pages.
    ensureScript("js/politikk-fag-model.js");
    ensureScript("js/ui/place-learning-canonical.js");
    if (global.__HG_PLACE_LEARNING_SURFACE_SCRIPT_REQUESTED__) return;
    if (global.HGPlaceLearningSurface) return;
    if (document.querySelector('script[src="js/ui/place-learning-surface.js"]')) return;
    global.__HG_PLACE_LEARNING_SURFACE_SCRIPT_REQUESTED__ = true;
    const script = document.createElement("script");
    script.src = "js/ui/place-learning-surface.js";
    script.defer = true;
    document.body.appendChild(script);
  }

  function loadRoundContentGuard() {
    if (
      global.HGPlaceCardRoundContentGuard ||
      global.__HG_PLACE_CARD_ROUND_CONTENT_GUARD_REQUESTED__ ||
      document.querySelector('script[src="js/ui/place-card-round-content-guard.js"]')
    ) return;
    global.__HG_PLACE_CARD_ROUND_CONTENT_GUARD_REQUESTED__ = true;
    const script = document.createElement("script");
    script.src = "js/ui/place-card-round-content-guard.js";
    script.defer = true;
    document.body.appendChild(script);
  }

  function isShownAction(id) {
    const el = document.getElementById(id);
    if (!el || el.hidden) return false;
    const style = global.getComputedStyle ? global.getComputedStyle(el) : null;
    return !(style && (style.display === "none" || style.visibility === "hidden"));
  }

  function isVisibleAction(id) {
    const el = document.getElementById(id);
    return !!el && !el.disabled && isShownAction(id);
  }

  function statusLabel(key, fallback) {
    try { return global.HG_I18N?.t?.(key, fallback) || fallback; } catch { return fallback; }
  }

  function remainingActionLabel(summary) {
    if (summary?.nextAction === "completed") return statusLabel("ui.placeStatus.collection", "Se samling");
    if (summary?.nextAction === "visit" && isVisibleAction("pcVisit")) return statusLabel("ui.visit.register", "Registrer besøk");
    if (!summary?.quizCompleted && isVisibleAction("pcQuiz")) return statusLabel("ui.place.takeQuiz", "Ta quiz");
    if (isVisibleAction("pcVisit")) return statusLabel("ui.visit.register", "Registrer besøk");
    if (isVisibleAction("pcObserve")) return statusLabel("ui.place.observe", "Observer");
    if (isVisibleAction("pcRoute")) return statusLabel("ui.placeStatus.followRoute", "Følg rute");
    return statusLabel("ui.placeStatus.exploreMore", "Utforsk videre");
  }

  function activateStatus(summary) {
    if (summary?.nextAction === "completed") {
      global.location.href = "profile.html#collectionCardsSection";
      return;
    }
    if (summary?.nextAction === "visit" && isVisibleAction("pcVisit")) {
      document.getElementById("pcVisit")?.click();
      return;
    }
    if (!summary?.quizCompleted && isVisibleAction("pcQuiz")) {
      document.getElementById("pcQuiz")?.click();
      return;
    }
    if (isVisibleAction("pcVisit")) {
      document.getElementById("pcVisit")?.click();
      return;
    }
    if (isVisibleAction("pcObserve")) {
      document.getElementById("pcObserve")?.click();
      return;
    }
    if (isVisibleAction("pcRoute")) {
      document.getElementById("pcRoute")?.click();
      return;
    }
    global.location.href = "profile.html#collectionCardsSection";
  }

  function renderStatus(place) {
    const reader = getReader();
    // The status host lives in the bottom-right of the landscape hero.
    // Retain pcMeta as a fallback for older standalone fixtures.
    const statusHost = document.getElementById("pcStatusBar") || document.getElementById("pcMeta");
    if (!reader || !statusHost || !place) return null;

    currentPlace = place;
    const placeId = safeText(place.id || place.placeId);
    if (!placeId) return null;

    const summary = reader.getPlaceProgressSummary(placeId, {
      category: safeText(place.category || place.categoryId)
    });
    let row = /** @type {HTMLButtonElement|null} */ (statusHost.querySelector(`[${ROW_ATTR}]`));
    if (!row) {
      row = document.createElement("button");
      row.type = "button";
      row.setAttribute(ROW_ATTR, "1");
      row.className = "pc-progress-status-line";
      statusHost.appendChild(row);
    }
    row.textContent = remainingActionLabel(summary);
    row.setAttribute("aria-label", statusLabel("ui.placeStatus.nextAction", "Neste handling: {action}. Åpne.").replace("{action}", () => row.textContent || ""));
    row.title = statusLabel("ui.placeStatus.openNextAction", "Åpne neste handling");
    row.dataset.status = safeText(summary.status || "unknown");
    row.dataset.visited = summary.visited ? "1" : "0";
    row.dataset.quizCompleted = summary.quizCompleted ? "1" : "0";
    row.dataset.favorite = summary.favorite ? "1" : "0";
    row.onclick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      activateStatus(summary);
    };
    return row;
  }

  function currentOpenPlace() {
    const placeId = safeText(document.getElementById("placeCard")?.dataset?.currentPlaceId);
    if (!placeId || !Array.isArray(global.PLACES)) return null;
    return global.PLACES.find((place) => safeText(place?.id) === placeId) || null;
  }

  function loadNearbyStatusSurface() {
    if (
      global.__HG_NEARBY_STATUS_SURFACE_SCRIPT_REQUESTED__ ||
      global.HGNearbyStatusSurface ||
      document.querySelector('script[src="js/ui/nearby-status-surface.js"]')
    ) return;
    global.__HG_NEARBY_STATUS_SURFACE_SCRIPT_REQUESTED__ = true;
    const script = document.createElement("script");
    script.src = "js/ui/nearby-status-surface.js";
    script.defer = true;
    document.body.appendChild(script);
  }

  function loadAreaOverviewSurface() {
    if (
      global.__HG_AREA_OVERVIEW_SCRIPT_REQUESTED__ ||
      global.HGAreaOverview ||
      document.querySelector('script[src="js/ui/area-overview.js"]')
    ) return;
    global.__HG_AREA_OVERVIEW_SCRIPT_REQUESTED__ = true;
    const script = document.createElement("script");
    script.src = "js/ui/area-overview.js";
    script.defer = true;
    script.addEventListener("load", () => {
      if (document.querySelector('script[src="js/ui/area-overview-scroll.js"]')) return;
      const scrollScript = document.createElement("script");
      scrollScript.src = "js/ui/area-overview-scroll.js";
      scrollScript.defer = true;
      document.body.appendChild(scrollScript);
    }, { once: true });
    document.body.appendChild(script);
  }

  function install() {
    if (global[BOUND_FLAG]) return true;
    if (typeof global.openPlaceCard !== "function") return false;

    const original = global.openPlaceCard;
    global.openPlaceCard = async function openPlaceCardWithStatusSurface(place) {
      const result = await original.apply(this, arguments);
      try {
        renderStatus(place);
      } catch (error) {
        if (global.DEBUG) console.warn("[place-card-status-surface]", error);
      }
      return result;
    };

    global[BOUND_FLAG] = true;
    global.HGPlaceCardStatusSurface = { render: renderStatus };
    for (const eventName of ["hg:physicalVisitRegistered", "hg:quizCompleted", "hg:langchange"]) {
      global.addEventListener?.(eventName, () => {
        if (currentPlace) renderStatus(currentPlace);
      });
    }

    // If a place was opened before this module became available, render the
    // status immediately instead of waiting for the user to reopen the card.
    const openPlace = currentOpenPlace();
    if (openPlace) renderStatus(openPlace);

    loadNearbyStatusSurface();
    loadAreaOverviewSurface();
    return true;
  }

  loadPlacePopupV2();
  loadPlaceLearningSurface();
  loadRoundContentGuard();
  if (!install()) {
    let attempts = 0;
    const timer = global.setInterval(() => {
      attempts += 1;
      if (install() || attempts > 400) global.clearInterval(timer);
    }, 50);
  }
})(window);
