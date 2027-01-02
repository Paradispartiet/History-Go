document.addEventListener("DOMContentLoaded", async () => {
  // No app state, map, quiz or background boot before authenticated entry.
  if (!window.HGLoginGate || !(await window.HGLoginGate.ready)) return;
  document.body?.classList.remove("hg-loaded", "hg-load-failed");

  const releaseQueuedToasts = gateToastsUntilAppReady();

  try {
    // Kritiske globale index-runtimescripts. Rekkefølgen er bevisst og eksplisitt:
    // kjernemoduler → kartmotor → lister/venstrepanel, slik at bootCritical
    // og initLeftPanel har det de trenger før de kjøres. js/map.js MÅ være lastet
    // (og MapLibre tilgjengelig via index.html) før bootCritical initialiserer kartet.
    // Progresjonsruntime FØR resten: placeIdAliases før state.js (state.js bruker
    // window.HGPlaceIds til ID-migrering), DomainRegistry + den rene domainRuntime-
    // hjelpefila før state.js, learningLog før
    // bootCritical (som kaller HGLearningLog.migrateLegacy), og state.js før
    // bootCritical (kart/nearby/quiz og miniProfile leser window.visited / visited_places).
    await safeRun("loadPlaceIdAliases", () => loadScriptOnce("js/core/placeIdAliases.js"));
    await safeRun("loadDomainRegistry", () => loadScriptOnce("js/DomainRegistry.js"));
    await safeRun("loadDomainRuntime", () => loadScriptOnce("js/core/domainRuntime.js"));
    await safeRun("assertRuntimeCategoryStorage", assertRuntimeCategoryStorage);
    await safeRun("loadLearningLog", () => loadScriptOnce("js/learningLog.js"));
    await safeRun("loadRuntimeHealth", () => loadScriptOnce("js/debug/HGRuntimeHealth.js"));
    await safeRun("loadRuntimeSmokeRunner", () => loadScriptOnce("js/debug/HGRuntimeSmokeRunner.js"));
    await safeRun("loadHGSocialSurfaceContract", () => loadScriptOnce("js/social/HGSocialSurfaceContract.js"));
    await safeRun("loadHGPublicProfileReadModel", () => loadScriptOnce("js/social/HGPublicProfileReadModel.js"));
    await safeRun("loadHGSocialSignals", () => loadScriptOnce("js/social/HGSocialSignals.js"));
    await safeRun("loadHGSocialSignalBridge", () => loadScriptOnce("js/social/HGSocialSignalBridge.js"));
    await safeRun("loadHGSocialDemo", () => loadScriptOnce("js/social/HGSocialDemo.js"));
    await safeRun("loadHGSocialDemoAdapter", () => loadScriptOnce("js/social/HGSocialDemoAdapter.js"));
    await safeRun("loadHGSocialDemoProfile", () => loadScriptOnce("js/social/HGSocialDemoProfile.js"));
    await safeRun("loadHGSocialDemoPanel", () => loadScriptOnce("js/social/HGSocialDemoPanel.js"));
    await safeRun("loadHGSocialMatchGraph", () => loadScriptOnce("js/social/HGSocialMatchGraph.js"));
    await safeRun("loadHGSocialMeetSupabaseClient", () => loadScriptOnce("js/social/HGSocialMeetSupabaseClient.js?v=20260913-social-ready1"));
    await safeRun("loadHGSocialMeetAdapter", () => loadScriptOnce("js/social/HGSocialMeetAdapter.js?v=20260913-place-status1-safety-v887-motes-receipt1-motes-json1-motes-alias1-aha-friends-v2"));
    await safeRun("loadHGSocialMeetProfileBridge", () => loadScriptOnce("js/social/HGSocialMeetProfileBridge.js?v=20261028-map-motes-optin1-motes-alias1"));
    await safeRun("loadHGSpotmeeting", () => loadScriptOnce("js/social/HGSpotmeeting.js"));
    await safeRun("loadHGSpotmeetingUI", () => loadScriptOnce("js/social/HGSpotmeetingUI.js?v=20261028-map-motes-optin1-db-recovery1-safety-v887-sendctx-v893-send-feedback-v913-aha-friends-v2"));
    await safeRun("loadHGSocialMeetUI", () => loadScriptOnce("js/social/HGSocialMeetUI.js?v=20260912-live-surfaces2-authoritative-inbox2-safety-v887-aha-friends-v1"));
    await safeRun("loadHGSpotmeetingPlaceCardDemo", () => loadScriptOnce("js/social/HGSpotmeetingPlaceCardDemo.js"));
    await safeRun("loadHGSocialMatchGraphPanel", () => loadScriptOnce("js/social/HGSocialMatchGraphPanel.js"));
    await safeRun("loadHGPublicProfilePreviewPanel", () => loadScriptOnce("js/social/HGPublicProfilePreviewPanel.js"));
    await safeRun("loadHGTodayActionRouter", () => loadScriptOnce("js/today/HGTodayActionRouter.js"));
    await safeRun("loadHGDailyObjectives", () => loadScriptOnce("js/objectives/HGDailyObjectives.js"));
    await safeRun("loadHGDailyProgressToast", () => loadScriptOnce("js/progress/HGDailyProgressToast.js"));
    await safeRun("loadHGDailyProgress", () => loadScriptOnce("js/progress/HGDailyProgress.js"));
    await safeRun("bindHGDailyProgress", () => window.HG_DailyProgress?.bind?.());
    await safeRun("loadHGTodayHub", () => loadScriptOnce("js/today/HGTodayHub.js"));
    await safeRun("loadHGTodayHubPanel", () => loadScriptOnce("js/today/HGTodayHubPanel.js"));
    await safeRun("loadRuntimeHealthPanel", () => loadScriptOnce("js/debug/HGRuntimeHealthPanel.js"));
    await safeRun("renderRuntimeHealthPanel", () => window.HG_RuntimeHealthPanel?.render?.());
    // Account readback MUST finish before state.js materializes visited/merit globals.
    await safeRun("loadAhaBridge", () => loadScriptOnce("js/aha.js"));
    await safeRun("restoreAccountProgress", () => window.HistoryGoAHAAuth?.ready);
    await safeRun("loadState", () => loadScriptOnce("js/state/state.js"));

    await safeRun("loadCategories", () => loadScriptOnce("js/core/categories.js"));
    await safeRun("loadGeo", () => loadScriptOnce("js/core/geo.js"));
    await safeRun("loadPos", () => loadScriptOnce("js/core/pos.js"));

    // ViewportManager MÅ lastes før boot-fast/bootCritical: bootCritical kaller
    // window.ViewportManager?.init?.() med optional chaining, så uten denne
    // lastingen hoppes kallet stille over. Da skaleres aldri .app-shell, og
    // hg-phone/hg-tablet settes aldri på <body> – mobilkompresjonen av header
    // og footer (css/miniProfile.css, css/footer.css, css/layout.css) slår
    // ikke inn, og innholdet skyves ut av skjermen på mobil.
    await safeRun("loadViewportManager", () => loadScriptOnce("js/core/viewportManager.js?v=20261230-compact-footer1"));
    await safeRun("loadDom", () => loadScriptOnce("js/ui/dom.js"));
    await safeRun("loadToast", () => loadScriptOnce("js/ui/toast.js"));
    await safeRun("loadOnboardingWelcome", () => loadScriptOnce("js/ui/onboarding-welcome.js?v=20261027-logo-home1-dismiss-race1"));
    await safeRun("loadNatureUnlockToast", () => loadScriptOnce("js/ui/nature-unlock-toast.js"));
    await safeRun("loadPersonPlaceUnlockToast", () => loadScriptOnce("js/ui/person-place-unlock-toast.js"));
    await safeRun("loadBadgeUnlockToast", () => loadScriptOnce("js/ui/badge-unlock-toast.js"));
    await safeRun("loadMap", () => loadScriptOnce("js/map.js?v=20261218-compact-overview-badges1-discovery-v7b-map-logos5-measured-labels3-labeltype1-approved-art2-overview2-city-art2-source-stable1-kart04-badges-kart05-art-kart06-spacing-kart08-labels-kart09-hit-kart10-source-style-stable-tier2-glow-valid-favsequence2-marker-image-frame1-dot-fallback-v3-lisboa-display-coordinate-v1-lambertseter-display-v1"));
    await safeRun("loadAhaMusicBridge", () => loadScriptOnce("js/integrations/aha-music.js"));
    await safeRun("loadNearbyPlaceSelector", () => loadScriptOnce("dist/web/nearbyPlaceSelector.js"));
    await safeRun("loadNearbyPlacesList", () => loadScriptOnce("dist/web/nearbyPlacesList.js?v=20261127-mobile1"));
    await safeRun("loadNearbyPeopleList", () => loadScriptOnce("dist/web/nearbyPeopleList.js?v=20270102-portrait-rights1"));
    await safeRun("loadLists", () => loadScriptOnce("js/ui/lists.js"));
    await safeRun("loadEventsRuntime", () => loadScriptOnce("js/events/events_loader.js?v=20261225-unified-area-v14"));

    // persistence.js etter lists.js: saveVisited() kaller renderCollection() (lists.js)
    // og bruker state.js-globalene (personDialogs/peopleCollected/merits). Må være
    // lastet før quiz/app-runtime trenger window.saveVisitedFromQuiz.
    await safeRun("loadPersistence", () => loadScriptOnce("js/state/persistence.js"));
    await safeRun("loadFavorites", () => loadScriptOnce("js/state/favorites.js"));
    // Existing accounts can have a persisted favorites-only flag from the
    // rollback period. Never start with an empty map when no favorites exist.
    await safeRun("restoreFavoriteMapSafely", () => {
      if (window.HGMap?.getFavoriteViewOnly?.() && !window.HGFavoritePlaces?.count?.()) {
        window.HGMap.setFavoriteViewOnly(false);
      }
    });
    // The footer's Notat and Observer buttons use these existing canonical
    // runtimes. They were not loaded by the app entry, so clicks silently did
    // nothing (Notat) or showed "ikke lastet" (Observer). Bind before the
    // first PlaceCard opens; do not create competing action/storage paths.
    await safeRun("loadPlaceInteractions", () => loadScriptOnce("js/ui/interactions.js"));
    await safeRun("loadObservations", () => loadScriptOnce("js/observations.js"));
    window.HGObservations?.init?.({ showToast: msg => window.showToast?.(msg) });
    // Statuslinjen i PlaceCard må kunne rendres ved aller første åpning.
    // Readeren lastes derfor før routeren, ikke som en post-ready-forbedring.
    await safeRun("loadProfileProgressReader", () => loadScriptOnce("js/progress/profileProgressReader.js"));

    await safeRun("loadNearbyDrawer", () => loadScriptOnce("js/ui/nearby-drawer.js"));
    await safeRun("loadNearbyFilters", () => loadScriptOnce("dist/web/nearbyFilters.js"));
    await safeRun("loadLeftPanelMode", () => loadScriptOnce("dist/web/leftPanelMode.js?v=20261230-compact-explore1"));
    await safeRun("loadNearbyFilterControls", () => loadScriptOnce("dist/web/nearbyFilterControls.js"));
    await safeRun("loadNearbyBadgesPanel", () => loadScriptOnce("dist/web/nearbyBadgesPanel.js"));
    await safeRun("loadLeftPanel", () => loadScriptOnce("dist/web/left-panel.js?v=20260912-live-surfaces2"));

    // PlaceCard-runtime: kjernen (LayerManager + bottomSheetController) før selve
    // place-card.js, og før MapView/AppRouter lastes – slik at window.openPlaceCard
    // (og collapse/expand-hookene som bruker LayerManager/bottomSheetController)
    // finnes når MapView.openPlace()/AppRouter forsøker å åpne et sted.
    await safeRun("loadLayerManager", () => loadScriptOnce("js/core/layerManager.js"));
    await safeRun("loadBottomSheetController", () => loadScriptOnce("js/core/bottomSheetController.js"));

    // PlaceCard og Mer info leser disse API-ene direkte. Loaderne må derfor være
    // opprettet før UI-runtime lastes; bootBackground initialiserer selve dataene.
    // Brands initialiseres i tillegg før router-start nedenfor fordi Brand-rundingen
    // rendres synkront når et sted åpnes, mens Fortellinger har egen async init.
    await safeRun("loadStories", () => loadScriptOnce("js/stories/stories_loader.js"));
    await safeRun("loadBrands", () => loadScriptOnce("js/brands/brands_loader.js"));
    await Promise.all([
      safeRun("loadPeoplePortraits", () => loadScriptOnce("js/data/people-portraits.js?v=20261212-people-portraits17")),
      safeRun("loadPlaceOpenLoader", () => loadScriptOnce("js/data/place-open-loader.js?v=20261229-lisboa-display-coordinate-v1-lambertseter-display-v1"))
    ]);
    await safeRun("loadPopupUtils", () => loadScriptOnce("js/ui/popup-utils.js?v=20261230-people-directory3-20270102-portrait-rights1"));
    // Leksikon-hubben rendrer Wonderkammer-rader med data-wonderkammer-entry;
    // entry-handleren må derfor være lastet før brukeren kan klikke dem.
    await safeRun("loadWonderkammerEntry", () => loadScriptOnce("js/ui/wonderkammer-entry.js"));
    await safeRun("loadPlaceCard", () => loadScriptOnce("js/ui/place-card.js?v=20261114-badge-rim-class1-20261214-badge-identity1-20261230-aha-notes1-diagrams-pt1-20270102-people-credit1-20270102-portrait-rights1-details-pt1-tasks-pt1-place-label-v922-criciuma-header-pt-v1044-muzoo-v1077"));
    await safeRun("loadPlaceCardReader", () => loadScriptOnce("js/ui/place-card-reader.js?v=20261102-visible-layout6"));
    await safeRun("loadPlaceOnsiteSurface", () => loadScriptOnce("js/ui/place-onsite-surface.js?v=20261225-unified-area-v14-place-label-v922"));
    await safeRun("loadMicroPlaceCard", () => loadScriptOnce("js/ui/micro-place-card.js"));
    await safeRun("loadPlacePopupV2", () => loadScriptOnce("js/ui/place-popup-v2.js?v=20270102-portrait-rights1"));
    await safeRun("loadPlacePopupTabs", () => loadScriptOnce("js/ui/place-popup-tabs.js?v=20261225-criciuma-details-pt2-media-pt1-source-figure-v984"));

    // Leksikon-runtime: leksikon_loader.js definerer window.HGLeksikon og patcher
    // window.openPlaceCard, så den må lastes etter place-card.js (som definerer
    // window.openPlaceCard), men før brukeren rekker å åpne/bruke PlaceCard – ellers
    // mangler window.HGLeksikon.openPlace når #pcLeksikonIcon klikkes.
    await safeRun("loadLeksikon", () => loadScriptOnce("js/leksikon/leksikon_loader.js?v=20261225-criciuma-leksikon-pt1"));

    // Debatt-runtime: debates_loader.js definerer window.HGDebatesContent og patcher
    // window.openPlaceCard (Debatter her-knapp). Lastes etter place-card.js, og før
    // AppRouter kan route til #/debate.
    await safeRun("loadDebates", () => loadScriptOnce("js/debates/debates_loader.js"));

    // Epoke-runtime + tidsresolver + PlaceCard-epoke-UI.
    // epoker-runtime.js bygger window.EPOKER_INDEX og eksponerer
    // window.HGEpokerRuntime.ready; time-resolver.js gir
    // window.HGTimeResolver.resolvePlaceTime; place-card-epoke.js patcher
    // window.openPlaceCard trygt for å vise en epokelinje i #pcMeta. Lastes
    // etter place-card.js (og leksikon) slik at wrapper-patchen finner
    // window.openPlaceCard, og før brukeren rekker å åpne et sted.
    await safeRun("loadEpokerRuntime", () => loadScriptOnce("js/epoker-runtime.js"));
    await safeRun("loadTimeResolver", () => loadScriptOnce("js/time-resolver.js"));
    await safeRun("loadPlaceCardEpoke", () => loadScriptOnce("js/ui/place-card-epoke.js?v=20261226-20270102-portrait-rights1-place-label-v922-criciuma-header-pt-v1044"));
    await safeRun("loadPlaceCardStatusSurface", () => loadScriptOnce("js/ui/place-card-status-surface.js?v=20261102-visible-layout6-20270102-people-credit1-20270102-portrait-rights1-details-pt3-remount1-place-label-v922-source-figure-v984-map-credit1-muzoo-v1077-fossveien-river-v11"));

    await safeRun("LayerManager.init", () => window.LayerManager?.init?.());
    await safeRun("bottomSheetController.init", () => window.bottomSheetController?.init?.());

    // DataHub MÅ lastes før boot-fast/bootCritical: boot-fast sin
    // loadPlacesCritical() bruker window.DataHub.loadPlacesBase (manifest/places_index)
    // som datakilde. Uten DataHub faller den tilbake til utdaterte PLACE_FILES_FALLBACK-
    // stier som ikke matcher dagens place-struktur, og window.PLACES ender som [].
    await safeRun("loadDataHub", () => loadScriptOnce("js/dataHub.js"));
    await safeRun("loadCoordinateOverrides", () => loadScriptOnce("js/geo/place-coordinate-overrides.js"));

    // Europakaravanen-runtime: laster data/karavaner uten UI-sideeffekter og
    // eksponerer window.HG_CARAVAN + debug-helper. Kjøres best effort slik at
    // appen fortsatt starter hvis karavane-filene ikke finnes i en deploy.
    await safeRun("loadCaravanRuntime", () => loadScriptOnce("js/caravan-loader.js"));
    await safeRun("loadCaravanData", () => window.HGCaravanLoader?.load?.({ cache: "no-store" }));
    await safeRun("loadCaravanProgress", () => loadScriptOnce("js/caravan-progress.js"));
    await safeRun("loadCaravanResources", () => loadScriptOnce("js/caravan-resources.js"));
    await safeRun("loadCaravanEventLog", () => loadScriptOnce("js/caravan-event-log.js"));
    await safeRun("loadCaravanConsequences", () => loadScriptOnce("js/caravan-consequences.js"));
    await safeRun("loadCaravanDiary", () => loadScriptOnce("js/caravan-diary.js"));
    await safeRun("loadCaravanBadges", () => loadScriptOnce("js/caravan-badges.js"));
    await safeRun("loadCaravanPanel", () => loadScriptOnce("js/ui/caravan-panel.js"));

    await safeRun("loadPlaceCardQuizcardsPatch", () => loadScriptOnce("js/ui/place-card-quizcards-patch.js?v=20261018-footer-actions2"));

    // Disse lastes fra app-entry for å slippe å gjøre index.html mer skjør.
    await safeRun("loadBootFast", () => loadScriptOnce("js/boot-fast.js"));
    await safeRun("loadMapView", () => loadScriptOnce("js/views/MapView.js?v=20261214-quiz-target1-centered-place-v987-lisboa-display-coordinate-v1-lambertseter-display-v1"));
    await safeRun("loadAppRouter", () => loadScriptOnce("js/router/AppRouter.js"));

    // Critical boot gjør bare index brukbar: kart + places_index + markører.
    // Fallback til gammel boot() beholdes hvis boot-fast.js ikke er lastet.
    await safeRun("bootCritical", window.bootCritical || window.boot);
    // Mount only a small button beside the existing badge selector; no
    // full-page overlay or global pointer capture. Keep profile map untouched.
    // The picker is optional. A missing or stale UI asset must NEVER stop
    // appReady or interfere with map, header, footer or PlaceCard actions.
    await safeRun("loadHomeFavoriteMapPicker", async () => {
      try {
        await loadScriptOnce("js/ui/home-favorite-map-picker.js?v=20261111-safe-map1-kart10-touch-sequence-v2-dot-fallback-v3");
        window.HGHomeFavoriteMapPicker?.init?.();
      } catch (error) {
        console.warn("[HGHomeFavoriteMapPicker] optional control unavailable", error);
      }
    });
    // Brand-rundingen rendres synkront når et sted åpnes. Gjør derfor de tre
    // canonicale Brand-kildene klare før appReady/kartet kan åpne første PlaceCard.
    await safeRun("initBrandsBeforeAppReady", async () => {
      try {
        return await window.HGBrands?.init?.();
      } catch (error) {
        console.warn("[initBrandsBeforeAppReady] optional Brands data failed", error);
        return undefined;
      }
    });
    await safeRun("loadAhaMusicData", () => window.HGAhaMusic?.load?.());
    await safeRun("wireMapPlacePopupInMapMode", wireMapPlacePopupInMapMode);

    // Profilruntime lastes eksplisitt fra app-entry (samme kanal som resten av
    // index-runtime) så index.html slipper flere <script>-tagger. Rekkefølgen er
    // bevisst: aha.js (AHA-bro) før profileIdentity.js, og profileIdentity.js før
    // mini-profile.js – fordi ProfileIdentity eier #miniName/profilnavnet, mens
    // mini-profile.js bare rendrer statistikk. i18n.js finnes allerede fra index.html.
    await safeRun("loadProfileIdentity", () => loadScriptOnce("js/profileIdentity.js"));
    // The same bridge was loaded before Spotmeeting UI above. Re-render after
    // ProfileIdentity is available, but do not download and install a second
    // copy with an older cache key (it duplicates listeners and can block boot).
    await safeRun("refreshSocialMeetProfileAfterIdentity", () => {
      const bridge = window.HG_SocialMeetProfileBridge;
      bridge?.render?.();
      if (bridge?.backendConfigured?.()) {
        void Promise.resolve(bridge.refresh?.()).catch(error => {
          if (window.DEBUG) console.warn("[SocialMeet] late profile refresh failed", error);
        });
      }
    });
    await safeRun("loadMiniProfile", () => loadScriptOnce("js/ui/mini-profile.js?v=20270102-portrait-rights1"));

    await safeRun("initMiniProfile", window.initMiniProfile);
    await safeRun("wireMiniProfileLinks", window.wireMiniProfileLinks);
    await safeRun("initLeftPanel", window.initLeftPanel);
    await safeRun("wireBackgroundLeftPanelRerenders", wireBackgroundLeftPanelRerenders);

    // Lett sanity check: ikke marker appen som frisk hvis kritiske index-deler
    // (kartmotor eller venstrepanel) mangler. Feilen skal ikke skjules bak "hg-loaded".
    const runtimeError = assertCriticalIndexRuntime();
    if (runtimeError) throw runtimeError;

    // Keep loading UI until every required first-route runtime is available.
    // appReady listeners start optional post-ready scripts; firing them here
    // competes with the remaining critical script loads and permits early taps.
    window.__HG_BOOT_STAGE__ = "firstRouteDependencies";

    // QuizEngine lastes fra app-entry (samme kanal som resten av index-runtime).
    // Må være tilgjengelig før AppRouter kan route til #/quiz, og før bootBackground
    // kjører QuizEngine.init i boot-fast sin bakgrunnsfase. Kartet er allerede booted
    // (bootCritical), så dette blokkerer ikke kart/nearby.
    // hg_unlocks.js FØR quizzes.js: quizzes.js kaller window.HGUnlocks.recordFromQuiz
    // ved riktig svar, og recordFromQuiz dispatcher updateProfile (miniProfile-refresh).
    await safeRun("loadHGUnlocks", () => loadScriptOnce("js/hg_unlocks.js"));
    await safeRun("loadHGDebates", () => loadScriptOnce("js/hgDebates.js"));
    await safeRun("loadHGReads", () => loadScriptOnce("js/hgReads.js"));
    await safeRun("loadQuizAnswerShuffle", () => loadScriptOnce("js/quiz/answer-shuffle.js"));
    await safeRun("loadQuizzes", () => loadScriptOnce("js/quizzes.js?v=20261214-quiz-target1-20270102-portrait-rights1"));

    // QuizEngine må bindes til det ekte app-API-et (window.PLACES) FØR routeren
    // kan route til #/quiz; ellers bruker QuizEngine fortsatt default null-API
    // og finner ikke stedet ("Fant verken person eller sted").
    await safeRun("initQuizEngine", () => window.initQuizEngine?.());

    // NextUp må være klar før AppRouter åpner første sted. Hvis routeren starter først,
    // kan PlaceCard bli åpnet mens HGNavigator fortsatt mangler; da blir tri aldri bygget
    // for det første stedet, og den globale historiske ruten blir stående alene.
    await safeRun("loadNextUpRuntime", async () => {
      await loadScriptOnce("js/hgNavigator.js");
      await loadScriptOnce("js/nextUpRuntime.js");
    });
    // A place may be selected as soon as the router starts. Ensure the Rute
    // action has its existing navigation API from the very first selection.
    await safeRun("loadHistoricalRoutesRuntime", () => loadScriptOnce("js/historical-routes.js"));
    await safeRun("loadRoutesRuntime", () => loadScriptOnce("js/routes.js?v=20261017-footer-actions1"));

    // Keep readiness events adjacent: all quiz, NextUp and route APIs have
    // loaded before consumers or onboarding can observe appReady.
    if (typeof window.HGAppRouter?.start !== "function") {
      throw new Error("AppRouter mangler før første navigasjon");
    }
    window.__HG_BOOT_STAGE__ = "firstRouteStart";
    markAppReady();
    await safeRun("HGAppRouter.start", () => window.HGAppRouter.start());
    if (window.__HG_ROUTER_STARTED__ !== true) {
      throw new Error("AppRouter signaliserte ikkje klar navigasjon");
    }
    window.__HG_BOOT_STAGE__ = "interactive";
    window.HistoryGoAHAAuth?.startAutosave?.();
    releaseQueuedToasts();

    // Ikke blokker app-ready på søk/tunge bakgrunnsdata. Ruteruntime må derimot
    // finnes før HGRoutes.init planlegges.
    runAfterReady("loadGlobalSearch", () => loadScriptOnce("js/ui/search.js"));
    runAfterReady("HGRoutes.init", () => window.HGRoutes?.init?.());
    runAfterReady("bootBackground", window.bootBackground);

    if (window.HGPos?.request) {
      runAfterReady("HGPos.request", window.HGPos.request);
    }
  } catch (e) {
    markAppFailed(e);
  }
});

