/* ============================================================
   History Go – Service Worker (precache synkronisert mot index.html)
   Oppdatert: 2026-08-26
   ============================================================ */

// New cache namespace invalidates previously cached PlaceCard CSS/JS on activation.
const SW_VERSION = "hg-sw-2026-11-14-place-image-fit2-naturvitenskap-v2-underbadge-art-v1-quiz-scroll-inset1-badges-loader-sync1-full-rim-v1-people-illustration-label1-badge-rim-class1-pc-photo-full-bleed1-pc-continuous-hero-epoch1";

const CACHE_STATIC  = `hg-static-${SW_VERSION}`;
const CACHE_RUNTIME = `hg-runtime-${SW_VERSION}`;

// Kun filer som faktisk eksisterer og lastes av index.html / Civication.html.
const PRECACHE_URLS = [
  // HTML must never be precached: the app now requires online verification
  // of an AHA/Supabase session before rendering any protected document.
  "manifest.json",

  // CSS
  "css/base.css",
  "css/civi.css",
  "css/civi-refresh.css",
  "css/civi-dashboard.css",
  "css/civi-mini.css",
  "css/civi-system-map.css",
  "css/components.css",
  "css/effects.css",
  "css/footer.css",
  "css/fixed-shell.css",
  "css/layout.css",
  "css/map.css",
  "css/merits.css",
  "css/miniProfile.css",
  "css/nearby.css",
  "css/overlay.css",
  "css/placeCard.css",
  "css/place-image-framing.css",
  "css/popups.css",
  "css/profile.css",
  "css/profile-dashboard.css",
  "css/quiz.css",
  "css/search.css",
  "css/sheets.css",
  "css/theme.css",
  "css/nature.css",
  "css/people.css",
  "css/onboarding.css",
  "js/console/console.css",

  // Eksterne/støtte-loadere
  "js/events/events_loader.js",
  "js/brands/brands_loader.js",

  // UI popup + place card
  "js/ui/popup-utils.js",
  "js/ui/place-card.js",
  "js/hgchips.js",

  // Knowledge / trivia / insight / data
  "js/learningLog.js",
  "dist/web/knowledge.js",
  "js/knowledge_component.js",
  "dist/web/trivia.js",
  "dist/web/hgInsights.js",
  "js/dataHub.js",
  "js/profile.js",

  "js/DomainRegistry.js",
  // Migrert til TS ESM, bundlet med esbuild til dist/web (npm run build:web)
  "dist/web/fagHealthReport.js",
  "dist/web/courses.js",
  "dist/web/hgKnowledgeEngine.js",
  "js/domainHealthReport.js",

  // Dev / console
  "js/console/init.js",
  "js/console/verify.js",
  "js/console/diagnosticConsole.js",
  "js/console/devConsole.js",
  "js/console/legacyExtensions.js",

  "js/audits/missingImages.audit.js",

  // Observations
  "js/observations.js",
  "js/observationsView.js",

  // State
  "js/core/placeIdAliases.js",
  "js/state/state.js",
  "js/state/persistence.js",
  "js/state/openmode.js",

  // Core
  "js/core/core.js",
  "js/core/categories.js",
  "js/core/knowledgeLearningState.js",
  "js/core/learningEvents.js",
  "js/core/viewportManager.js",
  "js/core/layerManager.js",
  "js/core/bottomSheetController.js",
  "js/core/geo.js",
  "js/core/pos.js",

  // Geo / map / ruter
  "js/map.js",
  "js/orsConfig.js",
  "js/navRoutes.js",

  // Game / progression
  "js/hg_unlocks.js",
  "js/hg_nature_unlocks.js",
  "js/quizzes.js",
  "js/quiz-audit.js",

  // UI
  "js/ui/dom.js",
  "js/ui/toast.js",
  "js/ui/events.js",
  "js/ui/interactions.js",
  "js/ui/lists.js",
  "dist/web/left-panel.js",
  "js/ui/badges.js",
  "js/ui/badge-modal.js",
  "js/ui/mini-profile.js",
  "js/ui/nature-card.js",
  "js/ui/nature-unlock-toast.js",
  "js/ui/person-place-unlock-toast.js",
  "js/ui/badge-unlock-toast.js",
  "js/ui/onboarding-welcome.js",
  "js/ui/geo-indicator.js",

  // Civication – core
  "js/Civication/core/civicationState.js",
  "js/Civication/systems/civicationMailEngine.js",
  "js/Civication/systems/civicationIncomingFlow.js",
  "js/Civication/core/civicationJobs.js",
  "js/Civication/core/civicationEconomyEngine.js",
  "js/Civication/core/civicationEventEngine.js",
  "js/Civication/core/CivicationPsyche.js",
  "js/Civication/core/civicationCalendar.js",
  "js/Civication/core/civicationTaskEngine.js",

  // Civication v2 – config/legacy-gate + Life Story System (Min dag)
  "js/Civication/civicationV2Config.js",
  "js/Civication/civicationLegacyLoader.js",
  "js/Civication/lifestory/lifestoryContent.js",
  "js/Civication/lifestory/lifestoryState.js",
  "js/Civication/lifestory/lifestoryRunner.js",
  "js/Civication/lifestory/lifestoryEndings.js",
  "js/Civication/lifestory/lifestoryShellBridge.js",
  "js/Civication/ui/CivicationLifestoryActions.js",
  "js/Civication/ui/CivicationLifestoryUI.js",

  // Civication – rot
  "js/Civication/tiersCivi.js",
  "js/Civication/merits-and-jobs.js",
  "js/Civication/civicationObligationEngine.js",
  "js/Civication/capitalEngine.js",
  "js/Civication/capitalMaintenanceEngine.js",
  "js/Civication/identityCore.js",
  "js/Civication/identityCompass.js",
  "js/Civication/identityEngine.js",
  "js/Civication/civiLifestyle.js",
  "js/Civication/civicationCommercial.js",
  "js/Civication/roleStoryletBridge.js",
  "js/Civication/mailPlanBridge.js",
  "js/Civication/CivicationShellBoot.js",
  "js/Civication/CivicationDayBoot.js",
  "js/Civication/CivicationBoot.js",

  // Civication – ui
  "js/Civication/ui/CivicationHome.js",
  "js/Civication/ui/CivicationPublicLayer.js",
  "js/Civication/ui/CivicationMapModel.js",
  "js/Civication/ui/CivicationMap.js",
  "js/Civication/ui/CivicationSystemMap.js",
  "js/Civication/ui/CivicationUI.js",
  "js/Civication/ui/CivicationDashboardUI.js",
  "js/Civication/ui/CivicationMiniSectionsUI.js",
  "js/Civication/ui/CivicationInboxTopActionUI.js",
  "js/Civication/ui/CivicationNextActionUI.js",
  "js/Civication/ui/CivicationDayPhaseUI.js",
  "js/Civication/ui/CivicationEmptyPanels.js",
  "js/Civication/ui/CivicationLifestoryPlaceMarker.js",

  // Civication – utils / systems
  "js/Civication/utils/storyResolver.js",
  "js/Civication/utils/conflictLoader.js",
  "js/Civication/systems/civicationMailPlanDebug.js",
  "js/Civication/systems/civicationNPCs.js",
  "js/Civication/core/civicationJsonStore.js",
  "js/Civication/systems/civicationAnswerPrewarm.js",
  "js/Civication/systems/civicationMailRuntime.js",
  "js/Civication/systems/civicationLifeMailRuntime.js",
  "js/Civication/systems/day/dayActiveRoleStateSync.js",
  "js/Civication/systems/day/dayCalendarBridge.js",
  "js/Civication/systems/day/dayProgressionController.js",
  "js/Civication/systems/civicationNextActionSelector.js",
  "js/Civication/systems/day/dayHistoryGoContexts.js",
  "js/Civication/systems/day/dayCarryover.js",
  "js/Civication/systems/day/dayWeeklyReview.js",
  "js/Civication/systems/day/dayContacts.js",
  "js/Civication/systems/day/dayKnowledge.js",
  "js/Civication/systems/day/dayEvents.js",
  "js/Civication/systems/day/dayPatches.js",

  // Civication – life mails
  "data/Civication/lifeMails/life_manifest.json",
  "data/Civication/lifeMails/arbeidsledig/arbeidsledig_life.json",
  "data/Civication/lifeMails/alkohol/alkohol_risk_life.json",
  "data/Civication/lifeMails/subkultur/subkultur_skurk_life.json",
  "data/places/places_index.json",

  // Stories
  "js/stories/stories_loader.js",
  "js/stories/stories_utils.js",
  "js/stories/story_source_collector.js",
  "js/stories/story_episode_extractor.js",
  "js/stories/story_scoring.js",
  "js/stories/story_dedupe.js",
  "js/stories/story_generator_engine.js",
  "js/stories/story_quiz_generator.js",
  "js/stories/story_graph_engine.js",

  // Boot + app
  "js/boot.js",
  "js/app.js",
  "js/routes.js",
];

