// js/views/MapView.js
// Tynt view-lag for index-appen. Flytter ikke DOM; styrer bare eksisterende kart/explore UI.

(function () {
  "use strict";

  /** @typedef {import("../../schemas/place").Place} Place */
  /** @typedef {{ showMap: () => void, show: () => void, cancelPendingPlaceNavigation: () => void, openPlace: (placeId?: unknown) => boolean, openQuiz: (targetId?: unknown) => boolean, openDebate: (debateId?: unknown) => boolean }} MapViewApi */

  const QUIZ_MANIFEST_PATH = "data/quiz/manifest.json";
  const nativeFetch = window.fetch.bind(window);
  const quizPayloadPromises = new Map();
  let quizManifestPayloadPromise = null;
  let quizColdStartComplete = false;
  let activeQuizStartPromise = null;

  function getPlaceCard() {
    return document.getElementById("placeCard");
  }

  function closeQuizModals() {
    const quizModal = document.getElementById("quizModal");
    if (quizModal) quizModal.remove();

    const summaryModal = document.getElementById("quizSummaryModal");
    if (summaryModal) summaryModal.remove();
  }

  function quizAbsoluteUrl(path) {
    return new URL(String(path || ""), document.baseURI).toString();
  }

  function requestUrl(input) {
    if (typeof input === "string") return new URL(input, document.baseURI).toString();
    if (input instanceof URL) return input.toString();
    if (typeof Request !== "undefined" && input instanceof Request) return input.url;
    return String(input || "");
  }

  async function fetchQuizPayload(url) {
    const response = await nativeFetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`${response.status} ${url}`);

    return {
      body: await response.text(),
      status: response.status,
      statusText: response.statusText,
      contentType: response.headers.get("content-type") || "application/json"
    };
  }

  function responseFromQuizPayload(payload) {
    return new Response(payload.body, {
      status: payload.status,
      statusText: payload.statusText,
      headers: { "content-type": payload.contentType }
    });
  }

  function primeQuizPayloads(manifest) {
    const paths = [
      ...(Array.isArray(manifest?.files) ? manifest.files : []),
      ...(Array.isArray(manifest?.sets) ? manifest.sets.map((entry) => entry?.file) : [])
    ]
      .map((path) => String(path || "").trim())
      .filter(Boolean);

    for (const path of new Set(paths)) {
      const url = quizAbsoluteUrl(path);
      if (quizPayloadPromises.has(url)) continue;

      // Start alle unike quizpayloads med en gang. QuizEngine sin eksisterende
      // ensureLoaded() kan fortsatt gå sekvensielt, men leser da fra disse allerede
      // pågående/minnebufrede promisene i stedet for å starte én nettverksrunde av gangen.
      const pending = fetchQuizPayload(url);
      void pending.catch(() => {});
      quizPayloadPromises.set(url, pending);
    }
  }

  function ensureQuizManifestPayload() {
    if (quizManifestPayloadPromise) return quizManifestPayloadPromise;

    const manifestUrl = quizAbsoluteUrl(QUIZ_MANIFEST_PATH);
    quizManifestPayloadPromise = fetchQuizPayload(manifestUrl)
      .then((payload) => {
        const manifest = JSON.parse(payload.body);
        return { payload, manifest };
      })
      .catch((err) => {
        quizManifestPayloadPromise = null;
        throw err;
      });

    return quizManifestPayloadPromise;
  }

  function prewarmQuizData() {
    if (quizColdStartComplete) return;
    void ensureQuizManifestPayload().catch((err) => {
      if (window.DEBUG) console.warn("[quiz-warmup] kunne ikke starte preload", err);
    });
  }

  async function runQuizWithParallelWarmup(targetId) {
    if (typeof window.QuizEngine?.start !== "function") return Promise.resolve(false);

    if (quizColdStartComplete) {
      return Promise.resolve(window.QuizEngine.start(targetId)).then(() => true);
    }

    // Canonical set targets can start without prefetching every unrelated quiz.
    // Keep the legacy accelerator for engines/targets without scoped support.
    if (typeof window.QuizEngine.hasManifestTarget === "function"
        && await window.QuizEngine.hasManifestTarget(targetId).catch(() => false)) {
      return Promise.resolve(window.QuizEngine.start(targetId)).then(() => true);
    }

    const previousFetch = window.fetch.bind(window);
    const manifestUrl = quizAbsoluteUrl(QUIZ_MANIFEST_PATH);

    // Only an explicitly opened legacy quiz needs the global accelerator.
    // Passive PlaceCard prewarm must not saturate the network with unrelated
    // set files while the player is using the map, favourites or navigation.
    const legacyPayloadsReady = ensureQuizManifestPayload().then(result => {
      primeQuizPayloads(result.manifest);
      return result;
    });
    // The bridge below handles failed manifest/network requests via the
    // previous fetch; attach a rejection handler even if the engine exits early.
    void legacyPayloadsReady.catch(() => {});

    const bridgeFetch = async (input, init) => {
      const url = requestUrl(input);

      if (url === manifestUrl) {
        try {
          const { payload } = await legacyPayloadsReady;
          return responseFromQuizPayload(payload);
        } catch {
          return previousFetch(input, init);
        }
      }

      const payloadPromise = quizPayloadPromises.get(url);
      if (payloadPromise) {
        try {
          return responseFromQuizPayload(await payloadPromise);
        } catch {
          return previousFetch(input, init);
        }
      }

      return previousFetch(input, init);
    };

    window.fetch = bridgeFetch;

    return Promise.resolve(window.QuizEngine.start(targetId))
      .then(() => {
        quizColdStartComplete = true;
        return true;
      })
      .finally(() => {
        if (window.fetch === bridgeFetch) window.fetch = previousFetch;

        // QuizEngine har nå sin egen ferdige indeks og set-filcache. Frigjør de
        // midlertidige rå payloadkopiene så warmup-laget ikke dobler minnebruken.
        quizPayloadPromises.clear();
        quizManifestPayloadPromise = null;
      });
  }

  function startQuizWithParallelWarmup(targetId) {
    if (activeQuizStartPromise) return activeQuizStartPromise;

    activeQuizStartPromise = runQuizWithParallelWarmup(targetId)
      .finally(() => {
        activeQuizStartPromise = null;
      });

    return activeQuizStartPromise;
  }

  window.HGQuizLoadAccelerator = {
    prewarm: prewarmQuizData
  };

  function hidePlaceCardForMap() {
    const card = getPlaceCard();
    if (!card) return;

    card.setAttribute("aria-hidden", "true");
    card.dataset.currentPlaceId = "";

    if (typeof window.collapsePlaceCard === "function") {
      window.collapsePlaceCard();
    } else {
      card.classList.add("is-collapsed");
    }

    window.bottomSheetController?.hide?.();
  }

  // A pending navigation is deliberately kept here, beside the route view state.
  // Nearby, search and #/place routes must all wait for the same map completion
  // signal before they reveal a PlaceCard.
  let pendingPlaceNavigation = null;
  const PLACE_CENTER_TOLERANCE_DEGREES = 0.00015;

  function cancelPendingPlaceNavigation() {
    pendingPlaceNavigation = null;
  }

  function displayCoordinateForPlace(place) {
    return window.HGMap?.getDisplayCoordinate?.(place) || { lat: place?.lat, lon: place?.lon };
  }

  /** @param {Place} place */
  function isMapCenteredOnPlace(map, place) {
    const target = displayCoordinateForPlace(place);
    const center = map?.getCenter?.();
    const centerLon = Number(center?.lng ?? center?.lon);
    const centerLat = Number(center?.lat);
    return Number.isFinite(centerLon)
      && Number.isFinite(centerLat)
      && Math.abs(centerLon - target.lon) <= PLACE_CENTER_TOLERANCE_DEGREES
      && Math.abs(centerLat - target.lat) <= PLACE_CENTER_TOLERANCE_DEGREES;
  }

  function showExploreBase() {
    // Leaving dedicated map view must clear both mode flags. LayerManager only
    // removes "mode-map"; the legacy "map-only" flag otherwise keeps the
    // PlaceCard and Explore drawer hidden despite successful #/place navigation.
    document.body?.classList.remove("map-only", "hg-view-profile", "hg-view-civication", "hg-view-quiz");
    document.body?.classList.add("hg-view-map");

    if (window.LayerManager?.setMode) {
      window.LayerManager.setMode("explore");
    }

    window.setNearbyCollapsed?.(false);
    window.HGMap?.resize?.();
    window.MAP?.resize?.();
    // Navigating back from another place or a closed PlaceCard must restore
    // any style layers that were discarded while the map was covered.
    window.HGMap?.ensureMarkers?.();
  }

  /** @param {unknown} placeId
   * @returns {Place | null}
   */
  function findPlace(placeId) {
    const id = String(placeId || "").trim();
    if (!id) return null;

    return (Array.isArray(window.PLACES) ? window.PLACES : [])
      .find((p) => String(p?.id || "").trim() === id) || null;
  }

  /**
   * Navigate to a place and open its card only when MapLibre reports that the
   * movement is complete. A newer selection invalidates any older moveend
   * callback, including one from an interrupted flyTo.
   *
   * @param {Place | null | undefined} place
   * @returns {boolean}
   */
  function navigateToPlace(place) {
    void window.HGPlaceOpen?.preload?.(place);
    const map = window.HGMap?.getMap?.() || window.MAP;
    const target = displayCoordinateForPlace(place);
    if (!Number.isFinite(target.lon) || !Number.isFinite(target.lat)) return false;

    if (!map?.flyTo) {
      cancelPendingPlaceNavigation();
      if (typeof window.openPlaceCard !== "function") return false;
      void window.openPlaceCard(place);
      return true;
    }

    // An already settled camera at the exact target and sufficient zoom has
    // completed its navigation. A no-op flyTo may not emit a usable moveend
    // (observed when tapping a centered place marker). Keep the event-driven
    // wait for every real move, including a lower zoom or moving camera.
    const center = map.getCenter?.();
    const centerLon = Number(center?.lng ?? center?.lon);
    const centerLat = Number(center?.lat);
    const zoom = Number(map.getZoom?.());
    const exactCenter = Number.isFinite(centerLon) && Number.isFinite(centerLat)
      && Math.abs(centerLon - target.lon) <= 0.000001
      && Math.abs(centerLat - target.lat) <= 0.000001;
    if (exactCenter && Number.isFinite(zoom) && zoom >= 16 && map.isMoving?.() === false) {
      cancelPendingPlaceNavigation();
      if (typeof window.openPlaceCard !== "function") return false;
      void window.openPlaceCard(place);
      return true;
    }

    hidePlaceCardForMap();

    const pending = { place, id: String(place.id || "") };
    pendingPlaceNavigation = pending;
    const openWhenMapStops = () => {
      if (pendingPlaceNavigation !== pending) return;

      pendingPlaceNavigation = null;
      if (!isMapCenteredOnPlace(map, place)) return;
      void window.openPlaceCard?.(place);
    };

    // Register before flyTo so an already-near target cannot finish before the
    // completion listener is ready. This is event-driven; no timeout guesses.
    if (typeof map.once === "function") {
      map.once("moveend", openWhenMapStops);
    } else if (typeof map.on === "function") {
      const openOnceWhenMapStops = () => {
        map.off?.("moveend", openOnceWhenMapStops);
        openWhenMapStops();
      };
      map.on("moveend", openOnceWhenMapStops);
    } else {
      return false;
    }

    map.flyTo({
      center: [target.lon, target.lat],
      zoom: Math.max(map.getZoom?.() || 13, 16),
      speed: 1.1,
      essential: true
    });
    return true;
  }

  /** @type {MapViewApi} */
  const MapView = {
    showMap() {
      closeQuizModals();
      showExploreBase();
      cancelPendingPlaceNavigation();
      hidePlaceCardForMap();
    },

    // Backward compatibility for older callers.
    show() {
      this.showMap();
    },

    cancelPendingPlaceNavigation,

    openPlace(placeId) {
      closeQuizModals();
      showExploreBase();

      const place = findPlace(placeId);
      if (!place) return false;

      return navigateToPlace(place);
    },

    openQuiz(targetId) {
      showExploreBase();
      cancelPendingPlaceNavigation();

      const id = String(targetId || "").trim();
      if (!id) return false;

      // Quiz er en overlay på stedet brukeren allerede ser på. Ikke naviger til
      // stedet på nytt her: navigateToPlace() skjuler PlaceCard, flyr kartet og
      // åpner kortet igjen, som ga et synlig lukke/åpne-flimmer ved hvert quiztrykk.
      document.body?.classList.add("hg-view-quiz");
      window.showToast?.("Laster quiz …", 1400);

      if (typeof window.QuizEngine?.start === "function") {
        void startQuizWithParallelWarmup(id).catch((err) => {
          console.warn("[MapView.openQuiz] quiz start failed", err);
          window.showToast?.("Kunne ikke åpne quizen");
        });
        return true;
      }

      window.addEventListener("hg:backgroundReady", () => {
        void startQuizWithParallelWarmup(id).catch((err) => {
          console.warn("[MapView.openQuiz] delayed quiz start failed", err);
          window.showToast?.("Kunne ikke åpne quizen");
        });
      }, { once: true });

      return true;
    },

    openDebate(debateId) {
      const id = String(debateId || "").trim();
      if (!id) return false;
      showExploreBase();
      // HGDebatesContent.open is async (loads data, then renders); kick it off optimistically.
      if (window.HGDebatesContent?.open) {
        void window.HGDebatesContent.open(id);
        return true;
      }
      window.addEventListener("hg:backgroundReady", function () {
        window.HGDebatesContent?.open?.(id);
      }, { once: true });
      window.showToast?.("Debatt lastes inn …");
      return true;
    }
  };

  window.HGMapView = MapView;
  // Existing callers (search, nature and unlock toasts) use this central
  // navigation entry point rather than controlling PlaceCard timing themselves.
  window.flyToPlace = navigateToPlace;
})();