async function safeRun(label, fn) {
  if (typeof fn !== "function") return undefined;

  try {
    return await fn();
  } catch (e) {
    console.error(`[${label}]`, e);
    window.__HG_LAST_ERROR__ = {
      label,
      message: String(e?.message || e),
      stack: e?.stack || null
    };
    throw e;
  }
}

function loadScriptOnce(src) {
  const url = String(src || "").trim();
  if (!url) return Promise.reject(new Error("Missing script src"));

  window.__HG_SCRIPT_PROMISES__ = window.__HG_SCRIPT_PROMISES__ || Object.create(null);
  if (window.__HG_SCRIPT_PROMISES__[url]) return window.__HG_SCRIPT_PROMISES__[url];

  window.__HG_SCRIPT_PROMISES__[url] = new Promise((resolve, reject) => {
    let settled = false;
    let timer;
    const finish = (error, script) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(script);
    };
    const fail = () => finish(new Error(`Kunne ikke laste script: ${url}`));
    timer = setTimeout(() => {
      finish(new Error(`Tidsavbrudd ved lasting av script: ${url}`));
    }, 30000);

    const existing = Array.from(document.scripts || []).find(script => {
      const attr = script.getAttribute("src") || "";
      if (!attr) return false;
      try {
        return new URL(attr, document.baseURI).href === new URL(url, document.baseURI).href;
      } catch {
        return attr === url;
      }
    });

    const loaded = script => {
      script.dataset.hgLoaded = "1";
      finish(null, script);
    };
    if (existing) {
      if (existing.dataset.hgLoaded === "1") {
        finish(null, existing);
        return;
      }
      existing.addEventListener("load", () => loaded(existing), { once: true });
      existing.addEventListener("error", fail, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = url;
    script.defer = true;
    script.onload = () => loaded(script);
    script.onerror = fail;
    try {
      document.head.appendChild(script);
    } catch (error) {
      finish(error);
    }
  });

  return window.__HG_SCRIPT_PROMISES__[url];
}

function assertRuntimeCategoryStorage() {
  if (!window.DEBUG) return;

  try {
    const merits = JSON.parse(localStorage.getItem("merits_by_category") || "{}");
    if (
      merits &&
      typeof merits === "object" &&
      Object.prototype.hasOwnProperty.call(merits, "popkultur") &&
      Object.prototype.hasOwnProperty.call(merits, "populaerkultur")
    ) {
      console.warn(
        "[domain runtime] merits_by_category contains both popkultur and populaerkultur; " +
        "runtime writes must use populaerkultur. Existing data was not changed."
      );
    }
  } catch (err) {
    console.warn("[domain runtime] could not inspect merits_by_category", err);
  }
}

function assertCriticalIndexRuntime() {
  const missing = [];

  if (typeof window.maplibregl === "undefined") {
    missing.push("maplibregl (MapLibre GL JS) – sjekk <script>/<link> for maplibre-gl i index.html");
  }

  if (typeof window.HGMap !== "object" || !window.HGMap) {
    missing.push("HGMap (js/map.js) – kartmotoren er ikke lastet");
  }

  const mapElement = document.getElementById("map");
  const mapExplicitlyUnavailable = mapElement?.dataset?.mapUnavailable === "1";
  if (!window.MAP && !window.HGMap?.getMap?.() && !mapExplicitlyUnavailable) {
    missing.push("MAP – kartet ble ikke initialisert (window.HGMap.initMap krever maplibregl)");
  }

  if (typeof window.initLeftPanel !== "function") {
    missing.push("initLeftPanel (js/ui/left-panel.js) – venstrepanelet er ikke lastet");
  }

  // Index-layoutkontrakt: app-shell-modellen som CSS (css/layout.css) og
  // ViewportManager (js/core/viewportManager.js) forventer. Mangler ett av
  // disse lagene, faller det skalerte design-canvaset eller full-bleed-lagene
  // sammen – da skal appen feile synlig, ikke late som den er frisk.
  if (!document.querySelector(".app-shell")) {
    missing.push(".app-shell – det skalerte design-canvaset mangler (ViewportManager.init finner det ikke)");
  }

  if (typeof window.ViewportManager?.init !== "function") {
    missing.push("ViewportManager (js/core/viewportManager.js) – viewport-/skaleringsmotoren er ikke lastet, hg-phone/hg-tablet og app-shell-skalering uteblir");
  }

  if (!document.getElementById("mapLayer")) {
    missing.push("#mapLayer – full-bleed kartlag mangler i DOM");
  }

  if (!document.getElementById("nearbyList")) {
    missing.push("#nearbyList – Nearby-containeren mangler i DOM");
  }

  if (!document.getElementById("placeCard")) {
    missing.push("#placeCard – PlaceCard-laget mangler i DOM");
  }

  if (!document.querySelector(".app-footer")) {
    missing.push(".app-footer – footer-handlingslinjen mangler");
  }

  if (missing.length === 0) return null;

  const error = new Error(
    "Kritiske index-runtimedeler mangler:\n- " + missing.join("\n- ")
  );
  console.error("[index runtime sanity check]", error.message);
  window.__HG_INDEX_RUNTIME_MISSING__ = missing;
  return error;
}

function markAppReady() {
  document.body?.classList.remove("hg-load-failed");
  document.body?.classList.add("hg-loaded");
  window.__HG_APP_READY__ = true;

  try {
    window.dispatchEvent(new CustomEvent("hg:appReady", {
      detail: { ready: true, ts: Date.now() }
    }));
  } catch {}
}

function markAppFailed(error) {
  console.error("[app startup failed]", error);

  window.__HG_APP_READY__ = false;
  window.__HG_APP_LOAD_ERROR__ = {
    message: String(error?.message || error),
    stack: error?.stack || null
  };

  document.body?.classList.add("hg-load-failed");
}

function gateToastsUntilAppReady() {
  const originalShowToast = window.showToast;
  const queue = [];
  let released = false;

  if (typeof originalShowToast !== "function") {
    return () => {};
  }

  window.showToast = function gatedShowToast(message, ...args) {
    if (released) {
      return originalShowToast.call(this, message, ...args);
    }

    queue.push({ message, args });
    return undefined;
  };

  return function releaseQueuedToasts() {
    released = true;
    window.showToast = originalShowToast;

    while (queue.length) {
      const item = queue.shift();
      originalShowToast.call(window, item.message, ...item.args);
    }
  };
}

function runAfterReady(label, task) {
  if (typeof task !== "function") return;

  const runner = () => {
    Promise.resolve()
      .then(task)
      .catch(err => console.warn(`[${label}]`, err));
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(runner, { timeout: 1200 });
  } else {
    setTimeout(runner, 0);
  }
}

function wireBackgroundLeftPanelRerenders() {
  if (window.__HG_BACKGROUND_LEFT_PANEL_RERENDERS_WIRED__) return;
  window.__HG_BACKGROUND_LEFT_PANEL_RERENDERS_WIRED__ = true;

  const rerender = () => {
    try {
      if (typeof window.rerenderActiveLeftPanelMode === "function") {
        window.rerenderActiveLeftPanelMode();
      } else {
        window.renderNearbyPlaces?.();
      }
      window.renderCollection?.();
      window.initLeftPanel?.();
    } catch (err) {
      console.warn("[wireBackgroundLeftPanelRerenders]", err);
    }
  };

  window.addEventListener("hg:placesUpdated", rerender);
  window.addEventListener("hg:visitedUpdated", rerender);
  window.addEventListener("storage", (event) => {
    if (event.key === "visited_places" || event.key === "visited") rerender();
  });
}

function wireMapPlacePopupInMapMode() {
  if (window.__HG_MAP_PLACE_POPUP_WIRED__) return;
  window.__HG_MAP_PLACE_POPUP_WIRED__ = true;

  window.addEventListener("hg:place-selected", async (event) => {
    const selectedEvent = /** @type {CustomEvent<{ place?: unknown }>} */ (event);
    const place = selectedEvent?.detail?.place;
    if (!place) return;

    const routerMode = String(window.HGAppRouter?.currentMode || "").toLowerCase();
    const hash = String(window.location.hash || "").toLowerCase();
    const isMapMode = routerMode === "map" || hash === "#/map" || hash === "#map" || hash === "";
    if (!isMapMode) return;

    if (typeof window.openPlaceCard === "function") {
      await window.openPlaceCard(place);
    }
  });
}