// -------------------- helpers --------------------
function isSameOrigin(url) {
  try {
    return new URL(url, self.location.href).origin === self.location.origin;
  } catch {
    return false;
  }
}

async function cacheAddAllSafe(cache, urls) {
  // addAll feiler hvis én fil 404’er – derfor gjør vi "best effort"
  await Promise.all(urls.map(async (u) => {
    try {
      const req = new Request(u, { cache: "reload" });
      const res = await fetch(req);
      if (res && res.ok) await cache.put(req, res);
    } catch {
      // ignore
    }
  }));
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);

  const fetchPromise = fetch(req).then((res) => {
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => null);

  return cached || (await fetchPromise) || new Response("", { status: 504 });
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;

  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return cached || new Response("", { status: 504 });
  }
}

function fetchWithTimeout(req, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(req, { signal: controller.signal }).finally(() => clearTimeout(timer));
}

async function networkFirst(req, cacheName, markPlaceOpenFallback = false) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetchWithTimeout(req);
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const cached = await cache.match(req);
    if (cached) {
      if (!markPlaceOpenFallback) return cached;
      // Mark only the returned copy; Cache Storage keeps the original bytes.
      const headers = new Headers(cached.headers);
      headers.delete("Content-Length");
      headers.delete("Content-Encoding");
      headers.set("X-HG-Place-Open-Fallback", "1");
      return new Response(cached.body, { status: cached.status, statusText: cached.statusText, headers });
    }
    const accept = req.headers.get("accept") || "";
    if (accept.includes("application/json") || req.url.includes("/data/") || req.url.endsWith(".json")) {
      return new Response(JSON.stringify({ error: "offline_or_network_error" }), {
        status: 503,
        headers: { "Content-Type": "application/json; charset=utf-8" }
      });
    }
    return new Response("", { status: 504 });
  }
}

