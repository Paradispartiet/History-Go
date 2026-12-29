// js/Civication/systems/civicationDayFlow.js
// CivicationDayFlow — controller for LIVSRYTMEN gjennom et døgn.
//
// Prinsipp (se js/Civication/README.md «To rytmer»):
//   Civication har to rytmer:
//     - Døgnrytme: privat livsfase (morgen, lunsj, middag, kveld, natt/dagslutt)
//     - Arbeidsrytme: jobbøkt hos arbeidsgiver
//   Jobbinnhold lever i arbeidsrytmen, ikke i alle døgnfaser.
//
// DayFlow eier ikke tid (CivicationCalendar) og ikke mailene
// (CivicationDailyMailBuilder). Den vet hvor i livsrytmen spilleren er, om det
// finnes en aktiv jobb, og om dagens arbeidsdag er fullført — og oversetter det
// til én tydelig neste handling: i morgenfasen med aktiv, ufullført arbeidsdag
// er neste handling «Gå til jobb».

(function () {
  "use strict";

  // Private døgnfaser eier livsrytmen og skal ALDRI inneholde jobbmailer.
  const PRIVATE_PHASES = ["morning", "lunch", "afternoon", "dinner", "evening", "day_end"];
  // Arbeidsfaser eier jobbøkten; det er her arbeidsdag-mailene lever.
  const WORK_PHASES = ["forenoon", "workday"];

  function norm(value) {
    return String(value == null ? "" : value).trim();
  }

  function calendar() {
    return window.CivicationCalendar || null;
  }

  function workday() {
    return window.CivicationWorkdayRuntime || null;
  }

  function getActive() {
    return window.CivicationState?.getActivePosition?.() || null;
  }

  function getCurrentPhase() {
    return norm(calendar()?.getPhase?.()) || "morning";
  }

  function isPrivatePhase(phase) {
    return PRIVATE_PHASES.includes(norm(phase));
  }

  function isWorkPhase(phase) {
    return WORK_PHASES.includes(norm(phase));
  }

  function hasActiveJob(active) {
    const wr = workday();
    if (wr?.hasActiveJob) return wr.hasActiveJob(active || getActive());
    const pos = active || getActive();
    return !!(pos && norm(pos.career_id));
  }

  function isWorkdayCompletedToday() {
    return workday()?.isWorkdayCompletedToday?.() === true;
  }

  function getEmployerId(active) {
    return workday()?.getEmployerId?.(active || getActive()) || "";
  }

  // Neste handling i livsrytmen. I morgenfasen med aktiv jobb som ennå ikke er
  // gjort i dag: gå til jobb. Ellers driver de private fasene seg selv.
  function getNextAction(state) {
    const s = state || getFlowState();
    if (s.current_day_phase === "morning" && s.has_active_job && !s.workday_completed_today) {
      return "go_to_work";
    }
    if (s.has_active_job && isWorkPhase(s.current_day_phase) && !s.workday_completed_today) {
      return "continue_workday";
    }
    return "continue_day";
  }

  function getFlowState() {
    const active = /** @type {any} */ (getActive());
    const phase = getCurrentPhase();
    const state = {
      current_day_phase: phase,
      is_private_phase: isPrivatePhase(phase),
      is_work_phase: isWorkPhase(phase),
      has_active_job: hasActiveJob(active),
      workday_completed_today: isWorkdayCompletedToday(),
      employer_id: getEmployerId(active),
      role_title: norm(active?.title)
    };
    state.next_action = getNextAction(state);
    return state;
  }

  const MUSEUM_WORKPLACES = [
    { id: "munch_museet", name: "MUNCH", nearby: { id: "deichman_bjorvika", name: "Deichman Bjørvika", activity: "library_read" } },
    { id: "nasjonalmuseet", name: "Nasjonalmuseet", nearby: { id: "radhusplassen", name: "Rådhusplassen", activity: "outdoor" } }
  ];

  const CLEANING_WORKPLACES = [
    { id: "lilleborg_fabrikker", name: "Lilleborg", nearby: { id: "myralokka", name: "Myraløkka", activity: "outdoor" } }
  ];

  function workplacePilot(active) {
    if (!active) return null;
    const scope = window.CivicationWorkdayRuntime?.getRoleScope?.(active)
      || active.role_scope || active.role_key || active.role_id;
    if (active.career_id === "kunst" && scope === "kunst_publikum_og_formidling") {
      return { source: "museum_commute_pilot", options: MUSEUM_WORKPLACES,
        prompt: "Velg et simulert arbeidssted for museumsjobben." };
    }
    if (active.career_id === "naeringsliv" && scope === "renholder") {
      return { source: "renholder_commute_pilot", options: CLEANING_WORKPLACES,
        prompt: "Vil du gå til jobb på kartet? Du kan legge renholdervaktene til et simulert arbeidssted på Lilleborg." };
    }
    return null;
  }

  function hasAssignedWorkplace(active) {
    return active?.place_id || active?.brand_place_id || active?.workplace_place_id
      || active?.employer_context?.place_id || active?.employer_context?.placeId
      || active?.employer_context?.sourcePlaceId;
  }

  function shiftStartedToday() {
    const runtime = workday()?.getRuntime?.();
    if (!runtime) return workday()?.isWorkdayActive?.() === true;
    const day = calendar()?.getClock?.()?.dayIndex;
    // A prior day's non-reset active flag must not suppress today's commute.
    return runtime.active === true && Number.isInteger(day) && runtime.started_date === `calendar-day:${day}`;
  }

  function mappedWorkplace(active = getActive()) {
    const pilot = workplacePilot(active);
    if (!pilot || active?.employer_context?.source !== pilot.source) return null;
    return pilot.options.find(place => place.id === active.employer_context.place_id) || null;
  }

  function selectMappedWorkplace(id) {
    const active = /** @type {any} */ (getActive());
    const pilot = workplacePilot(active);
    const place = pilot?.options.find(p => p.id === id);
    if (!place || getCurrentPhase() !== "morning" || isWorkdayCompletedToday()
        || shiftStartedToday() || hasAssignedWorkplace(active)
        || (pilot.source === "renholder_commute_pilot" && (active.brand_id || active.employer_id))) return false;
    window.CivicationState.setActivePosition({
      ...active,
      ...(pilot.source === "museum_commute_pilot" ? { employer_name: place.name } : {}),
      place_id: place.id,
      employer_context: { ...active.employer_context, place_id: place.id, source: pilot.source }
    });
    window.dispatchEvent(new Event("updateProfile"));
    return true;
  }

  function workplaceArrivalPending(active = getActive()) {
    const place = mappedWorkplace(active);
    if (!place) return false;
    const clock = calendar()?.getClock?.();
    const location = window.CivicationTravelState?.getCurrentLocation?.();
    return !Number.isInteger(clock?.dayIndex) || !Number.isInteger(clock?.currentMinutes)
      || location?.status !== "arrived" || location.dayIndex !== clock.dayIndex
      || location.placeId !== place.id || !Number.isInteger(location.calendarMinute)
      || location.calendarMinute > clock.currentMinutes;
  }

  function isMorningWorkCommute(placeId) {
    if (getCurrentPhase() !== "morning" || mappedWorkplace()?.id !== placeId
        || !workplaceArrivalPending()) return false;
    const current = window.CivicationNextActionSelector?.getCurrent?.();
    return current?.slot === "go_to_work" && !current.isStoryCheckpoint;
  }

  function openWorkCommute() {
    const place = mappedWorkplace();
    if (!place || !isMorningWorkCommute(place.id)) return false;
    const map = /** @type {any} */ (window).CivicationSpatialDayBridge;
    return map?.openPlannedPlace?.({ place_id: place.id, label: place.name, purpose: "commute" }) === true;
  }

  // These are simulated workplaces, not jobs at the real locations. A
  // generic older save stays generic until the player deliberately chooses.
  function shiftStartMinute() {
    return calendar()?.getPhaseEndMinute?.("morning") ?? null;
  }

  function minuteLabel(minute) {
    return `${String(Math.floor(minute / 60)).padStart(2, "0")}.${String(minute % 60).padStart(2, "0")}`;
  }

  function shiftStartLabel() {
    const anchor = shiftStartMinute();
    const now = calendar()?.getClock?.()?.currentMinutes;
    return Number.isInteger(anchor) && Number.isInteger(now) && now < anchor
      ? `Vent til kl. ${minuteLabel(anchor)} og start vakta` : "Start vakta";
  }

  function renderWorkCommute() {
    const doc = window.document;
    const heading = doc?.getElementById?.("civiDayHeading");
    if (!heading) return;
    const active = /** @type {any} */ (getActive());
    const place = mappedWorkplace(active);
    const existing = doc.getElementById("civiMuseumCommute");
    const pilot = workplacePilot(active);
    const canChoose = pilot && !hasAssignedWorkplace(active)
      && (pilot.source !== "renholder_commute_pilot" || !(active.brand_id || active.employer_id));
    if (getCurrentPhase() !== "morning" || isWorkdayCompletedToday() || shiftStartedToday()
        || (!place && !canChoose)) {
      existing?.remove();
      return;
    }
    const current = window.CivicationNextActionSelector?.getCurrent?.();
    const ready = current?.slot === "go_to_work" && !current.isStoryCheckpoint;
    const builder = window.CivicationDailyMailBuilder;
    const canPrepareDay = place && !current && typeof builder?.startToday === "function"
      && builder.hasBuiltDayForActiveRole?.() === false;
    const arrived = place && !workplaceArrivalPending(active);
    const layer = window.CivicationHistoryGoPlaceLayer;
    const travel = window.CivicationTravelState;
    const destination = place && !arrived ? layer?.getCatalogPlace?.(place.id) : null;
    const quote = destination ? travel?.previewMapTravel?.(destination) : null;
    const minutes = quote?.durationMinutes ?? (place && travel?.estimateMapTravelMinutes?.(place.id));
    const anchor = shiftStartMinute();
    const now = calendar()?.getClock?.()?.currentMinutes;
    const origin = !quote?.resume && quote?.fromName ? `Fra ${quote.fromName} til ${place.name}` : null;
    const estimate = Number.isInteger(minutes) && minutes > 0
      ? ` Ca. ${minutes} min ${quote?.resume ? "igjen " : ""}til fots.` : "";
    const departure = estimate && Number.isInteger(anchor) && Number.isInteger(now)
      ? (now + minutes > anchor ? " Du rekker ikke vaktstart til fots nå."
        : ready && now + minutes === anchor ? ` Gå nå for å rekke vaktstart kl. ${minuteLabel(anchor)} (ganganslag).`
        : ` Dra senest kl. ${minuteLabel(anchor - minutes)} (ganganslag).`) : "";
    const label = place ? (arrived ? `Du er framme ved ${place.name}. `
      + (Number.isInteger(anchor) && now < anchor ? `Vakta starter kl. ${minuteLabel(anchor)}.` : "Du kan starte vakta.")
      : `${origin || `Arbeidssted: ${place.name}`}.${estimate}${departure}`
        + (ready ? "" : canPrepareDay ? " Dagens oppgaver må lastes inn før du drar."
          : " Gjør ferdig morgenens valg før du drar.")) : pilot.prompt;
    const signature = JSON.stringify([pilot?.source, place?.id, label, ready, arrived, canPrepareDay]);
    if (existing?.dataset.signature === signature) return;
    const section = existing || doc.createElement("section");
    section.id = "civiMuseumCommute";
    section.className = "civi-day-detours";
    section.setAttribute("aria-label", "Arbeidsreise");
    section.dataset.signature = signature;
    const description = doc.createElement("p");
    description.textContent = label;
    const previouslyFocused = section.contains(doc.activeElement);
    section.replaceChildren(description);
    function add(text, click, disabled = false) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "civi-btn";
      button.textContent = text;
      button.disabled = disabled;
      button.addEventListener("click", click);
      section.append(button);
    }
    if (!place) for (const option of pilot.options) {
      add(pilot.source === "renholder_commute_pilot" ? "Velg Lilleborg som arbeidssted" : option.name,
        () => selectMappedWorkplace(option.id));
    }
    else if (canPrepareDay) add("Klargjør arbeidsdagen", () => window.CivicationNextActionUI?.open?.());
    else if (!arrived) add("Vis arbeidssted på kartet", openWorkCommute, !ready);
    else add("Åpne vaktstart", () => window.CivicationNextActionUI?.open?.(), !ready);
    if (!existing) heading.after(section);
    const nextFocus = /** @type {HTMLButtonElement | null} */ (section.querySelector("button:not(:disabled)"));
    if (previouslyFocused) nextFocus?.focus();
    if (place && !arrived && !Number.isInteger(minutes) && layer?.getPlaces?.() === null) layer.ensureLoaded?.();
  }

  function afterShiftWorkplace() {
    const active = /** @type {any} */ (getActive());
    const workplace = mappedWorkplace(active);
    if (!workplace || !isWorkdayCompletedToday() || workplaceArrivalPending(active)
        || !["lunch", "afternoon", "dinner", "evening"].includes(getCurrentPhase())
        || window.CivicationTravelState?.getActiveMapTrip?.()) return null;
    return workplace;
  }

  function afterShiftActivity(placeId) {
    const workplace = mappedWorkplace();
    const clock = calendar()?.getClock?.();
    const travel = window.CivicationTravelState;
    const location = travel?.getCurrentLocation?.();
    if (!workplace || workplace.nearby.id !== placeId || !isWorkdayCompletedToday()
        || !["lunch", "afternoon", "dinner", "evening"].includes(getCurrentPhase())
        || travel?.getActiveMapTrip?.() || !Number.isInteger(clock?.dayIndex)
        || !Number.isInteger(clock?.currentMinutes) || location?.status !== "arrived"
        || location.dayIndex !== clock.dayIndex || location.placeId !== placeId
        || !Number.isInteger(location.calendarMinute) || location.calendarMinute > clock.currentMinutes) return null;
    return workplace.nearby.activity;
  }

  function afterShift(workplace = afterShiftWorkplace()) {
    // A walk is optional. Do not promise a pause at the destination while
    // the same shared scheduler says a task or meeting still comes first.
    const map = /** @type {any} */ (window).CivicationSpatialDayBridge;
    if (!workplace || map?.canTakeAfterShiftPause?.() === false) return null;
    const destination = workplace.nearby;
    const minutes = window.CivicationTravelState?.estimateMapTravelMinutes?.(destination.id);
    if (!Number.isInteger(minutes) || minutes < 1) return null;
    return { workplace: workplace.name, destination, minutes };
  }

  function openAfterShift() {
    const plan = afterShift();
    if (!plan) return false;
    const map = /** @type {any} */ (window.CivicationSpatialDayBridge);
    const route = map?.afterShiftRoutePlan?.();
    if (route?.appointment && !route.detour.ok) return false;
    return map?.openPlannedPlace?.({
      place_id: plan.destination.id, label: plan.destination.name, purpose: "leisure"
    }) === true;
  }

  function renderAfterShift() {
    const doc = window.document;
    const heading = doc?.getElementById?.("civiDayHeading");
    if (!heading) return;
    const existing = doc.getElementById("civiMuseumAfterShift");
    const workplace = afterShiftWorkplace();
    const plan = afterShift(workplace);
    if (!plan) {
      existing?.remove();
      // A new tab/reload in Min dag may not have loaded the map catalog.
      // Load it only if a finished local shift can show a genuine walk.
      const layer = window.CivicationHistoryGoPlaceLayer;
      if (workplace && layer?.getPlaces?.() === null) layer.ensureLoaded?.();
      return;
    }
    const map = /** @type {any} */ (window.CivicationSpatialDayBridge);
    const route = map?.afterShiftRoutePlan?.();
    const signature = JSON.stringify([plan,route]);
    if (existing?.dataset.signature === signature) return;
    const section = existing || doc.createElement("section");
    section.id = "civiMuseumAfterShift";
    section.className = "civi-day-detours";
    section.setAttribute("aria-label", "Etter vakta");
    section.dataset.signature = signature;
    const description = doc.createElement("p");
    description.textContent = `Vakta er ferdig. Fra ${plan.workplace} er det ca. ${plan.minutes} min å gå til ${plan.destination.name}.`;
    const focus = doc.activeElement === section.querySelector("[data-civi-after-shift-direct]") ? "direct"
      : section.contains(doc.activeElement) ? "detour" : null;
    section.replaceChildren(description);
    if (route?.appointment) {
      const a = route.appointment;
      description.textContent = `Vakta er ferdig. Neste: ${a.title}, ${a.placeName}, kl. ${minuteLabel(a.startMinute)}.`;
      // A real arrival still requires the normal confirmation on the map.
      const samePlace = a.placeId === plan.destination.id;
      const activityName = route.activity.title.toLowerCase();
      const detourText = route.detour.ok
        ? samePlace
          ? `${route.detour.firstMinutes} min til fots. Der rekker du ${route.activity.minutes} min ${activityName} før avtalen. Pausen koster 0 kr i spillet.`
          : `Gå ${route.detour.firstMinutes} min til ${plan.destination.name}. Etter ${route.activity.minutes} min ${activityName} er det ${route.detour.onwardMinutes} min videre til ${a.placeName}. Ankomst ca. kl. ${minuteLabel(route.detour.arrivalMinute)}. Pausen koster 0 kr i spillet.`
        : route.detour.arrivalMinute !== null && route.detour.arrivalMinute > a.startMinute
          ? samePlace
            ? route.direct.ok
              ? `Du rekker å gå dit, men ikke ${route.activity.minutes} min ${activityName} før avtalen kl. ${minuteLabel(a.startMinute)}.`
              : `Det er ikke tid til ${route.activity.minutes} min ${activityName} før avtalen kl. ${minuteLabel(a.startMinute)}.`
            : `Med avstikkeren er du framme ca. kl. ${minuteLabel(route.detour.arrivalMinute)}, etter starten kl. ${minuteLabel(a.startMinute)}.`
        : route.detour.arrivalMinute !== null && route.prep.minutes > 0
          && route.detour.arrivalMinute + route.prep.minutes > a.startMinute
          ? `Avstikkeren blir for lang når du også må sette av minst ${route.prep.minutes} min til dagens gjøremål.`
        : route.detour.conflictTitle ? `Avstikkeren får ikke plass før ${route.detour.conflictTitle}.`
        : "Avstikkeren kan ikke bekreftes med tiden og gjøremålene som gjenstår.";
      const visitOpensLater = a.homeVisitId && !["dinner", "evening"].includes(getCurrentPhase());
      const directText = visitOpensLater ? "Du kan gå til Sara fra middagsfasen."
        : a.walking === 0 ? "Du er allerede på møtestedet."
        : a.walking === null ? "Gangtid for direkte rute er ikke tilgjengelig."
        : route.direct.ok ? `${a.walking} min til fots. Ankomst ca. kl. ${minuteLabel(route.direct.arrivalMinute)}. Dra senest kl. ${minuteLabel(a.latestDeparture)}.`
        : route.prep.minutes > 0 && route.now + route.prep.minutes > a.latestDeparture
          ? "Du rekker ikke både gjøremålene og starten etter ganganslaget."
        : route.now > a.latestDeparture ? "Det er for sent å rekke starten til fots etter ganganslaget."
        : route.direct.reason === "phase_tasks" ? "Gjør ferdig det åpne valget før du drar."
        : "Direkteruten kan ikke bekreftes akkurat nå.";
      const options = doc.createElement("div");
      options.className = "civi-museum-route-options";
      for (const [key,title,copy,allowed] of [
        ["detour",samePlace ? "Med en pause før avtalen" : "Med avstikker",detourText,route.detour.ok],
        ["direct","Rett dit",directText,route.direct.ok && !visitOpensLater]
      ]) {
        const option = doc.createElement("div"), heading = doc.createElement("strong"), info = doc.createElement("p");
        heading.textContent = String(title);
        info.textContent = String(copy);
        option.append(heading, info);
        if (allowed) {
          const action = doc.createElement("button");
          action.type = "button";
          action.className = "civi-btn";
          if (key === "detour") {
            action.dataset.civiAfterShift = "1";
            action.textContent = `Vis ${plan.destination.name} på kartet`;
            action.addEventListener("click", openAfterShift);
          } else {
            action.dataset.civiAfterShiftDirect = "1";
            action.textContent = a.homeVisitId ? "Vis avreisen til Sara" : `Vis ${a.placeName} på kartet`;
            action.addEventListener("click", () => {
              const current = map?.afterShiftRoutePlan?.();
              if (!current?.direct?.ok || current.appointment.placeId !== a.placeId
                  || current.appointment.startMinute !== a.startMinute) return;
              if (a.homeVisitId) {
                if (current.appointment.homeVisitId !== a.homeVisitId) return;
                const departure = doc.querySelector('[data-civi-walk-action="visit_travel"][data-civi-walk-id="' + CSS.escape(a.homeVisitId) + '"]');
                if (departure instanceof HTMLButtonElement) departure.focus();
                return;
              }
              map.openPlannedPlace({ place_id: a.placeId, label: a.placeName, purpose: "activity" });
            });
          }
          option.append(action);
        }
        options.append(option);
      }
      section.append(options);
      if (route.prep.pending) {
        const prep = doc.createElement("p");
        prep.textContent = route.prep.minutes > 0
          ? `Sett også av minst ${route.prep.minutes} min til dagens gjøremål før start.`
          : "Dagens gjøremål må fortsatt avklares før start.";
        section.append(prep);
      }
    } else {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "civi-btn";
      if (route?.activity) {
        description.textContent += ` Der kan du velge ${route.activity.title.toLowerCase()} · ${route.activity.minutes} min · 0 kr i spillet. Går du nå, er du ferdig ca. kl. ${minuteLabel(route.finishMinute)}.`;
      }
      button.dataset.civiAfterShift = "1";
      button.textContent = `Se turen til ${plan.destination.name}`;
      button.addEventListener("click", openAfterShift);
      section.append(button);
    }
    if (!existing) heading.after(section);
    if (focus) {
      const selector = focus === "direct" ? "[data-civi-after-shift-direct]" : "[data-civi-after-shift]";
      const next = /** @type {HTMLElement | null} */ (section.querySelector(selector) || section.querySelector("button"));
      if (next) next.focus({preventScroll:true});
    }
  }

  function homeWalkPlan() {
    const travel = window.CivicationTravelState;
    const bridge = window.CivicationSpatialDayBridge;
    const clock = calendar()?.getClock?.();
    const home = travel?.getMapHome?.();
    const here = travel?.getCurrentLocation?.();
    const trip = travel?.getActiveMapTrip?.();
    if (!home || !bridge || !clock || here?.status !== "arrived" || here.dayIndex !== clock.dayIndex
        || !["lunch", "afternoon", "dinner", "evening", "day_end"].includes(clock.phase)
        || clock.cultureEventProgress?.dayIndex === clock.dayIndex
        || (trip && trip.quote.placeId !== home.id)) return null;
    if (here.placeId === home.id) return { atHome: true };
    const late = ["evening", "day_end"].includes(clock.phase);
    const pendingPlan = trip ? { home, late, pending: true, quote: null, conflict: null } : null;
    if (!Array.isArray(window.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items)) return pendingPlan;
    const quote = travel.previewMapTravel?.(home);
    if (!Number.isInteger(quote?.durationMinutes) || quote.durationMinutes < 1) return pendingPlan;
    if (clock.phase !== "day_end" && !bridge.canTakeAfterShiftPause?.()
        && !(late && quote.reason === "phase_tasks")) return pendingPlan;
    const stay = clock.friendOvernight;
    const staying = stay?.dayIndex === clock.dayIndex && stay.placeId === here.placeId
      && stay.arrivedAt === here.arrivedAt;
    return { home, quote, late, staying, pending: !!trip, conflict: bridge.homeWalkConflict?.(home.id, quote.durationMinutes) };
  }

  function renderHomeWalk() {
    const doc = window.document;
    const heading = doc?.getElementById?.("civiDayHeading");
    if (!heading) return;
    const existing = doc.getElementById("civiHomeWalk");
    const plan = homeWalkPlan();
    if (!plan) { existing?.remove(); return; }
    const quote = plan.quote;
    const allowed = quote?.ok === true && (!quote.crossesPhase || plan.late) && !plan.conflict;
    const forecast = plan.atHome ? "Du er hjemme på Sagene."
      : plan.conflict ? `Går du hjem nå, kan det bli for knapt med tid til ${plan.conflict.title}.`
      : !quote ? "Gjør klar resten av hjemturen …"
      : quote.reason === "after_midnight"
        ? `Ca. ${quote.durationMinutes} min til fots. Du ville vært hjemme rundt kl. ${minuteLabel(quote.arrivalMinute % 1440)}, etter midnatt. ${plan.staying
          ? "Du har valgt å bli over hos Sara." : "Du kan avslutte dagen nå og våkne hjemme."}`
      : quote.reason === "phase_tasks" && plan.late ? "Gjør ferdig kveldens valg før du går hjem."
      : allowed && quote.resume ? `Ca. ${quote.durationMinutes} min igjen til Sagene. Framme rundt kl. ${minuteLabel(quote.arrivalMinute)}.`
      : allowed ? `Fra ${quote.fromName} til hjemmet på Sagene: ca. ${quote.durationMinutes} min til fots. Framme rundt kl. ${minuteLabel(quote.arrivalMinute)}.`
      : `Ca. ${quote.durationMinutes} min hjem til fots. Hjemturen får ikke plass i denne delen av dagen.`;
    const text = plan.pending
      ? `Hjemturen er på vent. ${forecast}`
      : forecast;
    if (existing?.dataset.signature === text) return;
    const section = existing || doc.createElement("section");
    section.id = "civiHomeWalk";
    section.className = "civi-day-detours";
    section.setAttribute("aria-labelledby", "civiHomeWalkTitle");
    section.dataset.signature = text;
    const title = doc.createElement("h3");
    title.id = "civiHomeWalkTitle";
    title.textContent = "Hjemreise";
    const description = doc.createElement("p");
    description.textContent = text;
    const refocus = section.contains(doc.activeElement);
    section.replaceChildren(title, description);
    if (allowed) {
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "civi-btn";
      button.textContent = quote.resume ? "Fortsett hjem til Sagene" : "Gå hjem til Sagene";
      button.addEventListener("click", async () => {
        const fresh = homeWalkPlan();
        if (!fresh?.quote?.ok || (fresh.quote.crossesPhase && !fresh.late) || fresh.conflict) return;
        button.disabled = true;
        const travel = window.CivicationTravelState;
        const answer = quote.crossesPhase || quote.resume
          ? await travel.travelAcrossDayPhase(fresh.home, quote) : travel.takeMapTravel(fresh.home, quote);
        button.disabled = false;
        renderHomeWalk();
        if (!answer?.ok && button.isConnected) description.textContent += " Hjemturen kunne ikke fortsette. Prøv igjen.";
      });
      section.append(button);
    }
    if (!existing) heading.after(section);
    if (refocus) {
      description.tabIndex = -1;
      (section.querySelector("button") || description).focus({ preventScroll: true });
    }
  }

  // The private story and the real work queue can coexist. Keep the
  // currently scheduled work action reachable throughout the museum shift.
  function currentMuseumTask() {
    const active = getActive();
    if (workplacePilot(active)?.source !== "museum_commute_pilot" || !mappedWorkplace(active)
        || !isWorkPhase(getCurrentPhase()) || !shiftStartedToday()
        || isWorkdayCompletedToday() || workplaceArrivalPending(active)) return null;
    const action = window.CivicationNextActionSelector?.getCurrent?.();
    if (!action?.id || action.isStoryCheckpoint || (!action.isQueued && !action.isAnswerable)) return null;
    // A delivered item can be selected via the inbox view of the same queue.
    // Validate that fallback against the authoritative phase, not mail labels.
    const phase = getCurrentPhase();
    const phaseRow = action.source === "day_phase" && action.phase === phase;
    const inboxRow = action.source === "inbox" && window.CivicationDailyMailBuilder
      ?.getCurrentPhaseBundle?.()?.pendingItems?.some(row => row.id === action.id || row.event?.id === action.id);
    return action.slot === "primary_work_mail" || phaseRow || inboxRow ? action : null;
  }

  function renderMuseumTask() {
    const doc = window.document;
    const heading = doc?.getElementById?.("civiDayHeading");
    if (!heading) return;
    const existing = doc.getElementById("civiMuseumCurrentTask");
    const action = currentMuseumTask();
    if (!action) { existing?.remove(); return; }
    const label = action.subject ? `På jobb nå: ${action.subject}` : "Du har en oppgave på jobb.";
    const signature = JSON.stringify([action.id, label]);
    if (existing?.dataset.signature === signature) return;
    const section = existing || doc.createElement("section");
    section.id = "civiMuseumCurrentTask";
    section.className = "civi-day-detours";
    section.setAttribute("aria-label", "Oppgave på jobb");
    section.dataset.signature = signature;
    const description = doc.createElement("p");
    description.textContent = label;
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "civi-btn";
    button.textContent = action.slot === "primary_work_mail" ? "Åpne arbeidsoppgaven" : "Fortsett arbeidsdagen";
    button.addEventListener("click", () => {
      if (currentMuseumTask()?.id === action.id) window.CivicationNextActionUI?.open?.();
    });
    const refocus = section.contains(doc.activeElement);
    section.replaceChildren(description, button);
    if (!existing) heading.after(section);
    if (refocus) button.focus({preventScroll:true});
  }

  function renderMappedWorkday() {
    renderWorkCommute();
    renderMuseumTask();
    renderAfterShift();
    renderHomeWalk();
  }

  // Spilleren går til jobb fra morgenfasen: start arbeidsdag-runtime og flytt
  // livsrytmen inn i arbeidsfasen. Selve arbeidsdag-køen bygges av
  // CivicationDailyMailBuilder for arbeidsfasen.
  function goToWork(options = {}) {
    const active = options.active || getActive();
    if (!hasActiveJob(active)) return { ok: false, reason: "no_active_job" };
    if (isWorkdayCompletedToday()) return { ok: false, reason: "workday_already_completed" };
    if (workplaceArrivalPending(active)) return { ok: false, reason: "workplace_arrival_required" };
    if (mappedWorkplace(active) && shiftStartedToday()) {
      return { ok: false, reason: "workday_already_started" };
    }
    workday()?.startWorkday?.(active, options);
    try { calendar()?.setPhase?.("forenoon"); } catch {}
    try { window.dispatchEvent(new Event("civi:workdayStarted")); } catch {}
    return { ok: true, phase: "forenoon", employer_id: getEmployerId(active) };
  }

  // Arbeidsdagen er ferdig: registrer fullføring (øker arbeidsdag-telleren) og
  // returner spilleren til privat rytme (lunsj).
  function finishWorkday(options = {}) {
    const result = workday()?.completeWorkday?.(options) || null;
    try { calendar()?.setPhase?.("lunch"); } catch {}
    try { window.dispatchEvent(new Event("civi:backToPrivate")); } catch {}
    return { ok: true, workday: result, phase: "lunch" };
  }

  window.CivicationDayFlow = {
    PRIVATE_PHASES: PRIVATE_PHASES.slice(),
    WORK_PHASES: WORK_PHASES.slice(),
    isPrivatePhase,
    isWorkPhase,
    hasActiveJob,
    isWorkdayCompletedToday,
    getEmployerId,
    getCurrentPhase,
    getNextAction,
    getFlowState,
    mappedWorkplace,
    shiftStartLabel,
    workplaceArrivalPending,
    isMorningWorkCommute,
    openWorkCommute,
    afterShift,
    afterShiftActivity,
    openAfterShift,
    selectMappedWorkplace,
    goToWork,
    finishWorkday
  };
  if (window.document && window.addEventListener) {
    // Re-evaluate the same travel and appointment guards once the saved
    // queue becomes readable, without waiting for a phase change.
    window.addEventListener("civi:dayQueueRestored", renderHomeWalk);
    for (const event of ["civi:booted", "civi:dayReady", "civi:dayPhaseChanged", "civi:travelStateUpdated",
      "civi:placeCatalogLoaded", "civi:inboxChanged", "civi:lifestoryChanged", "civi:workdayStarted", "civi:workdayCompleted",
      "civi:leisureActivityChanged", "civi:cultureOccupationChanged", "civi:playerMeetAgendaUpdated", "updateProfile", "pageshow"]) {
      window.addEventListener(event, renderMappedWorkday);
    }
    renderMappedWorkday();
  }
})();
