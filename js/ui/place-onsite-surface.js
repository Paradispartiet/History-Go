// @ts-nocheck
// js/ui/place-onsite-surface.js
// PlaceCard viser kompakte snarveier til de canonicale Events- og Møtes-flatene.
// Utforsk beholder de globale oversiktene; PlaceCard dupliserer ikke state/data.
(function installPlaceOnSiteSurface(global) {
  "use strict";

  const SURFACE_ATTR = "data-hg-onsite-surface";
  const POLICY_ATTR = "data-hg-onsite-policy";
  const BOUND_FLAG = "__HG_PLACE_ONSITE_SURFACE_BOUND__";
  const POLICY_URL = "data/categories/place_onsite_contract.json";
  const CORE_SHORTCUTS = ["events", "meet"];
  let observer = null;
  let policyVersion = "fallback";
  let eventsInitPromise = null;
  let policy = {
    actions: {
      events: { label: "Events", icon: "📅" },
      meet: { label: "Møtes", icon: "🤝" },
      play: { label: "Lek", icon: "🛝" }
    },
    categoryPolicy: {},
    placeTypeOverrides: {
      lekeplass: { play: "always" },
      lekepark: { play: "always" },
      playground: { play: "always" }
    }
  };

  const text = value => String(value == null ? "" : value).trim();
  const list = value => Array.isArray(value) ? value : [];
  const esc = value => String(value == null ? "" : value)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  const norm = value => text(value).toLowerCase().replaceAll("-", "_").replaceAll(" ", "_");

  function removeLegacyActionNodes() {
    ["pcTasksIcon", "pcTasksList", "pcTrainingIcon", "pcTrainingList"].forEach(id => {
      document.getElementById(id)?.remove();
    });
  }

  function currentPlace() {
    const id = text(document.getElementById("placeCard")?.dataset?.currentPlaceId);
    if (!id) return null;
    // Place-open hydration can contain the selected place before the lightweight
    // PLACES index is populated (or for places outside that index). Keep
    // Events/Møtes attached to the active PlaceCard ID, not a stale list.
    const place = global.HGPlaceOpen?.getPlace?.(id)
      || list(global.PLACES).find(item => text(item?.id) === id)
      || (text(global.__HG_LAST_FOOTER_PLACE?.id) === id ? global.__HG_LAST_FOOTER_PLACE : null);
    return place || { id, name: text(document.getElementById("pcTitle")?.textContent) || id };
  }

  function categoryId(place) {
    return norm(place?.category || place?.categoryId || place?.domain || "");
  }

  function placeTypeIds(place) {
    return [
      place?.placeType,
      place?.place_type,
      place?.locatorType,
      place?.locator_type,
      place?.type,
      place?.subtype
    ].map(norm).filter(Boolean);
  }

  function playCount(place) {
    const profile = place?.play_profile && typeof place.play_profile === "object" ? place.play_profile : null;
    return profile ? list(profile.activities || profile.items || profile.tasks).filter(Boolean).length : 0;
  }

  function actionDataCount(actionId, place) {
    if (actionId === "play") return playCount(place);
    return 0;
  }

  function resolvedPolicy(place) {
    const category = categoryId(place);
    const base = {
      play: "never",
      ...(policy.categoryPolicy?.[category] || {})
    };
    for (const typeId of placeTypeIds(place)) {
      Object.assign(base, policy.placeTypeOverrides?.[typeId] || {});
    }
    return base;
  }

  function visibleActions(place) {
    const resolved = resolvedPolicy(place);
    return Object.entries(resolved)
      .filter(([actionId, mode]) => mode === "always" || (mode === "whenData" && actionDataCount(actionId, place) > 0))
      .map(([actionId]) => actionId);
  }

  function eventsForPlace(placeId) {
    const runtime = global.HGEvents;
    if (!runtime) return [];
    if (typeof runtime.getUpcomingByPlace === "function") {
      return list(runtime.getUpcomingByPlace(placeId));
    }
    if (typeof runtime.getByPlace === "function") {
      return list(runtime.getByPlace(placeId));
    }
    return list(runtime.all).filter(event => text(event?.place_id) === text(placeId));
  }

  function ensureEventsReady() {
    const runtime = global.HGEvents;
    if (!runtime || typeof runtime.init !== "function") return Promise.resolve(runtime || null);
    if (runtime.ready) return Promise.resolve(runtime);
    if (!eventsInitPromise) {
      eventsInitPromise = Promise.resolve()
        .then(() => runtime.init())
        .then(result => {
          decorate(true);
          return result;
        })
        .catch(error => {
          eventsInitPromise = null;
          if (global.DEBUG) console.warn("[På stedet] events kunne ikke lastes", error);
          return null;
        });
    }
    return eventsInitPromise;
  }

  function formatEventDate(value) {
    const raw = text(value);
    if (!raw) return "";
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return raw;
    return new Intl.DateTimeFormat("nb-NO", {
      day: "numeric",
      month: "short",
      hour: raw.length > 10 ? "2-digit" : undefined,
      minute: raw.length > 10 ? "2-digit" : undefined
    }).format(new Date(ms));
  }

  function renderPlayProfile(place) {
    const profile = place?.play_profile && typeof place.play_profile === "object" ? place.play_profile : null;
    if (!profile) return '<div class="pc-empty">Ingen lek registrert for denne lekeplassen ennå</div>';
    const items = list(profile.activities || profile.items || profile.tasks).filter(Boolean);
    return `<article class="pc-tasks-card pc-play-card"><h2 class="pc-tasks-title">${esc(profile.title || "Lek")}</h2>${text(profile.summary) ? `<p class="pc-tasks-summary">${esc(profile.summary)}</p>` : ""}${items.length ? `<ol class="pc-tasks-list">${items.map(item => `<li class="pc-task-item">${text(item?.title || item?.name) ? `<h3 class="pc-task-title">${esc(item.title || item.name)}</h3>` : ""}${text(item?.instruction || item?.desc || item?.description) ? `<p class="pc-task-instruction">${esc(item.instruction || item.desc || item.description)}</p>` : ""}</li>`).join("")}</ol>` : '<div class="pc-empty">Ingen lekeforslag registrert ennå</div>'}</article>`;
  }

  function renderEventContent(events) {
    if (!events.length) return '<div class="pc-empty">Ingen kommende events er registrert her akkurat nå.</div>';
    return `<div class="pc-onsite-event-popup">${events.map(event => {
      const when = formatEventDate(event?.start || event?.date || event?.start_date || event?.year);
      return `<article class="pc-onsite-event"><strong>${esc(event?.title || event?.name || event?.id || "Event")}</strong>${when ? `<span>${esc(when)}</span>` : ""}</article>`;
    }).join("")}</div>`;
  }

  function button(actionId, placeId, count = 0) {
    const def = policy.actions?.[actionId] || {};
    const countHtml = actionId === "events" && count > 0
      ? `<span class="pc-onsite-action-count">${count}</span>`
      : "";
    return `<button class="pc-onsite-action pc-onsite-action-${esc(actionId)}" type="button" aria-label="${esc(def.label || actionId)}" title="${esc(def.label || actionId)}" data-hg-onsite-action="${esc(actionId)}" data-place-id="${esc(placeId)}"><span class="pc-onsite-action-icon" aria-hidden="true">${esc(def.icon || "•")}</span><span class="pc-onsite-action-label">${esc(def.label || actionId)}</span>${countHtml}</button>`;
  }

  function renderSurface(place) {
    const placeId = text(place?.id);
    if (!placeId) return "";
    const events = eventsForPlace(placeId);
    const localActions = visibleActions(place);
    // Events and Meet have one canonical control location: the footer if
    // present, otherwise the original on-site panel (older embed pages).
    const footerOwnsCore = Boolean(document.getElementById("pcOnSiteFooter"));
    const actions = [...(footerOwnsCore ? [] : CORE_SHORTCUTS),
      ...localActions.filter(actionId => !CORE_SHORTCUTS.includes(actionId))];
    if (!actions.length) return "";
    const buttons = actions.map(actionId => button(actionId, placeId, actionId === "events" ? events.length : 0));
    return `<div class="pc-onsite-surface" ${SURFACE_ATTR}="${esc(placeId)}" ${POLICY_ATTR}="${esc(policyVersion)}"><div class="pc-onsite-actions" role="group" aria-label="Stedsfunksjoner">${buttons.join("")}</div></div>`;
  }

  function unifiedPortalButton() {
    return typeof global.HGAreaPortal?.open === "function" ? document.getElementById("hgAreaPortalButton") : null;
  }

  function syncUnifiedEventCount(place) {
    const portal = unifiedPortalButton();
    if (!portal) return;
    const activeCard = document.getElementById("placeCard");
    const active = place && activeCard?.getAttribute("aria-hidden") !== "true";
    const count = active ? (global.HGAreaPortal.countForPlace?.(place.id) ?? eventsForPlace(place.id).length) : 0;
    let badge = portal.querySelector("[data-hg-area-event-count]");
    if (!badge && count > 0) {
      badge = document.createElement("span");
      badge.setAttribute("data-hg-area-event-count", "1");
      badge.setAttribute("aria-hidden", "true");
      portal.append(badge);
    }
    if (badge) {
      badge.textContent = count ? String(count) : "";
      badge.hidden = !count;
    }
    const translate = (key, fallback) => {
      try { return global.HG_I18N?.t?.(key, fallback) || fallback; } catch { return fallback; }
    };
    const label = translate("ui.area.hereNow", "Her og nå");
    const countLabel = translate("ui.events.upcomingAt", "{count} kommende arrangementer ved {place}");
    portal.setAttribute("aria-label", count ? label + " · " + countLabel.replace(/\{(count|place)\}/g, (_match, name) =>
      name === "count" ? String(count) : text(place.name || place.id)) : label);
  }

  function syncFooterActions(place, force = false) {
    const footer = document.getElementById("pcOnSiteFooter");
    if (!footer) return;
    const placeId = text(place?.id);
    const unified = Boolean(unifiedPortalButton());
    syncUnifiedEventCount(place);
    footer.setAttribute("aria-label", unified ? "Møtes" : "Events og Møtes");
    footer.hidden = !placeId;
    if (!placeId) {
      footer.replaceChildren();
      return;
    }
    const existing = footer.querySelector(`[${SURFACE_ATTR}]`);
    if (!force && existing?.getAttribute(SURFACE_ATTR) === placeId
      && existing?.getAttribute(POLICY_ATTR) === policyVersion && existing?.dataset.hgUnifiedEvents === String(unified)) return;
    const count = eventsForPlace(placeId).length;
    const buttons = CORE_SHORTCUTS.filter(action => !unified || action !== "events").map(actionId => button(actionId, placeId, actionId === "events" ? count : 0));
    footer.innerHTML = `<div class="pc-onsite-surface" ${SURFACE_ATTR}="${esc(placeId)}" ${POLICY_ATTR}="${esc(policyVersion)}" data-hg-unified-events="${unified}">${buttons.join("")}</div>`;
  }

  function ensureBelowCollections() {
    const card = document.getElementById("placeCard");
    const box = document.getElementById("pcEventsBox");
    // On standard Places the collection rounds follow the About text.
    // Reuse the canonical Events/Møtes node directly BELOW those collections,
    // never in the top navigation, above the description or in a duplicate box.
    // Micro Places retain their own legacy grid placement.
    if (!card?.classList.contains("is-place-sheet-direct") || !box || !card.contains(box)) return;
    const collections = card.querySelector(".pc-sheet-shell > .pc-sheet-explore-grid");
    const rounds = collections?.querySelector(":scope > .pc-side-stack");
    if (!collections || !rounds) return;
    if (box.parentElement !== collections || rounds.nextElementSibling !== box) {
      rounds.after(box);
    }
  }

  function decorate(force = false) {
    ensureBelowCollections();
    const box = document.getElementById("pcEventsBox");
    const place = currentPlace();
    syncFooterActions(place, force);
    if (!box || !place) {
      if (box && !place) box.hidden = true;
      return;
    }
    const placeId = text(place.id);
    const existing = box.querySelector(`[${SURFACE_ATTR}]`);
    if (!force && existing?.getAttribute(SURFACE_ATTR) === placeId && existing?.getAttribute(POLICY_ATTR) === policyVersion) return;
    [...box.children].forEach(child => { if (!child.classList?.contains("pc-events-head")) child.remove(); });
    const html = renderSurface(place);
    box.hidden = !html;
    if (html) box.insertAdjacentHTML("beforeend", html);
  }

  function openPlay() {
    const place = currentPlace();
    global.showPlaceCardRoundPopup?.({ title:"Lek", subtitle:text(place?.name || place?.title), html:renderPlayProfile(place), place, kind:"play" });
  }

  async function openEvents(placeId) {
    // The Oslo pilot uses the area portal; retain legacy routing for places not yet covered.
    if (global.HGAreaPortal?.supportsPlace?.(placeId) && global.HGAreaPortal.open({ placeId })) return;
    await ensureEventsReady();
    const place = currentPlace();
    const events = eventsForPlace(placeId);
    if (typeof global.showPlaceCardRoundPopup === "function") {
      return global.showPlaceCardRoundPopup({
        title: "Events",
        subtitle: text(place?.name || place?.title),
        html: renderEventContent(events),
        place,
        kind: "events"
      });
    }
    global.showToast?.(events.length ? `${events.length} event${events.length === 1 ? "" : "s"} registrert her.` : "Ingen kommende events registrert her.");
  }

  function openSocialMeet(placeId) {
    if (typeof global.HG_SocialMeetUI?.open === "function") {
      return global.HG_SocialMeetUI.open({
        filter: "place",
        placeId,
        sourceSurface: "placeCardOnSite"
      });
    }
    global.showToast?.("Møtefunksjonen er ikke lastet ennå");
  }

  function openKnowledgeMeet(placeId) {
    const place = currentPlace();
    if (typeof global.HG_SpotmeetingUI?.open === "function") {
      return global.HG_SpotmeetingUI.open({
        contextType: "place",
        contextId: placeId,
        title: text(place?.name || place?.title || placeId),
        reason: "Kunnskapsmøte rundt dette stedet",
        sourceSurface: "placeCardOnSite",
        preferredAction: "here"
      });
    }
    global.showToast?.("Kunnskapsmøte er ikke lastet ennå");
  }

  function handleClick(event) {
    const target = event.target instanceof Element ? event.target : null;

    const surface = target?.closest?.(`[${SURFACE_ATTR}]`);
    if (!surface) return;
    const buttonEl = target.closest("[data-hg-onsite-action]");
    if (!(buttonEl instanceof HTMLElement)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    const action = text(buttonEl.dataset.hgOnsiteAction);
    const placeId = text(buttonEl.dataset.placeId || currentPlace()?.id);
    if (!placeId) return;
    if (action === "events") return void openEvents(placeId);
    if (action === "meet") return openKnowledgeMeet(placeId);
    if (action === "play") return openPlay();
  }

  async function loadPolicy() {
    try {
      const response = await fetch(POLICY_URL, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const loaded = await response.json();
      if (!loaded || typeof loaded !== "object") throw new Error("Ugyldig På stedet-kontrakt");
      policy = loaded;
      policyVersion = text(loaded.version || "1");
      global.HGPlaceOnSitePolicy = loaded;
      decorate(true);
    } catch (error) {
      if (global.DEBUG) console.warn("[På stedet] kunne ikke laste kategori-kontrakt", error);
    }
  }

  function observe() {
    const card = document.getElementById("placeCard");
    if (!card || observer) return;
    // Place Sheet can mount or re-mount its navigation after on-site actions
    // render. Watch node moves as well as place switches, then put the one
    // canonical box back under the hero. Already-correct nodes do not move.
    observer = new MutationObserver(() => decorate());
    observer.observe(card, {
      attributes: true,
      attributeFilter: ["data-current-place-id", "aria-hidden"],
      childList: true,
      subtree: true
    });
  }

  function init() {
    removeLegacyActionNodes();
    if (!global[BOUND_FLAG]) {
      document.addEventListener("click", handleClick, true);
      global[BOUND_FLAG] = true;
    }
    decorate();
    observe();
    loadPolicy();
    ensureEventsReady();
  }

  global.HGPlaceOnSiteSurface = {
    decorate,
    renderSurface,
    renderPlayProfile,
    renderEventContent,
    resolvedPolicy,
    visibleActions,
    eventsForPlace
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once:true });
  } else {
    init();
  }

  ["hg:appReady", "hg:place-selected", "hg:placesUpdated", "hg:langchange"].forEach(name => {
    global.addEventListener?.(name, () => {
      decorate();
      if (name === "hg:placesUpdated") ensureEventsReady();
    });
  });
})(window);