// -------------------- install / activate --------------------
self.addEventListener("install", (/** @type {any} */ event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_STATIC);
    await cacheAddAllSafe(cache, PRECACHE_URLS);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (/** @type {any} */ event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => {
      if (k.startsWith("hg-static-") && k !== CACHE_STATIC) return caches.delete(k);
      if (k.startsWith("hg-runtime-") && k !== CACHE_RUNTIME) return caches.delete(k);
      return Promise.resolve();
    }));
    await self.clients.claim();
  })());
});

// -------------------- fetch routing --------------------
self.addEventListener("fetch", (/** @type {any} */ event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Kun GET
  if (req.method !== "GET") return;

  // Protected HTML must never fall back to an obsolete offline page.
  // Old cached index.html could otherwise load before the login gate existed.
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        return await fetchWithTimeout(req, 4500);
      } catch {
        return new Response(
          '<!doctype html><html lang="nb"><meta charset="utf-8">' +
          '<meta name="viewport" content="width=device-width, initial-scale=1">' +
          '<meta name="theme-color" content="#060708">' +
          '<title>Tilkobling kreves | History Go</title>' +
          '<body style="margin:0;padding:3rem 1.5rem;background:#060708;color:#fff;font:16px system-ui">' +
          '<h1>Tilkobling kreves</h1>' +
          '<p>History Go trenger nettforbindelse for å bekrefte innloggingen. Prøv igjen når du er på nett.</p>' +
          '</body></html>',
          { status: 503, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
        );
      }
    })());
    return;
  }

  // Same-origin: styr caching per type
  if (url.origin === self.location.origin) {
    const path = url.pathname;

    // Data (JSON) – network-first under utvikling
    if (path.startsWith("/History-Go/data/") || path.includes("/data/")) {
      // The currently opened card must not render an obsolete canonical
      // payload after a deploy. networkFirst is bounded (4.5 s) and retains
      // the cached payload strictly as the offline/timeout fallback.
      if (path.includes("/data/runtime/place-open/")) {
        event.respondWith(networkFirst(req, CACHE_RUNTIME, true));
        return;
      }
      if (path.includes("/data/runtime/")) {
        event.respondWith(staleWhileRevalidate(req, CACHE_RUNTIME));
        return;
      }
      if (path.endsWith("/data/places/places_index.json") || path.includes("/data/places/")) {
        event.respondWith(networkFirst(req, CACHE_RUNTIME));
        return;
      }
      event.respondWith(networkFirst(req, CACHE_RUNTIME));
      return;
    }

    // Bilder – cache-first
    if (path.includes("/bilder/") || /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(path)) {
      event.respondWith(cacheFirst(req, CACHE_RUNTIME));
      return;
    }

    // JS/CSS – network-first under utvikling
    if (/\.(js|css)$/i.test(path)) {
      event.respondWith(networkFirst(req, CACHE_STATIC));
      return;
    }

    // Fallback: network-first
    event.respondWith(networkFirst(req, CACHE_RUNTIME));
    return;
  }

  // Cross-origin (kart-tiles, cdn): stale-while-revalidate i runtime
  event.respondWith(staleWhileRevalidate(req, CACHE_RUNTIME));
});
