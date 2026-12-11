// js/Civication/systems/civicationSpatialDayBridge.js
// Spatial projection of Civication's existing day/mail truth onto the city map.
// Does not own day progression: NextActionSelector + DayProgression remain authoritative.
(function (globalScope) {
  "use strict";

  const W = /** @type {any} */ (globalScope);
  const PHASES = ["morning", "forenoon", "workday", "lunch", "afternoon", "dinner", "evening", "day_end"];
  const ROOT_ID = "civiSpatialDayLayer";
  const PLAN_ID = "civiSpatialDayPlan";
  const ACTION_ID = "civiSpatialActionContext";
  const LEISURE_ID = "civiSpatialLeisure";
  const PATCH = Symbol.for("civicationSpatialDayBridgePatch");

  function norm(value) { return String(value == null ? "" : value).trim(); }
  function cleanObject(value) { return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
  function humanize(value) {
    return norm(value).replace(/[_-]+/g, " ").replace(/\s+/g, " ").replace(/^./, (c) => c.toUpperCase());
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function first() {
    for (let i = 0; i < arguments.length; i += 1) {
      const value = norm(arguments[i]);
      if (value) return value;
    }
    return "";
  }
  function eventOf(item) { return item?.event || item || {}; }
  function phaseOf(mail) {
    return first(mail?.phase, mail?.phase_tag, mail?.daily_mail_meta?.phase, mail?.phaseId).toLowerCase();
  }
  function statusOf(row) { return first(row?.status, row?.event?.status, "queued").toLowerCase(); }
  function isOpenStatus(status) { return ["queued", "pending", "delivered", "open"].includes(norm(status).toLowerCase()); }
  function activePosition() {
    try { return W.CivicationState?.getActivePosition?.() || null; } catch { return null; }
  }
  // A formal job can replace the unemployed workday midway through a
  // personal Life Story day. Spatial projections must never reuse yesterday's
  // job/NAV runtime as if its tasks were today's work.
  function activeRoleScope(active) {
    if (!active) return "";
    try {
      const resolved = norm(W.CivicationCareerRoleResolver?.resolveCareerRoleScope?.(active));
      if (resolved && resolved !== "unknown") return resolved;
    } catch {}
    return first(active.role_scope, active.role_key);
  }
  function homeSnapshot() {
    try { return W.CivicationHome?.getState?.() || null; } catch { return null; }
  }
  function homeDistrict() {
    const home = homeSnapshot();
    return first(home?.currentDistrictId, home?.home?.district, home?.currentDistrict?.id);
  }
  function homeLabel() {
    const id = homeDistrict();
    if (!id) return "Hjemme";
    const districts = Array.isArray(W.CIVI_MAP_DISTRICTS) ? W.CIVI_MAP_DISTRICTS : [];
    const hit = districts.find((row) => norm(row?.id) === id);
    return hit?.name ? `Hjemme i ${hit.name}` : `Hjemme i ${humanize(id)}`;
  }
  function employerDistrict(active) {
    const ctx = cleanObject(active?.employer_context);
    return first(ctx.district, ctx.districtId, ctx.mapZone, active?.district_id, active?.mapZone);
  }
  function employerPlace(active) {
    const ctx = cleanObject(active?.employer_context);
    return first(ctx.place_id, ctx.placeId, ctx.sourcePlaceId, active?.brand_place_id, active?.place_id, active?.workplace_place_id);
  }
  function employerLabel(active) {
    return first(active?.brand_name, active?.workplace, active?.employer_name, active?.title, "Arbeidsplassen");
  }
  function isWorkMail(mail, phase) {
    const text = [mail?.mail_class, mail?.channel, mail?.messageChannel, mail?.source_type, mail?.role_scope, mail?.task_domain]
      .map((v) => norm(v).toLowerCase()).join(" ");
    if (mail?.go_to_work === true) return true;
    if (/daily_workday|\bjob\b|planned|workday/.test(text)) return true;
    return ["forenoon", "workday"].includes(phase);
  }
  function inferPurpose(mail, phase) {
    const text = [mail?.purpose, mail?.mail_type, mail?.task_domain, mail?.slot, mail?.daily_mail_meta?.slot]
      .map((v) => norm(v).toLowerCase()).join(" ");
    if (mail?.go_to_work || /go_to_work|workday|job/.test(text)) return "work";
    if (/meeting|people|social|coffee|lunch/.test(text)) return "meeting";
    if (/shop|store|commercial|handel/.test(text)) return "errand";
    if (/culture|event|debate/.test(text)) return "event";
    if (["morning", "dinner", "day_end"].includes(phase)) return "home";
    return "activity";
  }

  function normalizeMapContext(value) {
    const src = cleanObject(value);
    const placeId = first(src.place_id, src.placeId, src.sourcePlaceId);
    const districtId = first(src.district_id, src.districtId, src.mapZone);
    const label = first(src.label, src.place_label, src.placeName, src.location_label, placeId ? humanize(placeId) : "", districtId ? humanize(districtId) : "");
    if (!placeId && !districtId && !label) return null;
    return {
      place_id: placeId || null,
      district_id: districtId || null,
      label: label || null,
      purpose: first(src.purpose, "activity"),
      relevance: first(src.relevance, "contextual"),
      action_label: first(src.action_label, src.actionLabel, "Vis på kart"),
      source: first(src.source, "explicit")
    };
  }

  function describeAppointment(value) {
    const event = eventOf(value);
    const spec = event.spatial_appointment;
    if (!spec) return null;
    const placeId = norm(spec.place_id);
    const deadline = spec.deadline_minute;
    const meetChoice = norm(spec.meet_choice);
    const lateChoice = norm(spec.late_choice);
    const valid = placeId && norm(spec.place_name) && Number.isInteger(deadline) && deadline >= 0 && deadline < 1440;
    const clock = W.CivicationCalendar?.getClock?.();
    const time = clock?.currentMinutes;
    const phase = phaseOf(event);
    const active = phase && phase === clock?.phase && Number.isInteger(time) &&
      Number.isInteger(spec.day_index) && spec.day_index === clock?.dayIndex;
    const location = W.CivicationTravelState?.getCurrentLocation?.();
    const here = location?.status === "arrived" && location.dayIndex === clock?.dayIndex &&
      location.placeId === placeId && Number.isInteger(location.calendarMinute) && location.calendarMinute <= time;
    const deadlineText = valid ? `Senest kl. ${String(Math.floor(deadline / 60)).padStart(2, "0")}.${String(deadline % 60).padStart(2, "0")}` : "";
    if (!valid || !active) return { deadlineText, meetChoice, lateChoice, state: "unavailable", message: "" };
    const state = time > deadline ? "late" : here ? "ready" : "travel";
    const message = state === "late" ? "Du rakk ikke møtet. Du kan sende en beskjed."
      : state === "ready" ? "Du er framme i tide. Du kan møte kjenningen."
        : "Du er ikke framme. Se reisetid på kartet.";
    return { deadline, deadlineText, meetChoice, lateChoice, state, message };
  }

  function getAppointmentForAction(id) {
    return describeAppointment(findRawMailById(id));
  }

  // Read-only forecast of explicit private choice duration and the existing
  // travel estimate. Never consumes time or authorizes a trip.
  function previewActivityTime(mailId, choiceId) {
    const current = getCurrentAction();
    if (norm(current?.id) !== norm(mailId)) return null;
    const ev = findRawMailById(mailId);
    if (ev?.source_type !== "daily_private_phase" || ev.workday_related === true
        || ev.work_minutes || ev.duration_minutes || ev.task_id || ev.task_payload
        || W.CivicationTaskEngine?.getTaskByMailId?.(mailId)) return null;
    const choice = (ev.choices || []).find(c => norm(c.id) === norm(choiceId));
    const duration = choice?.duration_minutes;
    const calendar = W.CivicationCalendar;
    const clock = calendar?.getClock?.();
    const start = clock?.currentMinutes;
    if (!Number.isInteger(duration) || duration <= 0 || !Number.isInteger(start)
        || start < 0 || start > 1439 || !Number.isInteger(clock?.dayIndex)) return null;
    const end = start + duration;
    const phaseEnd = calendar?.getCurrentPhaseEndMinute?.();
    const appointments = rawRuntimeRows().filter(row => isOpenStatus(statusOf(row)))
      .map(row => eventOf(row))
      .filter(other => norm(other.id) !== norm(mailId)
        && phaseRank(phaseOf(other)) < PHASES.length
        && phaseRank(phaseOf(other)) >= phaseRank(clock.phase))
      .map(other => ({ spec: other.spatial_appointment, phase: phaseOf(other) }))
      .concat(acceptedSocialWalks().filter(p => !p.completed && p.timeState !== "elapsed").map(p => ({
        phase: p.phase, spec: { day_index:p.dayIndex, place_id:p.placeId,
          place_name:p.kind==="home_visit"?"Kveldsbesøk hos Sara på Frogner"
            :(socialActivityDefinition(p.kind)?.label||"Avtale")+" med "+(socialActorName(p)||"en venn")+" ved "+p.placeName, deadline_minute:p.startMinute }
      })))
      .filter(({spec}) => spec?.day_index === clock.dayIndex && norm(spec.place_id)
        && norm(spec.place_name) && Number.isInteger(spec.deadline_minute)
        && spec.deadline_minute >= start && spec.deadline_minute < 1440)
      .map(({spec, phase}) => {
        const travelMinutes = W.CivicationTravelState?.estimateMapTravelMinutes?.(spec.place_id);
        const hasEstimate = Number.isInteger(travelMinutes) && travelMinutes >= 0;
        const arrival = hasEstimate ? end + travelMinutes : null;
        const deadline = spec.deadline_minute;
        const conflict = end > deadline || (arrival !== null && arrival > deadline);
        const phaseConflict = phase === clock.phase && Number.isFinite(phaseEnd)
          && (end >= phaseEnd || (arrival !== null && travelMinutes > 0 && arrival >= phaseEnd));
        return { placeName: spec.place_name, deadline, travelMinutes: hasEstimate ? travelMinutes : null,
          arrival, conflict, phaseConflict,
          latestDeparture: hasEstimate ? deadline - travelMinutes : null };
      })
      .sort((a,b) => Number(b.conflict || b.phaseConflict) - Number(a.conflict || a.phaseConflict)
        || (a.latestDeparture ?? a.deadline) - (b.latestDeparture ?? b.deadline));
    return { duration, start, end, crossesMidnight: end >= 1440,
      crossesPhase: Number.isFinite(phaseEnd) && end >= phaseEnd,
      appointment: appointments[0] || null };
  }

  function getMapAppointmentAt(placeId, selectedId = "") {
    const current = getCurrentAction();
    const id = norm(selectedId || current?.id);
    const place = norm(placeId);
    if (!id || !place) return null;
    // Explicit itinerary selection can show its deadline before it is first
    // in the inbox. It must not borrow the controls of another appointment.
    const row = [...inboxRows(), ...rawRuntimeRows()]
      .find(item => norm(eventOf(item).id || item?.id) === id);
    const event = eventOf(row);
    const spec = event.spatial_appointment;
    const clock = W.CivicationCalendar?.getClock?.();
    if (!row || !isOpenStatus(statusOf(row)) || !spec || norm(spec.place_id) !== place ||
        spec.day_index !== clock?.dayIndex) return null;
    const appointment = describeAppointment(event);
    if (!appointment?.deadlineText) return null;
    const isCurrent = current?.id === id && current.map_context?.place_id === place;
    const available = isCurrent && ["ready", "late"].includes(appointment.state);
    return { ...appointment, deadline: spec.deadline_minute, id, isCurrent, available };
  }

  function resolveMailContext(mail, activeOverride) {
    const ev = eventOf(mail);
    const active = activeOverride || activePosition() || {};
    const explicit = normalizeMapContext(ev.map_context || mail?.map_context);
    if (explicit) return explicit;

    const appointment = ev.spatial_appointment;
    if (norm(appointment?.place_id) && norm(appointment?.place_name)) {
      return normalizeMapContext({
        place_id: appointment.place_id, label: appointment.place_name,
        purpose: "møte", relevance: "optional", source: "appointment"
      });
    }

    const taskPayload = cleanObject(ev.task_payload || mail?.task_payload);
    const phase = phaseOf(ev) || phaseOf(mail);
    const placeId = first(
      ev.place_id, ev.placeId, ev.sourcePlaceId, ev.brand_place_id, ev.target_place_id,
      taskPayload.place_id, taskPayload.placeId,
      ev.location?.place_id, ev.location?.placeId, ev.location?.sourcePlaceId
    );
    const districtId = first(
      ev.district_id, ev.districtId, ev.mapZone, ev.map_zone,
      ev.location?.district_id, ev.location?.districtId, ev.location?.mapZone
    );
    const directLabel = first(ev.place_name, ev.placeName, ev.location_label, ev.location?.label, ev.location?.name);
    if (placeId || districtId) {
      return {
        place_id: placeId || null,
        district_id: districtId || null,
        label: directLabel || (placeId ? humanize(placeId) : humanize(districtId)),
        purpose: inferPurpose(ev, phase),
        relevance: ev.required === false || ev.optional === true ? "optional" : "required",
        action_label: "Vis på kart",
        source: "mail"
      };
    }

    if (isWorkMail(ev, phase)) {
      const workPlace = employerPlace(active);
      const workDistrict = employerDistrict(active);
      if (workPlace || workDistrict || active?.title || active?.brand_name) {
        return {
          place_id: workPlace || null,
          district_id: workDistrict || null,
          label: employerLabel(active),
          purpose: ev.go_to_work === true ? "commute" : "work",
          relevance: "required",
          action_label: ev.go_to_work === true ? "Gå til jobb" : "Vis arbeidssted",
          source: "active_position"
        };
      }
    }

    if (["morning", "dinner", "day_end"].includes(phase)) {
      // A private phase is not an arrival. Keep explicit map targets above,
      // but don't draw a home pin on an unbound mail while the player is away.
      const travel = W.CivicationTravelState;
      const here = travel?.getCurrentLocation?.();
      const clock = W.CivicationCalendar?.getClock?.();
      const homeId = travel?.getMapHome?.()?.id;
      if (homeId && here?.status === "arrived" && here.placeId && here.placeId !== homeId &&
          Number.isInteger(clock?.dayIndex) && here.dayIndex === clock.dayIndex &&
          Number.isInteger(here.calendarMinute) && here.calendarMinute <= clock.currentMinutes) return null;
      const district = homeDistrict();
      return {
        place_id: null,
        district_id: district || null,
        label: homeLabel(),
        purpose: "home",
        relevance: "contextual",
        action_label: "Vis hjemme",
        source: "home"
      };
    }

    return null;
  }

  function rawRuntimeRows() {
    try {
      const runtime = W.CivicationDailyMailBuilder?.inspect?.()?.runtime;
      const scope = activeRoleScope(activePosition());
      if (scope && runtime?.role_scope && norm(runtime.role_scope) !== scope) return [];
      return Array.isArray(runtime?.items) ? runtime.items : [];
    } catch { return []; }
  }
  function inboxRows() {
    try {
      const rows = W.CivicationMailEngine?.getInbox?.() || W.CivicationState?.getInbox?.() || [];
      return Array.isArray(rows) ? rows : [];
    } catch { return []; }
  }
  function findRawMailById(id) {
    const wanted = norm(id);
    if (!wanted) return null;
    for (const row of rawRuntimeRows()) {
      const ev = eventOf(row);
      if (norm(ev?.id || row?.id) === wanted) return ev;
    }
    for (const row of inboxRows()) {
      const ev = eventOf(row);
      if (norm(ev?.id || row?.id) === wanted) return ev;
    }
    return null;
  }

  function enrichAction(action) {
    if (!action || typeof action !== "object") return action;
    if (action.map_context) return action;
    let task = null;
    try { task = W.CivicationTaskEngine?.getTaskByMailId?.(action.id) || null; } catch {}
    const fromTask = normalizeMapContext(task?.map_context);
    const raw = findRawMailById(action.id) || action;
    const mapContext = fromTask || resolveMailContext(raw) || resolveMailContext(task);
    return mapContext ? { ...action, map_context: mapContext } : action;
  }

  function phaseRank(value) {
    const idx = PHASES.indexOf(norm(value).toLowerCase());
    return idx < 0 ? 99 : idx;
  }
  function getCurrentAction() {
    try {
      const action = W.CivicationNextActionSelector?.getCurrent?.() || null;
      if (!action) return null;
      const scope = activeRoleScope(activePosition());
      const runtime = W.CivicationDailyMailBuilder?.inspect?.()?.runtime;
      // Mirror the authority guard in CivicationNextActionUI: a stale
      // day-phase item from the old job must not appear as a live map task.
      if (scope && String(action.source || "").startsWith("day_phase")
          && runtime?.role_scope && norm(runtime.role_scope) !== scope) return null;
      const raw = findRawMailById(action.id);
      const eventScope = first(raw?.role_scope, raw?.role_model_meta?.role_scope);
      if (scope && eventScope && eventScope !== scope
          && isWorkMail(raw, phaseOf(raw))) return null;
      return enrichAction(action);
    } catch { return null; }
  }
  function getDayPlan() {
    const current = getCurrentAction();
    const currentId = norm(current?.id);
    const rows = rawRuntimeRows()
      .filter((row) => isOpenStatus(statusOf(row)))
      .map((row, index) => {
        const ev = eventOf(row);
        const id = norm(ev?.id || row?.id);
        const phase = phaseOf(ev) || phaseOf(row);
        return {
          id,
          subject: first(ev?.subject, row?.subject, "Hendelse"),
          phase,
          status: statusOf(row),
          map_context: resolveMailContext(ev),
          index
        };
      })
      .filter((row) => row.id && row.map_context)
      .sort((a, b) => phaseRank(a.phase) - phaseRank(b.phase) || a.index - b.index);

    let ordered = rows;
    const currentIndex = rows.findIndex((row) => row.id === currentId);
    if (currentIndex > 0) ordered = rows.slice(currentIndex).concat(rows.slice(0, currentIndex));

    const out = [];
    if (current?.map_context) {
      out.push({ state: "now", id: currentId, subject: current.subject || "Neste handling", phase: current.phase || "", map_context: current.map_context, action: current });
    }
    for (const row of ordered) {
      if (row.id === currentId) continue;
      if (out.length >= 3) break;
      out.push({ state: out.length === 0 ? "now" : (out.length === 1 ? "next" : "later"), ...row });
    }
    return out.slice(0, 3).map((row, index) => ({ ...row, state: index === 0 ? "now" : index === 1 ? "next" : "later" }));
  }

  function contextAnchor(context) {
    const ctx = normalizeMapContext(context);
    if (!ctx) return null;
    return { sourcePlaceId: ctx.place_id || null, mapZone: ctx.district_id || null };
  }

  let mapFocusVersion = 0;
  function openMap(context) {
    mapFocusVersion++;
    document.body?.classList.add("civi-mapmode");
    try { W.CivicationSystemMap?.render?.(); } catch {}
    try { W.CivicationSystemMap?.scheduleRender?.(); } catch {}
    try {
      W.dispatchEvent(new CustomEvent("civi:spatialFocusChanged", { detail: { map_context: normalizeMapContext(context), ts: Date.now() } }));
    } catch {}
    scheduleRender();
    return true;
  }
  function openPlannedPlace(context, appointmentId = "", showPeople = false) {
    const ctx = normalizeMapContext(context);
    if (!ctx || !openMap(ctx)) return false;
    const layer = W.CivicationHistoryGoPlaceLayer;
    if (!ctx.place_id || !layer?.openPlaceMenu) return true;
    const findPlace = () => layer.getPlaces?.()?.find(place => norm(place?.id) === ctx.place_id)
      || (Array.isArray(W.PLACES) ? W.PLACES.find(place => norm(place?.id) === ctx.place_id) : null);
    const openPlace = place => {
      if (!place) return;
      layer.openPlaceMenu(place, appointmentId);
      if (showPeople) {
        const people = document.querySelector('.civi-hg-place-menu:not([hidden]) button[data-place-action="people"]');
        if (people instanceof HTMLButtonElement) people.click();
      }
    };
    const known = findPlace();
    const waitForCatalog = layer.getPlaces?.() === null && typeof layer.ensureLoaded === "function";
    if (known && (!showPeople || !waitForCatalog)) openPlace(known);
    else if (waitForCatalog) {
      // A cold map can load the real place without inventing a destination or
      // replacing a card the player has already opened while waiting.
      const focusVersion = mapFocusVersion;
      W.addEventListener("civi:placeCatalogLoaded", () => {
        if (focusVersion !== mapFocusVersion || !document.body?.classList.contains("civi-mapmode")
            || document.querySelector(".civi-hg-place-menu:not([hidden])")) return;
        openPlace(findPlace());
      }, { once: true });
      layer.ensureLoaded();
    }
    return true;
  }

  function openAction(action) {
    const enriched = enrichAction(action || getCurrentAction());
    if (!enriched?.map_context) return false;
    return openMap(enriched.map_context);
  }

  function persistTaskMapContext(task, mail, active) {
    if (!task || task.map_context) return task;
    const mapContext = resolveMailContext(mail, active);
    if (!mapContext) return task;
    const engine = W.CivicationTaskEngine;
    if (!engine?.getStore || !engine?.setStore || !task.id) return { ...task, map_context: mapContext };
    try {
      const store = engine.getStore();
      if (!store?.byId?.[task.id]) return { ...task, map_context: mapContext };
      const nextTask = { ...store.byId[task.id], map_context: mapContext };
      store.byId[task.id] = nextTask;
      engine.setStore(store);
      return nextTask;
    } catch { return { ...task, map_context: mapContext }; }
  }

  function backfillOpenTaskContexts() {
    const engine = W.CivicationTaskEngine;
    if (!engine?.getStore || !engine?.setStore) return 0;
    try {
      const store = engine.getStore();
      const ids = Array.isArray(store?.order) ? store.order : Object.keys(store?.byId || {});
      let changed = 0;
      ids.forEach((id) => {
        const task = store?.byId?.[id];
        if (!task || task.status !== "open" || task.map_context) return;
        const mail = findRawMailById(task.mail_id) || task;
        const ctx = resolveMailContext(mail);
        if (!ctx) return;
        store.byId[id] = { ...task, map_context: ctx };
        changed += 1;
      });
      if (changed) engine.setStore(store);
      return changed;
    } catch { return 0; }
  }

  function patchTaskEngine() {
    const engine = W.CivicationTaskEngine;
    if (!engine || engine[PATCH]) return false;
    ["createTaskForMail", "ensureTaskForMail"].forEach((name) => {
      const original = engine[name];
      if (typeof original !== "function") return;
      engine[name] = function (mail, active, options) {
        return persistTaskMapContext(original.call(engine, mail, active, options), mail, active);
      };
    });
    engine[PATCH] = true;
    backfillOpenTaskContexts();
    return true;
  }

  function patchNextActionSelector() {
    const selector = W.CivicationNextActionSelector;
    if (!selector || selector[PATCH] || typeof selector.getCurrent !== "function") return false;
    const original = selector.getCurrent;
    selector.getCurrent = function () { return enrichAction(original.call(selector)); };
    selector[PATCH] = true;
    return true;
  }

  function ensureStyles() {
    if (document.getElementById("civiSpatialDayStyles")) return;
    const style = document.createElement("style");
    style.id = "civiSpatialDayStyles";
    style.textContent = `
      #${ROOT_ID}{position:absolute;inset:0;z-index:55;pointer-events:none}
      #${ROOT_ID} .civi-spatial-marker{position:absolute;transform:translate(-50%,-115%);pointer-events:auto;border:1px solid rgba(255,255,255,.28);background:rgba(9,12,18,.9);color:#fff;border-radius:999px;padding:5px 9px;font:700 11px/1.2 system-ui;box-shadow:0 8px 26px rgba(0,0,0,.38);white-space:nowrap}
      #${ROOT_ID} .civi-spatial-marker[data-state="now"]{outline:2px solid rgba(255,209,102,.72)}
      #${ROOT_ID} .civi-spatial-marker[data-state="next"]{opacity:.88}
      #${ROOT_ID} .civi-spatial-marker[data-state="later"]{opacity:.64}
      #${ROOT_ID} .civi-spatial-dock{position:absolute;left:12px;bottom:12px;pointer-events:auto;max-width:min(430px,calc(100% - 24px));background:rgba(9,12,18,.92);border:1px solid rgba(255,255,255,.2);border-radius:12px;padding:8px;color:#fff;font:12px/1.35 system-ui}
      #${ROOT_ID} .civi-spatial-dock strong{display:block;margin-bottom:3px}
      .civi-spatial-context{margin:10px 0 0;padding:9px 10px;border:1px solid rgba(255,255,255,.14);border-radius:10px;background:rgba(255,255,255,.035)}
      .civi-spatial-context-line{display:flex;align-items:center;justify-content:space-between;gap:10px}.civi-spatial-context-label{min-width:0}.civi-spatial-context-label small{display:block;opacity:.68}.civi-spatial-context-label strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .civi-spatial-map-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:inherit;border-radius:8px;padding:6px 9px;font:inherit;cursor:pointer;white-space:nowrap}
      #${PLAN_ID}{margin-top:12px;padding:10px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:rgba(255,255,255,.025)}
      #${PLAN_ID} h4{margin:0 0 7px}#${PLAN_ID} ul{list-style:none;margin:0;padding:0;display:grid;gap:6px}#${PLAN_ID} li{display:flex;align-items:center;gap:8px}#${PLAN_ID} .civi-spatial-state{width:54px;opacity:.7;font-size:11px;text-transform:uppercase}#${PLAN_ID} .civi-spatial-copy{flex:1;min-width:0}#${PLAN_ID} .civi-spatial-copy strong,#${PLAN_ID} .civi-spatial-copy small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#${PLAN_ID} .civi-spatial-copy small{opacity:.65}
    `;
    document.head.appendChild(style);
  }

  function positionMarker(marker, context) {
    const ctx = normalizeMapContext(context);
    const loc = contextAnchor(ctx);
    const resolver = W.CivicationCityLayer?.resolveLocationAnchor;
    let anchor = loc && typeof resolver === "function" ? resolver(loc) : null;

    // ThreeMap can project world coordinates, while CityLayer cannot always
    // resolve a History Go place directly in 3D. Use ThreeMap's own real place
    // projection as the final exact anchor before docking an unanchored item.
    if (!anchor && ctx?.place_id && W.CivicationThreeMap?.isActive?.()) {
      try {
        const debug = W.CivicationThreeMap.getProjectionDebug?.(ctx.place_id);
        const normalized = debug?.found ? debug.normalized : null;
        const screen = normalized && W.CivicationThreeMap.projectNormalizedToScreen?.(normalized.x, normalized.y);
        if (screen && Number.isFinite(screen.x) && Number.isFinite(screen.y)) {
          anchor = { mode: "screen", x: screen.x, y: screen.y };
        }
      } catch {}
    }

    if (!anchor) return false;
    if (anchor.mode === "screen") {
      marker.style.left = `${anchor.x.toFixed(1)}px`;
      marker.style.top = `${anchor.y.toFixed(1)}px`;
    } else {
      marker.style.left = `${(anchor.x * 100).toFixed(2)}%`;
      marker.style.top = `${(anchor.y * 100).toFixed(2)}%`;
    }
    return true;
  }

  function renderMapLayer() {
    if (typeof document === "undefined") return null;
    const host = document.getElementById("civiMapWorld");
    if (!host) return null;
    ensureStyles();
    let layer = document.getElementById(ROOT_ID);
    if (!layer) {
      layer = document.createElement("div");
      layer.id = ROOT_ID;
      layer.setAttribute("aria-label", "Dagens steder");
      host.appendChild(layer);
    }
    layer.innerHTML = "";
    const plan = getDayPlan();
    const unanchored = [];
    const labels = { now: "Nå", next: "Neste", later: "Senere" };
    plan.forEach((row) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "civi-spatial-marker";
      button.dataset.state = row.state;
      button.dataset.spatialMailId = row.id || "";
      button.textContent = `${labels[row.state]} · ${row.map_context.label || row.subject}`;
      button.title = `${row.subject} · ${row.map_context.label || ""}`;
      if (row.state !== "now") button.setAttribute("aria-label", `${labels[row.state]}: ${row.subject}`);
      if (!positionMarker(button, row.map_context)) { unanchored.push(row); return; }
      layer.appendChild(button);
    });
    if (unanchored.length) {
      const dock = document.createElement("div");
      dock.className = "civi-spatial-dock";
      dock.innerHTML = `<strong>Dagens steder</strong>${unanchored.map((row) => `${escapeHtml(labels[row.state])}: ${escapeHtml(row.map_context.label || row.subject)}`).join(" · ")}`;
      layer.appendChild(dock);
    }
    return layer;
  }

  function mapContextHtml(action) {
    const ctx = action?.map_context;
    if (!ctx) return "";
    const labels = { work: "Arbeidssted", commute: "Arbeidsreise", home: "Hjemme",
      meeting: "Møtested", activity: "Aktivitet", task: "Oppgave", study: "Læringssted" };
    const purpose = labels[ctx.purpose] || (ctx.purpose ? humanize(ctx.purpose) : "Sted");
    return `<div id="${ACTION_ID}" class="civi-spatial-context"><div class="civi-spatial-context-line"><div class="civi-spatial-context-label"><small>${escapeHtml(purpose)}</small><strong>📍 ${escapeHtml(ctx.label || ctx.place_id || ctx.district_id || "Sted")}</strong></div><button type="button" class="civi-spatial-map-btn" data-civi-spatial-open-map="1">${escapeHtml(ctx.action_label || "Vis på kart")}</button></div></div>`;
  }

  function decorateNextAction() {
    const body = document.getElementById("civiNextActionModalBody");
    if (!body) return false;
    body.querySelector(`#${ACTION_ID}`)?.remove();
    const action = getCurrentAction();
    const html = mapContextHtml(action);
    if (!html) return false;
    const card = body.querySelector(".civi-next-action-card") || body;
    card.insertAdjacentHTML("beforeend", html);
    return true;
  }

  function stateLabel(value) { return value === "now" ? "Nå" : value === "next" ? "Neste" : "Senere"; }
  // Optional exploration suggestions use only the loaded game map and a
  // confirmed simulated arrival. Distance is straight-line, not a route.
  // Curated CityMap classification, not a name/category heuristic.
  function isMappedPark(placeId) {
    const entry = W.CivicationCityMap?.get?.(placeId);
    return entry?.mapFunction === "urban_nature_place"
      && typeof entry.buildingTypeId === "string"
      && entry.buildingTypeId.endsWith("_park");
  }

  function isMappedTrainingArea(placeId) {
    const entry = W.CivicationCityMap?.get?.(placeId);
    return ["building_district_sports_park", "building_sports_field_commons",
      "building_outdoor_training_park", "building_forest_training_loop"].includes(entry?.buildingTypeId)
      || (isMappedPark(placeId) && Array.isArray(entry?.phaseTypes)
        && entry.phaseTypes.includes("outdoor_training"));
  }

  function isMappedLibrary(placeId) {
    const entry = W.CivicationCityMap?.get?.(placeId);
    return entry?.mapFunction === "learning_and_reflection_place"
      && ["building_library_urban", "building_public_library_knowledge_house",
        "building_national_library", "building_neighborhood_library"].includes(entry.buildingTypeId);
  }

  // Source snapshot checked 2026-12-04:
  // https://www.munch.no/besok-oss/ and https://www.munch.no/besok-oss/apningstider/
  // Reproduce the published regular free-admission rule in game time.
  // This does not check real tickets, capacity, current closures or eligibility.
  function isMunchFreeWindow(placeId, duration) {
    if (placeId !== "munch_museet"
      || W.CivicationCityMap?.get?.(placeId)?.buildingTypeId !== "building_highrise_art_museum") return false;
    const calendar = W.CivicationCalendar;
    const clock = calendar?.getClock?.();
    const date = calendar?.getGameDate?.(clock?.dayIndex);
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const day = new Date(date + "T00:00:00Z");
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date
      || day.getUTCDay() !== 3 || day.getUTCDate() > 7) return false;
    const month = day.getUTCMonth() + 1;
    if ([7, 8, 9].includes(month)) return false;
    // Exclude listed exceptional opening dates where a regular free evening
    // might otherwise be falsely inferred. Other future exceptions unknown.
    if (["01-01", "02-05", "05-01"].includes(date.slice(5))) return false;
    const minute = clock?.currentMinutes;
    return Number.isInteger(minute) && minute >= 18 * 60 && minute + duration <= 21 * 60;
  }

  function leisurePhaseAvailable(allowDinner=false) {
    const calendar = W.CivicationCalendar;
    const clock = calendar?.getClock?.();
    const start = clock?.currentMinutes;
    const day = clock?.dayIndex;
    const phaseEnd = calendar?.getCurrentPhaseEndMinute?.();
    // A started culture event occupies the optional leisure slot.
    if(!allowDinner&&clock?.cultureEventProgress?.dayIndex===day)return false;
    if (!(allowDinner?["lunch","afternoon","dinner","evening"]:["lunch","afternoon","evening"]).includes(clock?.phase)
      || !Number.isInteger(start) || start < 0 || start >= 1440
      || !Number.isInteger(day) || day < 1
      || !Number.isFinite(phaseEnd) || phaseEnd <= start) return false;

    const current = getCurrentAction();
    // Do not suggest a leisure detour as if a pending job or appointment
    // had been completed. The existing inbox remains authoritative.
    if (current?.isTaskGate || current?.workday_related === true
        || isWorkMail(findRawMailById(current?.id), clock.phase)
        || getAppointmentForAction(current?.id)?.state === "ready"
        || getAppointmentForAction(current?.id)?.state === "travel") return false;
    if (rawRuntimeRows().some(row => {
      const ev = eventOf(row);
      const spec = ev.spatial_appointment;
      return isOpenStatus(statusOf(row)) && spec?.day_index === day
        && phaseOf(ev) === clock.phase;
    })) return false;

    return true;
  }

  // A free morning offers map cards, not a new activity or commitment.
  // TravelState supplies the same walking estimate as the destination card.
  let morningCityMapRequested = false;
  function morningWalkSuggestions() {
    const clock = W.CivicationCalendar?.getClock?.();
    if (clock?.phase !== "morning" || W.CivicationState?.getActivePosition?.()
        || !document.querySelector("#civiLifestoryPanel [data-civi-free-morning]")
        || !W.CivicationDayProgression?.inspect?.()?.canAdvance
        || pendingCultureDeparture() || W.CivicationPlayerMeetForecast?.availableDeparture?.()) return [];
    const travel = W.CivicationTravelState;
    const location = travel?.getCurrentLocation?.();
    if (!travel || travel.getActiveMapTrip?.()
        || (location && (location.status !== "arrived" || location.dayIndex !== clock.dayIndex))) return [];
    const cityMap = W.CivicationCityMap;
    if (!morningCityMapRequested && cityMap?.isLoaded?.() === false && cityMap.load) {
      morningCityMapRequested = true;
      cityMap.load().then(scheduleRender, () => {});
    }
    const layer = W.CivicationHistoryGoPlaceLayer;
    const places = layer?.getPlaces?.();
    if (places === null && W.DataHub?.loadPlacesBase) layer.ensureLoaded?.();
    if (!Array.isArray(places)) return [];
    const suggestions = [];
    for (const place of places) {
      if (!place?.id || !place.name || place.id === location.placeId
          || (!isMappedPark(place.id) && !isMappedTrainingArea(place.id))) continue;
      const quote = travel.previewMapTravel?.(place);
      if (!quote?.ok || quote.crossesPhase || quote.resume || !Number.isInteger(quote.durationMinutes)
          || quote.durationMinutes < 1 || quote.durationMinutes > 25
          || quote.phaseEndMinute - quote.arrivalMinute < 15
          || W.CivicationPlayerMeetForecast?.leisureArrivalWarning?.(quote.arrivalMinute, place.id)) continue;
      suggestions.push({ id: place.id, name: place.name, travelMinutes: quote.durationMinutes });
    }
    return suggestions.sort((a, b) => a.travelMinutes - b.travelMinutes || a.id.localeCompare(b.id)).slice(0, 2);
  }

  function nearbyLeisurePlaces() {
    if (!leisurePhaseAvailable()) return [];
    const calendar=W.CivicationCalendar,clock=calendar.getClock();
    const start=clock.currentMinutes,day=clock.dayIndex,phaseEnd=calendar.getCurrentPhaseEndMinute();
    const travel = W.CivicationTravelState;
    const location = travel?.getCurrentLocation?.();
    if (location?.status !== "arrived" || location.dayIndex !== day
        || !Number.isInteger(location.calendarMinute) || location.calendarMinute > start) return [];
    const places = W.CivicationHistoryGoPlaceLayer?.getPlaces?.();
    if (!Array.isArray(places)) return [];
    const validCoords = p => Number.isFinite(p?.lat) && Number.isFinite(p?.lon)
      && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180;
    const origin = places.find(p => norm(p.id) === norm(location.placeId));
    if (!validCoords(origin)) return [];
    const types = {
      natur: "Natur", kunst: "Kunst", litteratur: "Litteratur", historie: "Historie",
      sport: "Sport", musikk: "Musikk", film_tv: "Film og TV",
      populaerkultur: "Populærkultur", subkultur: "Subkultur"
    };
    const rad = n => n * Math.PI / 180;
    function airDistance(p) {
      const a = Math.sin(rad(p.lat - origin.lat) / 2) ** 2
        + Math.cos(rad(origin.lat)) * Math.cos(rad(p.lat)) * Math.sin(rad(p.lon - origin.lon) / 2) ** 2;
      return Math.round(6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a)))));
    }
    return places.filter(p => validCoords(p) && norm(p.id) && norm(p.name)
      && (Object.prototype.hasOwnProperty.call(types, p.category) || isMappedPark(p.id) || isMappedLibrary(p.id) || isMappedTrainingArea(p.id)))
      .map(p => {
        const minutes = travel.estimateMapTravelMinutes?.(p.id);
        const distanceMeters = airDistance(p);
        return { id: norm(p.id), name: norm(p.name), type: isMappedPark(p.id) ? "Park" : isMappedLibrary(p.id) ? "Bibliotek" : types[p.category],
          distanceMeters, travelMinutes: minutes,
          phaseMinutesAfterTravel: Number.isInteger(minutes) && minutes >= 0
            ? Math.min(1440, phaseEnd) - start - minutes : null };
      })
      .filter(p => p.distanceMeters <= 1000 && p.phaseMinutesAfterTravel !== null
        && p.phaseMinutesAfterTravel >= 15)
      .sort((a,b) => a.distanceMeters - b.distanceMeters || a.id.localeCompare(b.id))
      .slice(0, 4);
  }

  // Pilot activity: spend time observing the surroundings outdoors at a
  // confirmed arrival, not entry to a venue or a physical History Go visit.
  // Shared activity definitions; each action is a simulated time allocation.
  // Reading/project work uses one's own material near a library. It does
  // not authorize entry, reserve a seat, borrow a book or verify learning.
  const LEISURE_ACTIVITIES = Object.freeze({
    outdoor: { title: "Utendørsavbrekk", duration: 15,
      label: "Se på omgivelsene", feedback: "Du tok et avbrekk utendørs." },
    park_walk: { title: "Parkvandring", duration: 30,
      label: "Gå en tur i parken", feedback: "Du gikk en tur i parken." },
    library_read: { title: "Leseøkt", duration: 30,
      label: "Les eget fagstoff ved biblioteket", feedback: "Du satte av tid til å lese eget fagstoff." },
    library_project: { title: "Prosjektøkt", duration: 45,
      label: "Arbeid med eget prosjekt ved biblioteket", feedback: "Du arbeidet en stund med ditt eget prosjekt." },
    museum_munch_free: { title: "Kunstbesøk", duration: 60,
      label: "Simuler et kunstbesøk på MUNCH", feedback: "Du satte av en time til kunst på MUNCH." },
    training_light: { title: "Lett treningsøkt", duration: 20,
      label: "Lett bevegelse og mobilitet utendørs", feedback: "Du gjennomførte en rolig økt med bevegelse og mobilitet." },
    training_endurance: { title: "Utholdenhetsøkt", duration: 40,
      label: "Gå eller jogg i eget tempo utendørs", feedback: "Du satte av tid til en utholdenhetsøkt i eget tempo." },
    recovery_break: { title:"Hvile etter trening",duration:15,
      label:"Sett av tid til å hvile etter treningen",feedback:"Du tok et rolig avbrekk etter treningen." }
  });
  // Dated programme snapshots, not a live ticket feed. A price of zero
  // is permitted only when the source explicitly offers free public entry.
  const CULTURE_PROGRAM = Object.freeze([
    Object.freeze({id:"cinemateket_milonga_20261107",placeId:"cinemateket_oslo",venue:"Cinemateket – Lemongrass",
      title:"Milonga Buenos Aires Style",category:"dance",date:"2026-11-07",startMinute:1200,duration:90,
      priceMinor:0,currency:"NOK",sourceUrl:"https://www.cinemateket.no/filmer/milonga-buenos-aires-style",sourceChecked:"2026-12-05",ticketRequired:false}),
    Object.freeze({id:"cinemateket_norsk_mangfold_20261201",placeId:"cinemateket_oslo",venue:"Cinemateket – Lillebil",
      title:"Filmhistorie: Norsk mangfold",category:"lecture",date:"2026-12-01",startMinute:1020,duration:45,
      priceMinor:0,currency:"NOK",sourceUrl:"https://www.cinemateket.no/filmer/norsk-mangfold",sourceChecked:"2026-12-05",ticketRequired:true}),
    Object.freeze({id:"cinemateket_nrk_jul_20261208",placeId:"cinemateket_oslo",venue:"Cinemateket – Tancred",
      title:"Fra NRK-arkivet: Julekalender spesial",category:"screening",date:"2026-12-08",startMinute:1080,duration:120,
      priceMinor:0,currency:"NOK",sourceUrl:"https://www.cinemateket.no/filmer/fra-nrk-arkivet-julekalender-spesial",sourceChecked:"2026-12-05",ticketRequired:true}),
    Object.freeze({"id":"cinemateket_mongoland_20261210","title":"Mongoland","venue":"Cinemateket – Tancred","date":"2026-12-10","startMinute":1245,"duration":84,"priceMinor":10000,"priceCategory":"Ordinær billett","sourceUrl":"https://www.cinemateket.no/filmer/mongoland","placeId":"cinemateket_oslo","category":"screening","currency":"NOK","sourceChecked":"2026-12-06","priceSourceUrl":"https://www.cinemateket.no/om-cinemateket/priser-og-praktisk-informasjon","priceKind":"published_category","ticketRequired":true}),
    Object.freeze({"id":"cinemateket_mongoland_20261218","title":"Mongoland","venue":"Cinemateket – Tancred","date":"2026-12-18","startMinute":1080,"duration":84,"priceMinor":10000,"priceCategory":"Ordinær billett","sourceUrl":"https://www.cinemateket.no/filmer/mongoland","placeId":"cinemateket_oslo","category":"screening","currency":"NOK","sourceChecked":"2026-12-06","priceSourceUrl":"https://www.cinemateket.no/om-cinemateket/priser-og-praktisk-informasjon","priceKind":"published_category","ticketRequired":true}),
    Object.freeze({"id":"cinemateket_julestjernen_20261219","title":"Reisen til julestjernen","venue":"Cinemateket – Lillebil","date":"2026-12-19","startMinute":900,"duration":92,"priceMinor":6000,"priceCategory":"Barnas cinematek","sourceUrl":"https://www.cinemateket.no/filmer/reisen-til-julestjernen","placeId":"cinemateket_oslo","category":"screening","currency":"NOK","sourceChecked":"2026-12-06","priceSourceUrl":"https://www.cinemateket.no/om-cinemateket/priser-og-praktisk-informasjon","priceKind":"published_category","ticketRequired":true}),
    Object.freeze({"id":"opera_arya_20261219","title":"Arja Saijonmaa: En sång om frihet","placeId":"operahuset","venue":"Operaen – Scene 2","category":"concert","date":"2026-12-19","startMinute":1140,"duration":140,"priceMinor":58000,"maxPriceMinor":58000,"priceCategory":"Publisert billettpris","sourceUrl":"https://www.operaen.no/forestillinger/arja-saijonmaa---en-sang-om-frihet-konsert","priceSourceUrl":"https://www.operaen.no/forestillinger/arja-saijonmaa---en-sang-om-frihet-konsert","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":false}),
    Object.freeze({"id":"opera_arya_20261220","title":"Arja Saijonmaa: En sång om frihet","placeId":"operahuset","venue":"Operaen – Scene 2","category":"concert","date":"2026-12-20","startMinute":960,"duration":140,"priceMinor":58000,"maxPriceMinor":58000,"priceCategory":"Publisert billettpris","sourceUrl":"https://www.operaen.no/forestillinger/arja-saijonmaa---en-sang-om-frihet-konsert","priceSourceUrl":"https://www.operaen.no/forestillinger/arja-saijonmaa---en-sang-om-frihet-konsert","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":false}),
    Object.freeze({"id":"opera_finley_20261219","title":"Gerald Finley i Operaen","placeId":"operahuset","venue":"Operaen – Hovedscenen","category":"concert","date":"2026-12-19","startMinute":1080,"duration":120,"priceMinor":19500,"maxPriceMinor":59500,"priceCategory":"Laveste publiserte priskategori","sourceUrl":"https://www.operaen.no/forestillinger/gerald-finley-i-operaen-konsert/","priceSourceUrl":"https://www.operaen.no/forestillinger/gerald-finley-i-operaen-konsert/","priceKind":"published_minimum","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":false}),
    Object.freeze({"id":"opera_orfeus_20261212","title":"Orfeus i underverdenen","placeId":"operahuset","venue":"Operaen – Hovedscenen","category":"operetta","date":"2026-12-12","startMinute":1080,"duration":170,"priceMinor":19500,"maxPriceMinor":89500,"priceCategory":"Laveste publiserte priskategori","sourceUrl":"https://www.operaen.no/forestillinger/orfeus-i-underverdenen-opera/","priceSourceUrl":"https://www.operaen.no/forestillinger/orfeus-i-underverdenen-opera/","priceKind":"published_minimum","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":false}),
    Object.freeze({"id":"oslonye_snofall_20261209","title":"Snøfall","placeId":"oslo_nye_teater_hovedscenen","venue":"Oslo Nye – Hovedscenen","category":"theatre","date":"2026-12-09","startMinute":1080,"duration":125,"priceMinor":81000,"maxPriceMinor":81000,"priceCategory":"Ordinær billett inkl. avgift","sourceUrl":"https://oslonye.no/forestillinger/snofall/","priceSourceUrl":"https://oslonye.no/forestillinger/snofall/","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":true}),
    Object.freeze({"id":"oslonye_snofall_20261212","title":"Snøfall","placeId":"oslo_nye_teater_hovedscenen","venue":"Oslo Nye – Hovedscenen","category":"theatre","date":"2026-12-12","startMinute":840,"duration":125,"priceMinor":81000,"maxPriceMinor":81000,"priceCategory":"Ordinær billett inkl. avgift","sourceUrl":"https://oslonye.no/forestillinger/snofall/","priceSourceUrl":"https://oslonye.no/forestillinger/snofall/","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":true}),
    Object.freeze({"id":"munch_museumsmandag_20261207","title":"Museumsmandag – sesongens utstillinger","placeId":"munch_museet","venue":"MUNCH","category":"museum_tour","date":"2026-12-07","startMinute":780,"duration":30,"priceMinor":22000,"priceCategory":"Voksen inngangsbillett – omvisning inkludert","sourceUrl":"https://www.munch.no/hva_skjer/museumsmandag-gratis-omvisning-munch/","priceSourceUrl":"https://www.munch.no/besok-oss/","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":true}),
    Object.freeze({"id":"munch_museumsmandag_20261214","title":"Museumsmandag – sesongens utstillinger","placeId":"munch_museet","venue":"MUNCH","category":"museum_tour","date":"2026-12-14","startMinute":780,"duration":30,"priceMinor":22000,"priceCategory":"Voksen inngangsbillett – omvisning inkludert","sourceUrl":"https://www.munch.no/hva_skjer/museumsmandag-gratis-omvisning-munch/","priceSourceUrl":"https://www.munch.no/besok-oss/","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":true}),
    Object.freeze({"id":"jordal_vif_lillehammer_20261217","title":"Vålerenga – Lillehammer","placeId":"jordal_amfi","venue":"Jordal Amfi","category":"ice_hockey","date":"2026-12-17","startMinute":1110,"duration":150,"priceMinor":22000,"priceCategory":"Publisert fra-pris","sourceUrl":"https://vif-hockey.ticketco.events/no/nb/e/vaalerengaishockey__lillehammer/e2207843-719f-4698-918d-b6bc581c4ffa","priceSourceUrl":"https://www.visitoslo.com/no/event/v-lerenga-lillehammer-2","priceKind":"published_minimum","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":true}),
    Object.freeze({"id":"intility_vif_rosenborg_20261205","title":"Vålerenga – Rosenborg","placeId":"intility_arena","venue":"Intility Arena","category":"football","date":"2026-12-05","startMinute":1080,"duration":120,"priceMinor":24900,"priceCategory":"Intilitytribunen – voksen, felt 101/102 og 107/108","sourceUrl":"https://vif-fotball.ticketco.events/no/nb/m/e/vaalerenga__rosenborg26","priceSourceUrl":"https://vif-fotball.ticketco.events/no/nb/m/e/vaalerenga__rosenborg26","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":true,"arrivalBufferMinutes":45,"arrivalSourceUrl":"https://www.vif-fotball.no/nyheter/over-12.000-solgte"}),
    Object.freeze({"id":"teknisk_vitenshow_20261219","title":"Vitenshow","placeId":"teknisk_museum","venue":"Norsk Teknisk Museum – Auditoriet","category":"science_show","date":"2026-12-19","startMinute":780,"duration":40,"priceMinor":20500,"priceCategory":"Voksen inngangsbillett – aktivitet inkludert","sourceUrl":"https://www.tekniskmuseum.no/program/juleprogram-19-20-desember","priceSourceUrl":"https://www.tekniskmuseum.no/billetter?lang=en","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":false,"registrationRequired":true}),
    Object.freeze({"id":"teknisk_vitenshow_20261220","title":"Vitenshow","placeId":"teknisk_museum","venue":"Norsk Teknisk Museum – Auditoriet","category":"science_show","date":"2026-12-20","startMinute":780,"duration":40,"priceMinor":20500,"priceCategory":"Voksen inngangsbillett – aktivitet inkludert","sourceUrl":"https://www.tekniskmuseum.no/program/juleprogram-19-20-desember","priceSourceUrl":"https://www.tekniskmuseum.no/billetter?lang=en","priceKind":"published_category","sourceChecked":"2026-12-06","currency":"NOK","ticketRequired":true,"approximateDuration":false,"registrationRequired":true})
  ]);
  // Keep a settled ticket separate from the attendance receipt. Calendar
  // recovery, abandonment and repeated clicks must not debit a second ticket.
  function validCultureDate(value){
    if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
    const date=new Date(value+"T00:00:00Z");
    return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
  }
  function cultureTicketRows(wallet){
    const rows=wallet?.nok_v1?.cultureTicketPurchases??[];
    if(!Array.isArray(rows)||rows.some(r=>!r||typeof r.eventId!=="string"||!r.eventId.trim()
      ||typeof r.eventTitle!=="string"||!r.eventTitle.trim()
      ||!Number.isSafeInteger(r.dayIndex)||r.dayIndex<1||r.id!==r.dayIndex+":culture-ticket:"+r.eventId
      ||!Number.isSafeInteger(r.amountMinor)||r.amountMinor<=0||r.currency!=="NOK"||r.status!=="paid"
      ||!validCultureDate(r.gameDateISO)||!validCultureDate(r.eventDateISO)||r.gameDateISO>r.eventDateISO
      ||typeof r.sourceUrl!=="string"||!r.sourceUrl.startsWith("https://")
      ||typeof r.priceSourceUrl!=="string"||!r.priceSourceUrl.startsWith("https://"))
      ||new Set(rows.map(r=>r.id)).size!==rows.length)return null;
    return rows;
  }
  function cultureBalanceMinor(wallet){
    const balance=wallet?.balance,minor=Math.round(balance*100);
    return typeof balance==="number"&&Number.isFinite(balance)&&balance>=0&&Number.isSafeInteger(minor)
      &&Math.abs(balance*100-minor)<0.000001?minor:null;
  }
  function cultureTicketStatus(event,dayIndex,wallet){
    if(event.priceMinor===0)return {ticketStatus:"free"};
    const ticketId=dayIndex+":culture-ticket:"+event.id;
    const rows=cultureTicketRows(wallet);
    if(!rows)return {ticketId,ticketStatus:"invalid_history"};
    const paid=rows.find(r=>r.id===ticketId);
    if(paid)return {ticketId,ticketStatus:paid.eventId===event.id&&paid.eventTitle===event.title
      &&paid.eventDateISO===event.date&&paid.gameDateISO===event.date&&paid.amountMinor===event.priceMinor
      &&paid.sourceUrl===event.sourceUrl&&paid.priceSourceUrl===event.priceSourceUrl?"paid":"invalid_history"};
    if(wallet?.nok_v1?.active!==true||wallet.nok_v1.version!==1)return {ticketId,ticketStatus:"nok_inactive"};
    const balanceMinor=cultureBalanceMinor(wallet);
    if(balanceMinor===null)return {ticketId,ticketStatus:"invalid_balance"};
    return {ticketId,ticketStatus:balanceMinor>=event.priceMinor?"available":"insufficient_funds",balanceMinor};
  }
  let culturePurchaseInFlight=false;
  function purchaseCultureTicket(quoted){
    if(culturePurchaseInFlight)return {ok:false,reason:"purchase_in_flight"};
    culturePurchaseInFlight=true;
    try{
      const q=cultureEventQuote(quoted?.id);
      if(!sameCultureQuote(q,quoted)||!["wait","ready"].includes(q.state)||q.travelMinutes!==0||q.priceMinor<=0)
        return {ok:false,reason:"stale"};
      if(q.ticketStatus!=="available")return {ok:false,reason:q.ticketStatus};
      const state=W.CivicationState,wallet=state?.getWallet?.();
      const fresh=cultureTicketStatus(q,q.dayIndex,wallet);
      if(fresh.ticketStatus!=="available"||fresh.balanceMinor!==q.balanceMinor||typeof state?.updateWallet!=="function")
        return {ok:false,reason:"stale"};
      const receipt={id:q.ticketId,eventId:q.id,eventTitle:q.title,dayIndex:q.dayIndex,
        eventDateISO:q.date,gameDateISO:q.date,currency:"NOK",status:"paid",amountMinor:q.priceMinor,
        sourceUrl:q.sourceUrl,priceSourceUrl:q.priceSourceUrl,priceKind:q.priceKind,
        sourceChecked:q.sourceChecked,priceCategory:q.priceCategory};
      try{state.updateWallet({...wallet,balance:(fresh.balanceMinor-q.priceMinor)/100,
        nok_v1:{...wallet.nok_v1,cultureTicketPurchases:[...cultureTicketRows(wallet),receipt]}});}catch{}
      const saved=state.getWallet();
      const paid=cultureTicketRows(saved)?.find(r=>r.id===q.ticketId);
      if(!paid||JSON.stringify(paid)!==JSON.stringify(receipt))return {ok:false,reason:"wallet_write_failed"};
      W.dispatchEvent(new Event("civi:leisureActivityChanged"));
      scheduleRender();
      return {ok:true,purchased:true,receipt,minutes:0};
    }catch{return {ok:false,reason:"payment_unavailable"};}
    finally{culturePurchaseInFlight=false;}
  }
  function deferrableCultureMail(eventId) {
    const ev = findRawMailById(eventId);
    return ev?.source_type === "daily_private_phase" && !ev.spatial_appointment
      && !ev.task_id && !ev.task_payload && ev.workday_related !== true
      && !W.CivicationTaskEngine?.getTaskByMailId?.(eventId);
  }

  function culturePhaseCanStartAfterEvent(phase, end) {
    const progression = W.CivicationDayProgression;
    const rows = progression?.getOpenItemsForPhase?.(phase);
    if (!Array.isArray(rows) || !rows.every(row => deferrableCultureMail(row.id))
        || W.CivicationLifestoryUI?.calendarStoryCheckpoint?.(phase)) return false;
    if (!rows.length) return progression.getPhaseCompletion?.(phase)?.isComplete === true;
    const boundary = W.CivicationCalendar?.getPhaseEndMinute?.(phase);
    let minutes = 0;
    for (const row of rows) {
      const ev = findRawMailById(row.id);
      const durations = (ev.choices || []).map(c => Number(c.duration_minutes ?? ev.work_minutes ?? ev.duration_minutes ?? 0));
      if (!durations.length || !durations.every(n => Number.isSafeInteger(n) && n >= 0)) return false;
      minutes += Math.max(...durations);
    }
    return Number.isInteger(boundary) && end + minutes < boundary;
  }

  function cultureGateOpen(phase,nextPhase=null,end=null){
    const progression=W.CivicationDayProgression;
    if(progression?.isAdvanceInFlight?.()!==false)return false;
    const state=progression.inspect?.();
    if(state?.phase!==phase||state.canAdvance!==true||state.phaseBundle?.isComplete!==true)return false;
    return !nextPhase || culturePhaseCanStartAfterEvent(nextPhase,end);
  }
  function cultureConflicts(now,end,atPlace,travel,ignoreMailId=null){
    for(const appt of acceptedSocialWalks().filter(p=>!p.completed&&p.timeState!=="elapsed")){
      if(appt.id===ignoreMailId)continue;
      if(appt.startMinute<end&&appt.endMinute>now)return true;
      if(appt.startMinute>=end){
        const onward=atPlace?travel.estimateMapTravelMinutes?.(appt.placeId):null;
        if(!Number.isInteger(onward)||end+onward>appt.startMinute)return true;
      }
    }
    return false;
  }
  // An event may span one adjacent private phase, never work or day-end.
  const CULTURE_PHASES=Object.freeze(["lunch","afternoon","dinner","evening"]);
  function nextCulturePhase(phase){
    const i=CULTURE_PHASES.indexOf(phase);
    return i>=0?CULTURE_PHASES[i+1]||null:null;
  }
  // An authored start/end survives reload, independently of the catalog.
  // Only an admitted player still at the venue can occupy a story slot.
  function activeCultureWindow(){
    const cal=W.CivicationCalendar,clock=cal?.getClock?.(),active=clock?.cultureEventProgress;
    if(!active||active.dayIndex!==clock.dayIndex||clock.currentMinutes!==active.boundary
      ||![active.fromPhase,active.toPhase].includes(clock.phase))return null;
    const event=CULTURE_PROGRAM.find(e=>e.id===active.id&&e.date===cal.getGameDate?.(clock.dayIndex));
    const travel=W.CivicationTravelState,loc=travel?.getCurrentLocation?.();
    if(!event||loc?.placeId!==event.placeId||loc?.dayIndex!==clock.dayIndex||travel?.getActiveMapTrip?.()
      ||active.startMinute!==event.startMinute||active.endMinute!==event.startMinute+event.duration
      ||active.boundary<=active.startMinute||active.boundary>=active.endMinute
      ||active.boundary!==cal.getPhaseEndMinute?.(active.fromPhase)
      ||nextCulturePhase(active.fromPhase)!==active.toPhase
      ||active.endMinute>=cal.getPhaseEndMinute?.(active.toPhase))return null;
    if(event.priceMinor>0&&cultureTicketStatus(event,clock.dayIndex,W.CivicationState?.getWallet?.()).ticketStatus!=="paid")return null;
    return {id:event.id,title:event.title,fromPhase:active.fromPhase,toPhase:active.toPhase};
  }
  function cultureEventQuote(eventId) {
    const event=CULTURE_PROGRAM.find(e=>e.id===eventId);
    const cal=W.CivicationCalendar,clock=cal?.getClock?.(),now=clock?.currentMinutes;
    if(!event||!Number.isSafeInteger(clock?.dayIndex)||!Number.isInteger(now)
      ||cal.getGameDate?.(clock.dayIndex)!==event.date)return null;
    const end=event.startMinute+event.duration;
    const key="civi_culture:"+event.id,receiptId=clock.dayIndex+":"+key;
    const catalog=W.CivicationHistoryGoPlaceLayer?.getPlaces?.();
    const place=catalog?.find(p=>p.id===event.placeId);
    const travel=W.CivicationTravelState;
    const minutes=travel?.estimateMapTravelMinutes?.(event.placeId);
    const atPlace=minutes===0&&travel?.getCurrentLocation?.()?.placeId===event.placeId&&!travel?.getActiveMapTrip?.();
    const active=clock.cultureEventProgress;
    const social=acceptedSocialWalks().find(p=>fixedCultureEvent(p.kind)&&p.eventId===event.id&&!p.completed&&(active?.id===event.id?active.socialMailId===p.id:phaseRank(clock.phase)<=phaseRank(p.phase)));
    const result={...event,socialMailId:social?.id||null,socialFriendName:social?.friendName||null,...cultureTicketStatus(event,clock.dayIndex,W.CivicationState?.getWallet?.()),endMinute:end,key,receiptId,dayIndex:clock.dayIndex,phase:clock.phase,
      currentMinute:now,travelMinutes:Number.isInteger(minutes)?minutes:null,
      latestDeparture:Number.isInteger(minutes)?event.startMinute-minutes:null};
    const withState=(state,extra={})=>({...result,...extra,state});
    const outcome=clock.dailyFlags?.[key];
    if(getLeisureHistory().some(r=>r.id===receiptId))return withState("completed");
    if(outcome?.day===clock.dayIndex)
      return withState(outcome.kind==="culture_event_left"?"interrupted":"completed");
    if(active?.dayIndex===clock.dayIndex){
      if(active.id!==event.id)return withState("blocked");
      const extra={inProgress:true,boundary:active.boundary,fromPhase:active.fromPhase,toPhase:active.toPhase};
      const state=s=>withState(s,extra);
      // On reload, arrival and ticket are already saved; the map catalogue
      // is loaded asynchronously. Missing coordinates during boot aren't an
      // interruption and must not turn the active ticket into a dead end.
      if(catalog===null)return state("restoring");
      if((active.socialMailId||null)!==(social?.id||null)||active.startMinute!==event.startMinute||active.endMinute!==end||nextCulturePhase(active.fromPhase)!==active.toPhase
        ||active.boundary!==cal.getPhaseEndMinute?.(active.fromPhase)||active.boundary<=event.startMinute
        ||end<=active.boundary||end>=cal.getPhaseEndMinute?.(active.toPhase)||!atPlace||!place||now!==active.boundary
        ||![active.fromPhase,active.toPhase].includes(clock.phase))return state("interrupted");
      if(W.CivicationDayProgression?.isAdvanceInFlight?.()===true)return state("transitioning");
      if(!Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items)||cultureConflicts(now,end,atPlace,travel,social?.id))return state("paused");
      if(clock.phase===active.fromPhase)return state(cultureGateOpen(active.fromPhase,active.toPhase,end)?"phase_transition":"paused");
      if(!leisurePhaseAvailable(true)||!culturePhaseCanStartAfterEvent(active.toPhase,end)
          ||(W.CivicationDayProgression.getOpenItemsForPhase(active.toPhase).length === 0
            && !cultureGateOpen(active.toPhase)))return state("paused");
      return state("resume");
    }
    if(now>event.startMinute)return withState("missed");
    if(!place||!Number.isInteger(minutes)||minutes<0)return withState("unavailable");
    if(now+minutes>event.startMinute)return withState("too_late");
    const phaseEnd=cal.getCurrentPhaseEndMinute?.();
    if(!Number.isFinite(phaseEnd)||event.startMinute>=phaseEnd)return withState("phase_boundary");
    const nextPhase=nextCulturePhase(clock.phase);
    const nextEnd=nextPhase?cal.getPhaseEndMinute?.(nextPhase):null;
    const crosses=end>phaseEnd&&!!nextPhase&&Number.isFinite(nextEnd)&&end<nextEnd;
    if(end>=phaseEnd&&!crosses)return withState("phase_boundary");
    if(!leisurePhaseAvailable(true)||!Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items))return withState("blocked");
    if(crosses&&!cultureGateOpen(clock.phase,nextPhase,end))return withState("blocked");
    if(cultureConflicts(now,end,atPlace,travel,social?.id))return withState("schedule_conflict");
    const extra=crosses?{boundary:phaseEnd,fromPhase:clock.phase,toPhase:nextPhase}:{};
    if(!atPlace)return withState("travel",extra);
    return withState(now<event.startMinute?"wait":"ready",extra);
  }
  function cultureEventsToday(){
    return CULTURE_PROGRAM.map(e=>cultureEventQuote(e.id)).filter(Boolean)
      .sort((a,b)=>a.startMinute-b.startMinute||a.id.localeCompare(b.id));
  }
  // Browsing future game dates does not create a quote, reservation, ticket
  // or simulated friend response. Location, balance and inbox must be
  // evaluated on the event day, not projected from today's position.
  function cultureProgramme(daysAhead=14){
    const cal=W.CivicationCalendar,clock=cal?.getClock?.();
    if(!Number.isSafeInteger(clock?.dayIndex)||clock.dayIndex<1||!Number.isInteger(daysAhead)||daysAhead<0||daysAhead>31)return [];
    const dates=new Map();
    for(let offset=0;offset<=daysAhead;offset++){
      const date=cal.getGameDate?.(clock.dayIndex+offset);
      if(validCultureDate(date)&&!dates.has(date))dates.set(date,offset);
    }
    if(!dates.has(cal.getGameDate?.(clock.dayIndex)))return [];
    return CULTURE_PROGRAM.filter(e=>dates.has(e.date)).map(e=>{
      const daysUntil=dates.get(e.date);
      return daysUntil===0?{...cultureEventQuote(e.id),daysUntil}:{
        ...e,daysUntil,endMinute:e.startMinute+e.duration,state:"future",travelMinutes:null,latestDeparture:null
      };
    }).sort((a,b)=>a.date.localeCompare(b.date)||a.startMinute-b.startMinute||a.id.localeCompare(b.id));
  }
  // A plan is a personal shortlist, never an appointment or a purchase.
  function culturePlanIds(clock){
    const raw=clock?.culturePlanIds;
    if(raw==null)return [];
    if(!Array.isArray(raw)||raw.some(id=>typeof id!=="string")||new Set(raw).size!==raw.length)return null;
    return raw;
  }
  function culturePlan(daysAhead=14){
    const ids=culturePlanIds(W.CivicationCalendar?.getClock?.());
    if(!ids)return {ok:false,events:[],remainingMinor:0};
    const events=cultureProgramme(daysAhead).filter(e=>ids.includes(e.id)).map(e=>{
      const closed=["completed","missed","too_late","interrupted"].includes(e.state);
      return {...e,remainingMinor:closed||e.ticketStatus==="paid"?0:e.priceMinor};
    });
    return {ok:true,events,remainingMinor:events.reduce((sum,e)=>sum+e.remainingMinor,0)};
  }
  function setCulturePlan(eventId,selected){
    const cal=W.CivicationCalendar,clock=cal?.getClock?.();
    const ids=culturePlanIds(clock);
    if(typeof selected!=="boolean"||typeof eventId!=="string"||!ids||!cal?.setClock)return {ok:false,reason:"invalid_plan"};
    const event=CULTURE_PROGRAM.find(e=>e.id===eventId);
    if(!event)return {ok:false,reason:"unknown_event"};
    if(ids.includes(eventId)===selected)return {ok:true,unchanged:true,selected};
    const q=cultureProgramme().find(e=>e.id===eventId);
    if(selected&&(!q||["completed","missed","too_late","interrupted"].includes(q.state)||q.inProgress))return {ok:false,reason:"unavailable"};
    if(selected&&CULTURE_PROGRAM.some(e=>ids.includes(e.id)&&e.date===event.date
      &&e.startMinute<event.startMinute+event.duration&&event.startMinute<e.startMinute+e.duration))
      return {ok:false,reason:"overlap"};
    const next=selected?[...ids,eventId]:ids.filter(id=>id!==eventId);
    try{cal.setClock({culturePlanIds:next});}catch{return {ok:false,reason:"storage"};}
    const saved=culturePlanIds(cal.getClock());
    if(!saved||saved.length!==next.length||next.some((id,i)=>saved[i]!==id))return {ok:false,reason:"storage"};
    W.dispatchEvent(new Event("civi:leisureActivityChanged"));
    scheduleRender();
    return {ok:true,selected};
  }
  // The daily agenda is a read-only projection of the shortlist and the
  // canonical accepted invitations. Never turn a reminder into a task gate.
  function cultureDayAgenda(){
    const clock=W.CivicationCalendar?.getClock?.();
    if(!Number.isInteger(clock?.currentMinutes))return [];
    const selected=new Set(culturePlan(0).events.map(e=>e.id));
    const accepted=acceptedSocialWalks().filter(p=>fixedCultureEvent(p.kind));
    const travel=W.CivicationTravelState;
    const trip=travel?.getActiveMapTrip?.();
    return cultureEventsToday().filter(q=>selected.has(q.id)||accepted.some(p=>p.eventId===q.id)).map(q=>{
      const appt=accepted.find(p=>p.eventId===q.id);
      const completed=q.state==="completed";
      const atVenue=!trip&&q.travelMinutes===0&&travel?.getCurrentLocation?.()?.placeId===q.placeId;
      const travelling=trip?.quote?.placeId===q.placeId;
      const minutes=trip&&!travelling?null:q.travelMinutes;
      const latest=Number.isInteger(minutes)&&minutes>=0?q.startMinute-minutes:null;
      const buffer=Number.isSafeInteger(q.arrivalBufferMinutes)&&q.arrivalBufferMinutes>=0?q.arrivalBufferMinutes:0;
      const recommended=latest===null?null:latest-buffer;
      const slack=latest===null?null:latest-clock.currentMinutes;
      const recommendedSlack=recommended===null?null:recommended-clock.currentMinutes;
      const status=completed?"completed":q.state==="interrupted"?"interrupted":q.inProgress?"in_progress":
        clock.currentMinutes>q.startMinute?"missed":atVenue?"arrived":trip&&!travelling?"other_trip":
        latest===null?"unknown":slack<0?"late":travelling?"travelling":
        recommendedSlack<=0?"depart_now":recommendedSlack<=15?"depart_soon":"later";
      return {...q,selected:selected.has(q.id),confirmed:!!appt,friendName:appt?.friendName||null,
        agendaStatus:status,minutesToDeparture:slack,recommendedDeparture:recommended,
        minutesToRecommendedDeparture:recommendedSlack,remainingMinor:completed||q.ticketStatus==="paid"?0:q.priceMinor};
    }).sort((a,b)=>a.startMinute-b.startMinute||a.id.localeCompare(b.id));
  }
  // Canonical stop for automatic inbox progression. Despite the original
  // name, a confirmed activity with a friend also reserves its departure
  // window. Explicit phase and travel actions keep their own advice/guards.
  function pendingCultureDeparture() {
    const cal = W.CivicationCalendar, clock = cal?.getClock?.();
    const end = cal?.getCurrentPhaseEndMinute?.();
    if (!Number.isInteger(end) || clock?.cultureEventProgress?.dayIndex === clock?.dayIndex) return null;
    const plans = new Set(culturePlanIds(clock) || []);
    return cultureEventsToday().find(q => q.startMinute < end && q.startMinute >= clock.currentMinutes
      && ["travel", "wait", "ready"].includes(q.state)
      && (q.ticketStatus === "paid" || ((plans.has(q.id) || q.socialMailId) && ["free", "available"].includes(q.ticketStatus))))
      || nonCultureSocialDepartures().find(q => q.latestDeparture >= clock.currentMinutes && q.latestDeparture < end)
      || null;
  }

  function culturePhaseAdvanceAdvice(target,rows=cultureDayAgenda()){
    const cal=W.CivicationCalendar,phase=cal?.getPhase?.();
    const from=PHASES.indexOf(phase),to=PHASES.indexOf(target);
    if(from<0||to<=from)return null;
    const targetMinute=cal?.getPhaseEndMinute?.(PHASES[to-1]);
    if(!Number.isInteger(targetMinute))return null;
    const threatened=[...rows,...nonCultureSocialDepartures()].filter(q=>
      ["later","depart_soon","depart_now","arrived"].includes(q.agendaStatus)
      &&Number.isInteger(q.latestDeparture)&&q.latestDeparture<targetMinute
      &&q.latestDeparture>=q.currentMinute)
      .sort((a,b)=>a.latestDeparture-b.latestDeparture);
    const first=threatened[0];
    if(!first)return null;
    let stop=from;
    for(let i=from+1;i<to;i++){
      const start=cal.getPhaseEndMinute(PHASES[i-1]);
      if(!Number.isInteger(start)||start>first.latestDeparture)break;
      stop=i;
    }
    return {phase:stop===from?target:PHASES[stop],warning:stop===from,title:first.title};
  }

  function cultureNokTicketBlocker(){
    const reason=W.CivicationEconomyUI?.nokActivationBlocker?.();
    if(reason==="UNSETTLED_LEGACY_PAYROLL")return "Billetten krever kroneøkonomi. Tidligere lønn må gjøres opp før du kan bytte.";
    if(reason==="ACTIVE_JOB_NOT_MAPPED")return "Du får ikke kjøpt billetten nå. Jobben din har ikke lønnsvilkår i kroner.";
    return "";
  }
  function cultureNokTicketText(blocker=cultureNokTicketBlocker()){
    return blocker||"Du trenger kroneøkonomi. Se Min økonomi.";
  }

  // Paying for a simulated ticket is a separate action from making a plan.
  // Show the prerequisite where the player makes the decision, not only
  // after they have walked to the venue.
  function cultureTicketAgendaText(q){
    if(!q.priceMinor)return "";
    if(q.ticketStatus==="paid")return "Spillbilletten er kjøpt.";
    if(q.ticketStatus==="nok_inactive")return "Spillbillett: "+q.priceMinor/100+" kr. "+cultureNokTicketText();
    if(q.ticketStatus==="insufficient_funds")return "Spillbillett: "+q.priceMinor/100+" kr. Du har ikke nok spillpenger nå.";
    if(q.ticketStatus==="available")return "Spillbillett: "+q.priceMinor/100+" kr. Kjøp den under Arrangementer når du er framme.";
    return "Spillbilletten er ikke tilgjengelig. Sjekk billettstatus under Arrangementer.";
  }

  function cultureDayAgendaHtml(rows=cultureDayAgenda()){
    const fmt=n=>String(Math.floor(Math.max(0,n)/60)).padStart(2,"0")+"."+String(Math.max(0,n)%60).padStart(2,"0");
    const labels={completed:"Gjennomført",interrupted:"Avbrutt",in_progress:"Pågående arrangement",missed:"Starttid passert",
      arrived:"Framme",other_trip:"En annen reise pågår",unknown:"Gangtid kan ikke beregnes",late:"For sent til fots etter dagens anslag",
      travelling:"På vei",depart_now:"Dra nå",depart_soon:"Snart tid for avreise",later:"Senere i dag"};
    if(!rows.length)return "";
    const catalog=W.CivicationHistoryGoPlaceLayer;
    if(typeof catalog?.ensureLoaded==="function"&&catalog.getPlaces?.()===null)labels.unknown="Beregner gangtid …";
    return '<h4>Dagens planlagte arrangementer</h4><p class="muted">Huskeliste og bekreftede venneavtaler. Ingen obligatoriske valg hoppes over.</p><ul>'+rows.map(q=>{
      const open=["later","depart_soon","depart_now","arrived","travelling"].includes(q.agendaStatus);
      const time=["later","depart_soon","depart_now","travelling"].includes(q.agendaStatus)&&Number.isInteger(q.recommendedDeparture)
        ?'<small>'+escapeHtml("Anbefalt avreise kl. "+fmt(q.recommendedDeparture)+(q.recommendedDeparture===q.latestDeparture?"":" · senest kl. "+fmt(q.latestDeparture))+" (gangtidsanslag)")+'</small>':"";
      return '<li><strong>'+escapeHtml(q.title)+'</strong><small>'+escapeHtml(q.venue+" · "+fmt(q.startMinute)+"–"+fmt(q.endMinute))+'</small>'
        +'<small>'+escapeHtml(q.confirmed?"Bekreftet venneavtale"+(q.friendName?" med "+q.friendName:""):"Eget planlagt ønske")+'</small>'
        +'<small>'+escapeHtml(q.state==="restoring"?"Henter stedet for å fortsette …":labels[q.agendaStatus]||"Ikke tilgjengelig")+'</small>'+time
        +(open&&q.priceMinor?'<small>'+escapeHtml(cultureTicketAgendaText(q))+'</small>':"")
        +(open?'<button type="button" class="civi-spatial-map-btn" data-civi-culture-agenda-map="'+escapeHtml(q.id)+'">Se sted og mulige møter</button>':"")+'</li>';
    }).join("")+'</ul>';
  }
  // Toast only while the game is open; the inline agenda remains visible
  // on every render. A new runtime may announce an imminent departure again.
  const cultureDepartureNotices=new Set();
  const cultureDepartureToastKey=(dayIndex,id)=>"civication:departure:"+dayIndex+":"+id;
  /** @param {Array<{id:string,dayIndex:number,title:string,agendaStatus:string}>} [rows] */
  function notifyCultureDepartures(rows=cultureDayAgenda()){
    if(typeof W.showToast!=="function")return 0;
    let count=0;
    for(const q of rows){
      if(!["depart_soon","depart_now","late"].includes(q.agendaStatus))continue;
      const key=q.dayIndex+":"+q.id+":"+q.agendaStatus;
      if(cultureDepartureNotices.has(key))continue;
      const message=q.agendaStatus==="late"?"Du rekker ikke "+q.title+" til fots etter dagens anslag."
        :q.agendaStatus==="depart_now"?"Dra nå til "+q.title+" (gangtidsanslag)."
        :"Snart tid for avreise til "+q.title+".";
      try{W.showToast(message,null,{key:cultureDepartureToastKey(q.dayIndex,q.id)});cultureDepartureNotices.add(key);count++;}catch{}
    }
    return count;
  }
  function decorateCultureDayAgenda(){
    const panel=document.getElementById("civiDayPlaces")||document.getElementById("civiLifestoryPanel");
    if(!panel)return false;
    const old=panel.querySelector("#civiCultureDayAgenda");
    const rows=cultureDayAgenda();
    const catalog=W.CivicationHistoryGoPlaceLayer;
    // Min dag also needs coordinates when the map has never been opened.
    const clock=W.CivicationCalendar?.getClock?.();
    const active=clock?.cultureEventProgress;
    if((rows.some(row=>row.agendaStatus==="unknown") || (active&&active.dayIndex===clock.dayIndex))
      &&catalog?.getPlaces?.()===null)catalog.ensureLoaded?.();
    const html=cultureDayAgendaHtml(rows);
    if(!html){
      if(old){old.remove();W.dispatchEvent?.(new Event("civi:cultureAgendaChanged"));}
      return false;
    }
    if(!old||old.innerHTML!==html){
      const section=old||document.createElement("section");
      section.id="civiCultureDayAgenda";
      section.setAttribute("aria-label","Dagens planlagte arrangementer");
      section.innerHTML=html;
      if(!old)panel.appendChild(section);
      W.dispatchEvent?.(new Event("civi:cultureAgendaChanged"));
    }
    notifyCultureDepartures(rows);
    return true;
  }
  function sameCultureQuote(q,quoted){
    return q&&quoted&&["id","dayIndex","phase","currentMinute","startMinute","endMinute","state","boundary","fromPhase","toPhase","ticketId","ticketStatus","priceMinor","balanceMinor","socialMailId"].every(k=>q[k]===quoted[k]);
  }
  async function advanceCultureEventPhase(quoted){
    const q=cultureEventQuote(quoted?.id);
    if(!sameCultureQuote(q,quoted)||q.state!=="phase_transition")return {ok:false,reason:"stale"};
    // The ordinary controller owns phase changes, gates and inbox delivery.
    const result=await W.CivicationDayProgression.advancePhaseIfReady({cultureEventId:q.id});
    scheduleRender();
    return {ok:result?.advanced===true,reason:result?.reason,completed:false,transition:true,minutes:0};
  }
  function performCultureEvent(quoted,action){
    const q=cultureEventQuote(quoted?.id);
    if(!sameCultureQuote(q,quoted))return {ok:false,reason:"stale"};
    const cal=W.CivicationCalendar,before=cal.getClock();
    if(action==="cancel"&&q.inProgress&&!["transitioning","restoring"].includes(q.state)){
      const outcome={day:q.dayIndex,kind:"culture_event_left",minute:before.currentMinutes};
      try{cal.setClock({cultureEventProgress:null,dailyFlags:{...(before.dailyFlags||{}),[q.key]:outcome}});}
      catch{return {ok:false,reason:"storage"};}
      const saved=cal.getClock();
      if(saved.cultureEventProgress!==null||saved.dailyFlags?.[q.key]?.kind!==outcome.kind)
        return {ok:false,reason:"storage"};
      W.dispatchEvent?.(new Event("civi:cultureOccupationChanged"));
      scheduleRender();return {ok:true,cancelled:true,completed:false,minutes:0};
    }
    if(!((action==="wait"&&q.state==="wait")||(action==="complete"&&["ready","resume"].includes(q.state))))
      return {ok:false,reason:"stale"};
    const startCross=action==="complete"&&q.state==="ready"&&Number.isInteger(q.boundary);
    const complete=action==="complete"&&!startCross;
    const nextMinute=startCross?q.boundary:complete?q.endMinute:q.startMinute;
    const patch={currentMinutes:nextMinute,lastAdvancedAt:Date.now()};
    if((startCross||complete)&&(q.currency!=="NOK"||(q.priceMinor>0&&q.ticketStatus!=="paid")))return {ok:false,reason:"ticket_required"};
    if(startCross)patch.cultureEventProgress={id:q.id,dayIndex:q.dayIndex,startMinute:q.startMinute,endMinute:q.endMinute,
      boundary:q.boundary,fromPhase:q.fromPhase,toPhase:q.toPhase,socialMailId:q.socialMailId};
    if(complete){
      const shared=q.socialMailId?acceptedSocialWalks().find(p=>p.id===q.socialMailId):null;
      if(q.socialMailId&&!shared)return {ok:false,reason:"stale"};
      patch.leisureHistory=[...getLeisureHistory(),{id:q.receiptId,dayIndex:q.dayIndex,kind:shared?socialActivityDefinition(shared.kind).receiptKind:"culture_event",
        ...(shared?{mailId:shared.id,friendId:shared.friendId,friendName:shared.friendName,relationshipSeed:shared.relationshipSeed}:{}),
        eventId:q.id,eventTitle:q.title,placeId:q.placeId,placeName:q.venue,phase:q.fromPhase||q.phase,
        ...(q.inProgress?{phases:[q.fromPhase,q.toPhase]}:{}),
        startMinute:q.startMinute,endMinute:q.endMinute,costNok:q.priceMinor/100,sourceUrl:q.sourceUrl,
        ...(q.priceMinor>0?{ticketId:q.ticketId,priceSourceUrl:q.priceSourceUrl}:{})}];
      patch.dailyFlags={...(before.dailyFlags||{}),[q.key]:{day:q.dayIndex,kind:"culture_event",startMinute:q.startMinute,endMinute:q.endMinute}};
      if(q.inProgress)patch.cultureEventProgress=null;
    }
    try{cal.setClock(patch);}catch{return {ok:false,reason:"storage"};}
    const saved=cal.getClock();
    if(saved.dayIndex!==q.dayIndex||saved.currentMinutes!==nextMinute
      ||(startCross&&saved.cultureEventProgress?.id!==q.id)
      ||(complete&&(!saved.dailyFlags?.[q.key]||!saved.leisureHistory?.some(r=>r.id===q.receiptId)
        ||(q.inProgress&&saved.cultureEventProgress!==null))))return {ok:false,reason:"storage"};
    if(complete&&q.socialMailId)W.CivicationFriendMessages?.reconcileSharedWalkRelationship?.(q.receiptId);
    if(startCross||(complete&&q.inProgress))W.dispatchEvent?.(new Event("civi:cultureOccupationChanged"));
    if(complete&&q.inProgress) void W.CivicationDailyMailBuilder?.enqueuePhaseBundle?.(W.HG_CiviEngine || null)
      ?.catch?.(() => {});
    scheduleRender();
    return {ok:true,completed:complete,inProgress:startCross,minutes:nextMinute-q.currentMinute};
  }
  function cultureEventsHtml(upcomingOpen=false){
    const fmt=n=>String(Math.floor(n/60)).padStart(2,"0")+"."+String(n%60).padStart(2,"0");
    const programme=cultureProgramme();
    const events=programme.filter(e=>e.daysUntil===0),upcoming=programme.filter(e=>e.daysUntil>0);
    const plan=culturePlan(),selectedIds=new Set(plan.events.map(e=>e.id));
    const futureInvites=W.CivicationMailEngine?.getFutureCultureInvitations?.()||[];
    if(!programme.length)return "";
    const states={completed:"Gjennomført",missed:"Arrangementet har startet",too_late:"Du rekker ikke fram til start",
      unavailable:"Reisetid eller sted ikke tilgjengelig",phase_boundary:"Arrangementet går over en fasegrense eller ligger i en senere fase",
      blocked:"Andre gjøremål eller manglende dagsplan",schedule_conflict:"Avtalen kolliderer med et annet møte",
      travel:"Reis til stedet før start",wait:"Framme – vent til start",ready:"Klar til gjennomføring",
      phase_transition:"Pågående arrangement – gå videre til neste dagsfase",transitioning:"Dagsfasen oppdateres",
      resume:"Fortsett arrangementet",paused:"Arrangementet er satt på vent av dagsoppgaver eller en avtale",
      restoring:"Henter stedet for å fortsette …",interrupted:"Arrangementet er avbrutt – ingen fullføring registrert"};
    const ticketText={paid:"Spillbillett kjøpt",available:"Billett må kjøpes før start",insufficient_funds:"Ikke nok penger",nok_inactive:cultureNokTicketText(),invalid_history:"Billettregnskapet kan ikke bekreftes",invalid_balance:"Saldoen kan ikke bekreftes"};
    const button=(q,action,label)=>'<button type="button" class="civi-spatial-map-btn" data-civi-culture-event="'+escapeHtml(q.id)+'" data-civi-culture-state="'+q.state+'" data-civi-culture-day="'+q.dayIndex+'" data-civi-culture-minute="'+q.currentMinute+'" data-civi-culture-phase="'+escapeHtml(q.phase)+'" data-civi-culture-action="'+action+'">'+escapeHtml(label)+'</button>';
    const planButton=q=>{
      if(!plan.ok)return "";
      const selected=selectedIds.has(q.id);
      if(!selected&&(["completed","missed","too_late","interrupted"].includes(q.state)||q.inProgress))return "";
      return '<button type="button" class="civi-spatial-map-btn" data-civi-culture-plan-id="'+escapeHtml(q.id)
        +'" data-civi-culture-plan-action="'+(selected?"remove":"add")+'">'+(selected?"Fjern fra min plan":"Legg i min plan")+'</button>';
    };
    const futureControls=e=>{
      const kind=Object.keys(SOCIAL_ACTIVITY_KINDS).find(k=>fixedCultureEvent(k)?.id===e.id);
      if(!kind)return "";
      const invites=futureInvites.filter(p=>p.eventId===e.id&&!(p.direction==="incoming"&&p.status==="proposed"));
      const btn=(p,action,label)=>'<button type="button" class="civi-spatial-map-btn" data-civi-walk-id="'+escapeHtml(p.id)+'" data-civi-walk-action="'+action+'">'+label+'</button>';
      return '<button type="button" class="civi-spatial-map-btn" data-civi-culture-future-map="'+escapeHtml(e.id)+'">Se sted og inviter venn</button>'
        +invites.map(p=>'<small>'+escapeHtml(p.friendName+" · "+({proposed:"Venter på svar",accepted:"Bekreftet avtale",declined:"Takket nei",cancelled:"Avlyst",expired:"Utløpt"}[p.status]||"Forslag"))+'</small>'
          +(p.status==="proposed"?btn(p,"reply","Sjekk simulert svar"):"")
          +(canCancelCultureInvitation(p)?btn(p,"cancel_culture","Avlys avtale"):"")).join("");
    };
    const planSummary=plan.ok?'<p><strong>Min arrangementsplan</strong> · '+plan.events.length
      +' valgte · '+(plan.remainingMinor/100)+' kr i gjenstående anslåtte billettutgifter</p>'
      +'<p class="muted">En personlig huskeliste, ikke en bekreftet avtale. Ingen betaling, invitasjon eller reise registreres. Reisetid vurderes på dagen.</p>'
      :'<p class="muted">Arrangementsplanen kan ikke leses.</p>';
    return '<h4>Arrangementer</h4><p class="muted">Kultur og idrett på spilldatoen. Datert programgrunnlag, ikke levende billettsalg. Ingen plass reserveres.</p>'+planSummary+'<h5>I dag</h5>'
      +(events.length?'<ul>'+events.map(q=>'<li><strong>'+escapeHtml(q.title)+'</strong><small>'+escapeHtml(q.venue+" · "+fmt(q.startMinute)+"–"+fmt(q.endMinute)+" · "+(q.approximateDuration?"ca. ":"")+q.duration+" min · "+(q.priceMinor/100)+" kr")+'</small>'
        +'<small>'+escapeHtml(states[q.state]||"Ikke tilgjengelig")+'</small>'
        +(selectedIds.has(q.id)?'<small>I min arrangementsplan</small>':"")+planButton(q)
        +(q.socialFriendName?'<small>'+escapeHtml("Avtalt med "+q.socialFriendName+" · hver betaler sin egen billett")+'</small>':"")
        +(q.priceMinor>0?'<small>'+escapeHtml(q.priceCategory+" · "+(ticketText[q.ticketStatus]||"Billettstatus ukjent"))+'</small><small>Spillpris fra publisert priskategori. Ingen virkelig billett kjøpes. <a href="'+escapeHtml(q.priceSourceUrl)+'" target="_blank" rel="noopener noreferrer">Priskilde</a></small>':q.ticketRequired?'<small>Kilden krever plassbillett. Ingen faktisk billett utstedes.</small>':"")
        +(q.category==="museum_tour"?'<small>Omvisningen er gratis, men krever gyldig inngangsbillett. Spillbilletten dekker inngang. Ingen ekte drop-in-plass reserveres.</small>':"")
        +(["ice_hockey","football"].includes(q.category)?'<small>Spillet bruker arrangørens planlagte arrangementsvindu, inkludert pauser. Faktisk kampslutt kan variere.</small>':"")
        +(q.registrationRequired?'<small>Kilden krever påmelding i resepsjonen. Ingen ekte påmelding foretas.</small>':"")
        +(q.priceKind==="published_minimum"?'<small>'+escapeHtml((Number.isSafeInteger(q.maxPriceMinor)?"Publisert prisintervall: "+q.priceMinor/100+"–"+q.maxPriceMinor/100:"Publisert fra-pris: "+q.priceMinor/100)+" kr. Spillet bruker nedre prispunkt, ikke bekreftet ledig sete eller rabattberettigelse.")+'</small>':"")
        +(q.priceMinor>0&&q.ticketStatus==="available"&&["wait","ready"].includes(q.state)?button(q,"buy","Kjøp spillbillett · "+q.priceMinor/100+" kr"):"")
        +(Number.isInteger(q.latestDeparture)&&!q.inProgress&&!["completed","missed","too_late","interrupted"].includes(q.state)?'<small>'+escapeHtml("Senest avreise kl. "+fmt(q.latestDeparture)+" (gangtidsanslag)")+'</small>':"")
        +(Number.isInteger(q.arrivalBufferMinutes)&&Number.isInteger(q.travelMinutes)&&!q.inProgress&&!["completed","missed","too_late","interrupted"].includes(q.state)
          ?'<small>'+escapeHtml("Anbefalt framme kl. "+fmt(q.startMinute-q.arrivalBufferMinutes)+(q.travelMinutes>0?" · anbefalt avreise kl. "+fmt(Math.max(0,q.startMinute-q.arrivalBufferMinutes-q.travelMinutes)):""))+' · <a href="'+escapeHtml(q.arrivalSourceUrl)+'" target="_blank" rel="noopener noreferrer">Arrangørens oppmøteråd</a></small>':"")
        +'<small><a href="'+escapeHtml(q.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Programkilde</a></small>'
        +(["travel","phase_boundary"].includes(q.state)?'<button type="button" class="civi-spatial-map-btn" data-civi-culture-map="'+escapeHtml(q.id)+'">Se sted</button>':"")
        +(q.state==="wait"?button(q,"wait","Vent til programstart"):q.state==="ready"&&["free","paid"].includes(q.ticketStatus)?button(q,"complete",q.boundary?"Start arrangementet":"Gjennomfør i spillet"):q.state==="phase_transition"?button(q,"advance","Gå videre til neste fase"):q.state==="resume"&&["free","paid"].includes(q.ticketStatus)?button(q,"complete","Fullfør arrangementet"):"")
        +(q.inProgress&&!["transitioning","restoring"].includes(q.state)?button(q,"cancel","Avbryt arrangementet"):"")
        +(q.ticketStatus==="paid"&&q.state!=="completed"?'<small>Betalt spillbillett tilbakeføres ikke automatisk ved avbrudd eller uteblivelse.</small>':"")
        +'</li>').join("")+'</ul>':'<p>Ingen registrerte arrangementer på dagens spilldato.</p>')
      +(upcoming.length?'<details data-civi-upcoming-programme'+(upcomingOpen?' open':'')+'><summary>Neste 14 spilldager · '+upcoming.length+' arrangementer</summary><p>Reisetid, saldo, venner og deltakelse kontrolleres på arrangementsdagen. Du kan invitere venner til utvalgte arrangementer. Ingen forhåndskjøp.</p><ul>'+upcoming.map(e=>'<li><strong>'+escapeHtml(e.title)+'</strong><small>'+escapeHtml(e.date+" · "+fmt(e.startMinute)+"–"+fmt(e.endMinute)+" · "+e.venue)+'</small><small>'+escapeHtml((e.approximateDuration?"ca. ":"")+e.duration+" min · "+(e.priceKind==="published_minimum"?"fra ":"")+e.priceMinor/100+" kr")+'</small>'+(selectedIds.has(e.id)?'<small>I min arrangementsplan</small>':"")+planButton(e)+futureControls(e)+'<small><a href="'+escapeHtml(e.sourceUrl)+'" target="_blank" rel="noopener noreferrer">Programkilde</a></small></li>').join("")+'</ul></details>':'<p>Ingen registrerte arrangementer de neste 14 spilldagene.</p>');
  }
  function leisureCommitments(clock, protectPersonalPlan) {
    const now = clock.currentMinutes;
    const accepted = acceptedSocialWalks().filter(p => !p.completed && p.startMinute >= now);
    const commitments = accepted.map(p => ({
      placeId: p.placeId, placeName: p.placeName, startMinute: p.startMinute,
      eventId: fixedCultureEvent(p.kind)?.id || null,
      title: fixedCultureEvent(p.kind)?.title || "avtalen" + (p.friendName ? " med " + p.friendName : ""),
      ...(p.kind === "home_visit" ? { homeVisitId: p.id } : {}),
      confirmed: true
    }));
    if (protectPersonalPlan) {
      const selected = new Set(culturePlanIds(clock) || []);
      for (const event of cultureEventsToday()) {
        if (["completed", "missed", "too_late", "interrupted"].includes(event.state)
          || accepted.some(p => p.eventId === event.id)
          || (!selected.has(event.id) && event.ticketStatus !== "paid")) continue;
        commitments.push({ placeId: event.placeId, placeName: event.venue, startMinute: event.startMinute, title: event.title, eventId: event.id,
          confirmed: event.ticketStatus === "paid" });
      }
    }
    return commitments;
  }

  function commitmentDepartures(commitments, estimate) {
    return commitments.map(item => {
      const minutes = estimate(item.placeId);
      const walking = Number.isInteger(minutes) && minutes >= 0 ? minutes : null;
      return { ...item, walking, latestDeparture: walking === null ? null : item.startMinute - walking };
    }).sort((a, b) => (a.latestDeparture ?? a.startMinute) - (b.latestDeparture ?? b.startMinute));
  }

  function firstLeisureConflict(rows, now, duration) {
    // A later event can need an earlier departure. Check all commitments.
    return rows.find(item => item.latestDeparture === null
      ? item.confirmed || now + duration > item.startMinute
      : now + duration > item.latestDeparture) || null;
  }

  function leisureScheduleConflict(clock, duration, protectPersonalPlan) {
    const travel = W.CivicationTravelState;
    const rows = commitmentDepartures(leisureCommitments(clock, protectPersonalPlan),
      id => travel?.estimateMapTravelMinutes?.(id));
    return firstLeisureConflict(rows, clock.currentMinutes, duration);
  }

  function previewPrivateStoryTime(minutes) {
    const calendar = W.CivicationCalendar;
    const clock = calendar?.getClock?.();
    const runtime = W.CivicationDailyMailBuilder?.inspect?.()?.runtime;
    if (!clock || !Number.isSafeInteger(minutes) || minutes < 1
        || runtime?.calendar_day !== clock.dayIndex || !Array.isArray(runtime?.items)) {
      return { ok: false, reason: "loading" };
    }
    if (!leisurePhaseAvailable() || W.CivicationWorkdayRuntime?.getRuntime?.()?.active === true
        || W.CivicationTravelState?.getActiveMapTrip?.()) return { ok: false, reason: "busy" };
    const end = clock.currentMinutes + minutes;
    if (end > calendar.getCurrentPhaseEndMinute()) return { ok: false, reason: "phase" };
    const conflict = leisureScheduleConflict(clock, minutes, true);
    const here = W.CivicationTravelState?.getCurrentLocation?.()?.placeId;
    const player = W.CivicationPlayerMeetForecast?.leisureArrivalWarning?.(end, here);
    if (conflict || player) return { ok: false, reason: "commitment" };
    return { ok: true, day: clock.dayIndex, start: clock.currentMinutes, end, phase: clock.phase };
  }

  function homeWalkConflict(homeId, minutes) {
    const clock = W.CivicationCalendar?.getClock?.();
    if (!clock || !Number.isInteger(minutes) || minutes < 1) return null;
    const travel = W.CivicationTravelState;
    const rows = commitmentDepartures(leisureCommitments(clock, true),
      id => travel?.estimateWalkBetweenPlaces?.(homeId, id));
    const local = firstLeisureConflict(rows, clock.currentMinutes, minutes);
    const player = W.CivicationPlayerMeetForecast?.leisureArrivalWarning?.(clock.currentMinutes + minutes, homeId);
    // Consult the shared server-owned forecast. Do not turn a participant
    // agreement into local mail, a local calendar row or a completion.
    return player && (!local || player.startMinute < local.startMinute)
      ? { title: "spillermøtet på St. Hanshaugen", startMinute: player.startMinute } : local;
  }

  function culturePrepBeforeDeparture(appointment, clock, phaseEnd) {
    const event = CULTURE_PROGRAM.find(e => e.id === appointment.eventId);
    if (!event || !Number.isInteger(phaseEnd) || event.startMinute >= phaseEnd
        || event.startMinute + event.duration <= phaseEnd) return { minutes: 0, pending: false };
    // An event crossing phases needs the current phase cleared before it
    // starts. Count only the minimum duration implied by the real choices;
    // do not select an answer or claim that later tasks are accounted for.
    const progression = W.CivicationDayProgression;
    const open = progression?.getOpenItemsForPhase?.(clock.phase);
    if (!Array.isArray(open)) return { minutes: 0, pending: true };
    let minutes = 0;
    for (const row of open) {
      const ev = findRawMailById(row.id);
      if (ev?.source_type !== "daily_private_phase" || ev.spatial_appointment || ev.task_id
          || ev.task_payload || !Array.isArray(ev.choices) || !ev.choices.length) continue;
      const durations = ev.choices.map(c => Number(c.duration_minutes ?? ev.work_minutes ?? ev.duration_minutes ?? 0));
      if (durations.every(n => Number.isSafeInteger(n) && n >= 0)) minutes += Math.min(...durations);
    }
    return { minutes, pending: open.length > 0 || progression.inspect?.()?.canAdvance !== true };
  }

  function afterShiftRoutePlan() {
    const plan = W.CivicationDayFlow?.afterShift?.();
    const cal = W.CivicationCalendar, clock = cal?.getClock?.();
    const travel = W.CivicationTravelState;
    const nearby = plan?.destination;
    const activity = nearby && LEISURE_ACTIVITIES[nearby.activity];
    if (!activity || !Number.isInteger(clock?.currentMinutes)) return null;
    const commitments = leisureCommitments(clock, true);
    const catalog = W.CivicationHistoryGoPlaceLayer;
    const now = clock.currentMinutes;
    const via = travel?.previewMapTravel?.(catalog?.getCatalogPlace?.(nearby.id));
    const phaseEnd = cal.getCurrentPhaseEndMinute?.();
    const stopEnd = now + plan.minutes + activity.duration;
    const canPause = via?.ok === true && !via.crossesPhase
      && Number.isInteger(phaseEnd) && stopEnd < phaseEnd
      && clock.cultureEventProgress?.dayIndex !== clock.dayIndex && leisurePhaseAvailable(true)
      && Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items)
      && !getLeisureHistory().some(r => r.dayIndex === clock.dayIndex && r.kind === nearby.activity && r.placeId === nearby.id);
    if (!commitments.length) {
      return canPause ? { appointment: null, activity: { title: activity.title, minutes: activity.duration },
        finishMinute: stopEnd } : null;
    }
    const directRows = commitmentDepartures(commitments, id => travel?.estimateMapTravelMinutes?.(id));
    const appointment = directRows.find(row => row.latestDeparture === null || row.latestDeparture >= now) || directRows[0];
    const prep = culturePrepBeforeDeparture(appointment, clock, phaseEnd);
    const onwardRows = commitmentDepartures(commitments, id => travel?.estimateWalkBetweenPlaces?.(nearby.id, id));
    const onward = onwardRows.find(row => row.placeId === appointment.placeId && row.startMinute === appointment.startMinute);
    const directPlace = appointment.homeVisitId ? acceptedHomeVisitTarget(appointment.placeId)
      : catalog?.getCatalogPlace?.(appointment.placeId);
    const directQuote = travel?.previewMapTravel?.(directPlace);
    const directArrival = appointment.walking === null ? null : now + appointment.walking;
    const conflict = firstLeisureConflict(onwardRows, now, plan.minutes + activity.duration);
    const detourArrival = onward?.walking == null ? null : stopEnd + onward.walking;
    return { now, appointment, prep, activity: { title: activity.title, minutes: activity.duration },
      detour: { firstMinutes: plan.minutes, onwardMinutes: onward?.walking ?? null, arrivalMinute: detourArrival,
        ok: canPause && detourArrival !== null && !conflict && detourArrival + prep.minutes <= appointment.startMinute
          && onwardRows.every(row => row.walking !== null),
        conflictTitle: conflict?.title || null },
      direct: { arrivalMinute: directArrival, reason: directQuote?.reason,
        ok: directQuote?.ok === true && appointment.latestDeparture !== null && now + prep.minutes <= appointment.latestDeparture } };
  }

  function outdoorActivityAvailability(placeId, kind = "outdoor") {
    if (!Object.prototype.hasOwnProperty.call(LEISURE_ACTIVITIES, kind)) return null;
    if (kind === "park_walk" && !isMappedPark(placeId)) return null;
    if (["library_read", "library_project"].includes(kind) && !isMappedLibrary(placeId)) return null;
    if (kind.startsWith("training_") && !isMappedTrainingArea(placeId)) return null;
    const duration = LEISURE_ACTIVITIES[kind].duration;
    if (kind === "museum_munch_free" && !isMunchFreeWindow(placeId, duration)) return null;
    const calendar = W.CivicationCalendar;
    const clock = calendar?.getClock?.();
    // A not-yet-loaded day queue is not evidence of free time.
    const runtime = W.CivicationDailyMailBuilder?.inspect?.()?.runtime;
    if (!Array.isArray(runtime?.items) || !calendar?.setClock) return null;
    // At the end of the mapped shift, allow only its matching
    // local activity during the dinner phase. Do not widen general leisure
    // hours or let this branch override tasks, appointments or an active show.
    const afterShift = W.CivicationDayFlow?.afterShiftActivity?.(placeId) === kind
      && clock?.cultureEventProgress?.dayIndex !== clock?.dayIndex && leisurePhaseAvailable(true);
    const destination = afterShift && W.CivicationHistoryGoPlaceLayer?.getCatalogPlace?.(placeId);
    const place = destination ? { id: placeId, name: destination.name,
      phaseMinutesAfterTravel: Math.min(1440, calendar.getCurrentPhaseEndMinute()) - clock.currentMinutes }
      : nearbyLeisurePlaces().find(p => p.id === placeId && p.travelMinutes === 0);
    if (!place || place.phaseMinutesAfterTravel <= duration) return null;
    const conflict = leisureScheduleConflict(clock, duration, afterShift);
    if (conflict) return { conflict, quote: null };
    const key = "civi_leisure_" + kind + ":" + place.id;
    const trainingKey = "civi_leisure_training_day";
    const training = kind.startsWith("training_");
    // The two pilot intensities are alternatives, not stackable workouts.
    const history = getLeisureHistory();
    if (kind==="recovery_break" && ((!isMappedPark(placeId) && !isMappedTrainingArea(placeId))
      || !history.some(r=>r.dayIndex===clock.dayIndex && (r.kind.startsWith("training_")||r.kind==="shared_training") && r.endMinute<=clock.currentMinutes))) return null;
    if(training && acceptedSocialWalks().some(p=>p.kind==="park_training"&&!p.completed&&p.timeState!=="elapsed"))return null;
    const recovered = kind==="recovery_break" && history.some(r=>r.dayIndex===clock.dayIndex && r.kind==="recovery_break");
    const completed = recovered || clock.dailyFlags?.[key]?.day === clock.dayIndex || history.some(r=>r.id===clock.dayIndex+":"+key)
      || (training && (clock.dailyFlags?.[trainingKey]?.day === clock.dayIndex
        || history.some(r=>r.dayIndex===clock.dayIndex && (r.kind.startsWith("training_")||r.kind==="shared_training"))));
    const quote = { placeId: place.id, name: place.name, day: clock.dayIndex,
      start: clock.currentMinutes, end: clock.currentMinutes + duration,
      phase: clock.phase, kind, duration, costNok: 0,
      key, completed, ...(training ? { trainingKey } : {}) };
    return { conflict: null, quote };
  }

  function outdoorActivityQuote(placeId, kind = "outdoor") {
    return outdoorActivityAvailability(placeId, kind)?.quote ?? null;
  }

  // A receipt is part of the same calendar write as elapsed time.
  // It survives resetForNewDay(), which clears only the daily flags.
  function getLeisureHistory() {
    const raw = W.CivicationCalendar?.getClock?.()?.leisureHistory;
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    return raw.filter(r => {
      if (!r || !norm(r.id) || seen.has(r.id) || !Number.isSafeInteger(r.dayIndex)
        || r.dayIndex < 1 || !norm(r.placeId) || !Number.isInteger(r.startMinute)
        || !Number.isInteger(r.endMinute) || r.startMinute < 0 || r.endMinute >= 1440
        || r.endMinute <= r.startMinute || !(isSharedReceipt(r)
          || r.kind==="culture_event" || Object.prototype.hasOwnProperty.call(LEISURE_ACTIVITIES,r.kind))) return false;
      seen.add(r.id); return true;
    });
  }
  function leisureSummary(dayIndex = W.CivicationCalendar?.getClock?.()?.dayIndex) {
    const entries = getLeisureHistory().filter(r=>r.dayIndex<=dayIndex && r.dayIndex>=dayIndex-6);
    const movement = new Set(["park_walk","shared_walk","shared_training","training_light","training_endurance"]);
    const training = entries.filter(r=>r.kind.startsWith("training_")||r.kind==="shared_training");
    const days = new Set(entries.filter(r=>movement.has(r.kind)).map(r=>r.dayIndex));
    return {dayIndex,activityCount:entries.length,
      activityMinutes:entries.reduce((n,r)=>n+r.endMinute-r.startMinute,0),
      movementMinutes:entries.filter(r=>movement.has(r.kind)).reduce((n,r)=>n+r.endMinute-r.startMinute,0),
      trainingMinutes:training.reduce((n,r)=>n+r.endMinute-r.startMinute,0),
      movementDays:days.size,trainingDays:new Set(training.map(r=>r.dayIndex)).size,
      sharedWalks:entries.filter(r=>r.kind==="shared_walk").length,
      recoveryMinutes:entries.filter(r=>r.kind==="recovery_break").reduce((n,r)=>n+r.endMinute-r.startMinute,0),
      recoveryDays:new Set(entries.filter(r=>r.kind==="recovery_break").map(r=>r.dayIndex)).size};
  }

  // Calendar-month projection of completed receipts. No payment, date or
  // history is written. Do not use the independent Life Story day counter.
  function leisureMonthSummary(monthId, dayIndex = W.CivicationCalendar?.getClock?.()?.dayIndex) {
    const calendar = W.CivicationCalendar;
    const validDate = value => {
      if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(value + "T00:00:00.000Z");
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
    };
    if (typeof monthId !== "string" || !/^\d{4}-\d{2}$/.test(monthId)
        || !validDate(monthId + "-01") || !Number.isSafeInteger(dayIndex)
        || dayIndex < 1 || typeof calendar?.getGameDate !== "function") return null;
    const currentDate = calendar.getGameDate(dayIndex);
    if (!validDate(currentDate) || monthId > currentDate.slice(0,7)) return null;
    const entries = [];
    for (const receipt of getLeisureHistory()) {
      if (receipt.dayIndex > dayIndex) continue;
      const date = calendar.getGameDate(receipt.dayIndex);
      if (!validDate(date) || date > currentDate) return null;
      if (date.slice(0,7) === monthId) entries.push(receipt);
    }
    return {
      monthId, activityCount: entries.length,
      activeDays: new Set(entries.map(r => r.dayIndex)).size,
      activityMinutes: entries.reduce((n,r) => n + r.endMinute - r.startMinute, 0),
      sharedActivities: entries.filter(isSharedReceipt).length,
      cultureActivities: entries.filter(r => r.kind === "culture_event"
        || r.kind === "shared_culture" || r.kind === "shared_cinema").length
    };
  }

  function renderMonthLeisureRecap() {
    const calendar = W.CivicationCalendar;
    const dayIndex = calendar?.getClock?.()?.dayIndex;
    const date = calendar?.getGameDate?.(dayIndex);
    if (typeof date !== "string") return "";
    const current = leisureMonthSummary(date.slice(0,7), dayIndex);
    if (!current) return "";
    const row = (label, summary) => '<p><strong>' + escapeHtml(label + " (" + summary.monthId + ")")
      + '</strong> · ' + summary.activityCount + ' aktiviteter · ' + summary.activityMinutes
      + ' min · ' + summary.activeDays + ' aktive dager · ' + summary.sharedActivities
      + ' fellesaktiviteter · ' + summary.cultureActivities + ' kulturaktiviteter</p>';
    const previous = new Date(current.monthId + "-01T00:00:00.000Z");
    previous.setUTCMonth(previous.getUTCMonth()-1);
    const prior = leisureMonthSummary(previous.toISOString().slice(0,7), dayIndex);
    return '<section data-civi-month-leisure-recap aria-label="Fritid per spillmåned"><h5>Månedshistorikk – fritid</h5>'
      + row("Denne spillmåneden",current)
      + (prior && prior.activityCount ? row("Forrige spillmåned",prior) : "")
      + '<small>Kun registrerte, gjennomførte fritidsaktiviteter. Betalinger føres i økonomien.</small></section>';
  }

  function reconcileLeisureRelationships() {
    const reconcile = W.CivicationFriendMessages?.reconcileSharedWalkRelationship;
    if (typeof reconcile!=="function") return [];
    return getLeisureHistory().filter(isSharedReceipt).map(r=>reconcile(r.id));
  }

  function completeOutdoorActivity(quoted) {
    if (!quoted?.placeId) return { ok: false, reason: "unavailable" };
    const current = outdoorActivityQuote(quoted.placeId, quoted.kind || "outdoor");
    if (!current || current.completed || !["day", "start", "end", "phase"]
        .every(key => current[key] === quoted[key])) return { ok: false, reason: "stale" };
    const calendar = W.CivicationCalendar;
    const before = calendar.getClock();
    // Single canonical calendar write: time, daily flag and permanent receipt.
    const id = current.day+":"+current.key;
    const history = getLeisureHistory();
    if (history.some(r=>r.id===id)) return {ok:false,reason:"already_completed"};
    const receipt = {id,dayIndex:current.day,kind:current.kind,placeId:current.placeId,
      placeName:current.name,phase:current.phase,startMinute:current.start,endMinute:current.end,costNok:0};
    try {
      calendar.setClock({
        currentMinutes: current.end,
        lastAdvancedAt: Date.now(),
        leisureHistory: [...history,receipt],
        dailyFlags: { ...(before.dailyFlags || {}), [current.key]: {
          day: current.day, startMinute: current.start, endMinute: current.end, kind: current.kind
        }, ...(current.trainingKey ? { [current.trainingKey]: {
          day: current.day, kind: current.kind, duration: current.duration, placeId: current.placeId
        } } : {}) }
      });
    } catch { return { ok: false, reason: "storage" }; }
    const saved = calendar.getClock();
    if (saved.dayIndex !== current.day || saved.currentMinutes !== current.end
        || !saved.dailyFlags?.[current.key] || !saved.leisureHistory?.some(r=>r.id===id)) return { ok: false, reason: "storage" };
    try { W.dispatchEvent(new Event("updateProfile")); } catch {}
    scheduleRender();
    return { ok: true, activity: current };
  }

  function outdoorActivityHtml(place, kind = "outdoor", quote = outdoorActivityQuote(place.id, kind)) {
    if (!quote) return "";
    const { title, label, duration } = LEISURE_ACTIVITIES[kind];
    if (quote.completed) return '<small>' + (kind.startsWith("training_") ? "Dagens treningsøkt er registrert." : title + " gjennomført i dag.") + '</small>';
    return '<button type="button" class="civi-spatial-map-btn" data-civi-outdoor-place="'
      + escapeHtml(quote.placeId) + '" data-civi-outdoor-day="' + quote.day
      + '" data-civi-outdoor-start="' + quote.start + '" data-civi-outdoor-end="' + quote.end
      + '" data-civi-outdoor-phase="' + escapeHtml(quote.phase)
      + '" data-civi-outdoor-kind="' + escapeHtml(quote.kind)
      + '">' + escapeHtml(label + " · " + duration + " min")
      + ' · 0 kr i spillet</button>'
      + (kind==="recovery_break" ? '<small>Frivillig avbrekk etter en registrert treningsøkt. Ingen garantert økning i energi.</small>' : "")
      + (kind.startsWith("training_") ? '<small>Simulert utendørsøkt. Ingen bane, utstyr eller adgang reserveres. Velg én av dagens to treningsøkter.</small>' : "")
      + (kind.startsWith("library_") ? '<small>Eget materiale. Tilgang til bibliotekets lokaler er ikke bekreftet.</small>' : "")
      + (kind === "museum_munch_free" ? '<small>Simulert besøk etter gratiskveldsregelen kontrollert 04.12.2026. Ikke en ekte billett. <a href="https://www.munch.no/besok-oss/" target="_blank" rel="noopener noreferrer">Se museets besøksvilkår</a>.</small>' : "");
  }

  function afterShiftActivityHtml(placeId) {
    const kind = W.CivicationDayFlow?.afterShiftActivity?.(placeId);
    if (!kind) return "";
    const day = W.CivicationCalendar?.getClock?.()?.dayIndex;
    const receipt = getLeisureHistory().find(r => r.dayIndex === day && r.placeId === placeId && r.kind === kind);
    if (receipt) return "<small>" + escapeHtml(LEISURE_ACTIVITIES[kind].title + " gjennomført i dag.") + "</small>";
    const available = outdoorActivityAvailability(placeId, kind);
    const conflict = available?.conflict;
    if (conflict) {
      const now = W.CivicationCalendar.getClock().currentMinutes;
      const departure = conflict.latestDeparture;
      const time = departure !== null
        ? String(Math.floor(Math.max(0, departure) / 60)).padStart(2, "0") + "." + String(Math.max(0, departure) % 60).padStart(2, "0")
        : "";
      const guidance = departure === null ? "Se gangtid i Min dag."
        : departure < now ? "Ganganslaget sier at du allerede er sent ute. Se Min dag."
        : departure === now ? "Dra nå ifølge ganganslaget. Se Min dag."
        : "Dra senest kl. " + time + " til fots (anslag).";
      return "<small>" + escapeHtml("Ikke tid til " + LEISURE_ACTIVITIES[kind].duration
        + " min før " + conflict.title + ". " + guidance) + "</small>";
    }
    const quote=available?.quote;
    const activity=outdoorActivityHtml({ id: placeId }, kind, quote ?? null);
    const warning=quote && !quote.completed && W.CivicationPlayerMeetForecast?.leisureArrivalWarning?.(quote.end);
    const hhmm=n=>String(Math.floor(n/60)).padStart(2,"0")+"."+String(n%60).padStart(2,"0");
    return activity + (warning
      ? '<small data-civi-player-meet-leisure-warning>' + escapeHtml(
        (kind==="library_read"?"Med leseøkten":"Med denne pausen")
        + " gir ganganslaget ankomst ca. kl. " + hhmm(warning.arrivalMinute)
        + ", etter spillavtalen kl. " + hhmm(warning.startMinute) + ".") + '</small>'
      : "");
  }

  let leisureDiscoveryRequested = false;
  function showLeisureDiscovery() {
    leisureDiscoveryRequested = true;
    decorateLeisure();
    const section = document.getElementById(LEISURE_ID);
    if (!section) return false;
    const layer = W.CivicationHistoryGoPlaceLayer;
    if (layer?.getPlaces?.() === null) layer.ensureLoaded?.();
    section.focus({ preventScroll: true });
    section.scrollIntoView?.({ block: "start" });
    return true;
  }

  function decorateLeisure() {
    const panel = document.getElementById("civiDayPlaces") || document.getElementById("civiLifestoryPanel");
    if (!panel) return false;
    const old = panel.querySelector("#" + LEISURE_ID);
    const suggestions = nearbyLeisurePlaces();
    const morning = morningWalkSuggestions();
    const programmeHtml=cultureEventsHtml(old?.querySelector("[data-civi-upcoming-programme]")?.open===true);
    const clock = W.CivicationCalendar?.getClock?.();
    const culture = programmeHtml || (leisureDiscoveryRequested ? '<h4>Arrangementer</h4><p class="muted">'
      + (validCultureDate(W.CivicationCalendar?.getGameDate?.(clock?.dayIndex))
        ? "Ingen registrerte arrangementer de neste 14 spilldagene."
        : "Spilldatoen er ikke tilgjengelig ennå.") + '</p>' : "");
    const mapLink = leisureDiscoveryRequested && !suggestions.length && !morning.length
      ? '<button type="button" class="civi-spatial-map-btn" data-civi-leisure-explore>Utforsk kartet</button>' : "";
    if (!suggestions.length && !morning.length && !culture) { old?.remove(); return false; }
    const morningHtml = morning.length
      ? '<h4>En liten tur før lunsj?</h4><ul>'
        + morning.map(p => '<li><span class="civi-spatial-copy"><strong>' + escapeHtml(p.name)
          + '</strong><small>Ca. ' + p.travelMinutes + ' min gange</small></span>'
          + '<button type="button" class="civi-spatial-map-btn" data-civi-morning-place="' + escapeHtml(p.id)
          + '" aria-label="Se ' + escapeHtml(p.name) + ' på kartet">Se på kartet</button></li>').join("")
        + '</ul>' : "";
    const html =morningHtml+culture+(suggestions.length? '<h4>Steder å utforske</h4><p class="muted">Ut fra registrert spillposisjon og tid igjen i fasen. Luftlinje, ikke rute. Åpning og pris er ikke kontrollert.</p><ul>'
      + suggestions.map(p => '<li><span class="civi-spatial-copy"><strong>' + escapeHtml(p.name)
        + '</strong><small>' + escapeHtml(p.type + " · " + p.distanceMeters + " m i luftlinje")
        + '</small><small>' + escapeHtml((p.travelMinutes === 0 ? "Registrert framme" : p.travelMinutes + " min gange (anslag)")
          + " · " + p.phaseMinutesAfterTravel + " min igjen i fasen etter reise")
        + '</small></span><button type="button" class="civi-spatial-map-btn" data-civi-leisure-place="'
        + escapeHtml(p.id) + '">Se sted</button>' + Object.keys(LEISURE_ACTIVITIES).map(kind => outdoorActivityHtml(p, kind)).join("") + '</li>').join("") + '</ul>':"") + mapLink;
    if (old && old.innerHTML === html) return true;
    const section = old || document.createElement("section");
    section.id = LEISURE_ID;
    section.setAttribute("aria-label", "Arrangementer og steder å utforske");
    section.setAttribute("tabindex", "-1");
    section.innerHTML = html;
    if (!old) panel.appendChild(section);
    return true;
  }

  // Accepted social invitations are read from the canonical mail record.
  // They are not new daily-runtime events or a second appointment store.
  // Shared activities deliberately share one 30-minute, zero-cost
  // appointment contract. The place and character gates differ by kind.
  const SOCIAL_ACTIVITY_KINDS = Object.freeze({
    home_visit:{label:"Kveldsbesøk",receiptKind:"shared_home_visit",completionLabel:"Drikk te hos Sara",duration:30},
    park_walk:{label:"Gåtur",receiptKind:"shared_walk",completionLabel:"Gå tur sammen",duration:30,socialPlaceType:"park_public_space"},
    park_training:{label:"Trening",receiptKind:"shared_training",completionLabel:"Tren sammen utendørs",duration:30,socialPlaceType:"park_public_space"},
    park_art:{label:"Kunstsamtale",receiptKind:"shared_art",completionLabel:"Se på skulpturer og snakk sammen",duration:30,socialPlaceType:"park_public_space"},
    restaurant_visit:{label:"Serveringsbesøk",receiptKind:"shared_dining",completionLabel:"Gjennomfør serveringsbesøk",duration:30,socialPlaceType:"hospitality_food"},
    library_shared_read:{label:"Felles lesing",receiptKind:"shared_reading",completionLabel:"Les sammen",duration:45,socialPlaceType:"book_library"},
    library_shared_study:{label:"Faglig fordypning",receiptKind:"shared_study",completionLabel:"Arbeid med et faglig tema sammen",duration:60,socialPlaceType:"book_library"},
    ...Object.fromEntries([
      ["cinema_mongoland","cinemateket_mongoland_20261210","shared_cinema","evening"],
      ["culture_snofall","oslonye_snofall_20261209","shared_culture","dinner"],
      ["culture_arja","opera_arya_20261219","shared_culture","evening"],
      ["museum_munch","munch_museumsmandag_20261214","shared_culture","lunch"],
      ["sport_jordal","jordal_vif_lillehammer_20261217","shared_culture","dinner"]
    ].map(([kind,eventId,receiptKind,phase])=>{
      const event=CULTURE_PROGRAM.find(e=>e.id===eventId);
      return [kind,Object.freeze({label:event.title,receiptKind,completionLabel:"Opplev "+event.title+" sammen",
        duration:event.duration,socialPlaceType:event.category==="ice_hockey"?"sport_spectator":"culture",eventId,phase})];
    }))
  });
  // An ordinary park walk, authored by game day, never a dated public
  // programme entry. Reuse the regular invitation, travel and walk receipt.
  const STARTER_WALK = Object.freeze({
    kind:"park_walk", starterWalk:true, friendId:"friend_demo_02",
    initiatedAtDayIndex:1, dayIndex:3, phase:"afternoon",
    placeId:"st_hanshaugen_park", placeName:"St. Hanshaugen park",
    startMinute:960, endMinute:990, durationMinutes:30, costNok:0
  });
  function starterWalkOffer(){
    const date=W.CivicationCalendar?.getGameDate?.(STARTER_WALK.dayIndex);
    return validCultureDate(date)?{...STARTER_WALK,gameDate:date}:null;
  }
  function isStarterWalk(p){
    const offer=starterWalkOffer();
    return !!offer&&p?.starterWalk===true&&p.direction==="incoming"
      && Object.keys(offer).every(k=>p[k]===offer[k]);
  }
  // The stored plan snapshots the routine time. Reloading or editing the
  // routine later must not cancel or silently retime an accepted appointment.
  function isHistoryRoutineWalk(p){
    const binding=W.CivicationFriendsEngine?.historyWalkBinding;
    return !!binding && p?.historyRoutineId===binding.routineId && p.direction==="incoming"
      && p.kind==="park_walk" && p.friendId==="hg-sim:"+binding.personId
      && p.phase==="afternoon" && p.placeId===binding.placeId && p.placeName===binding.placeName
      && Number.isSafeInteger(p.initiatedAtDayIndex) && p.initiatedAtDayIndex>=3
      && Number.isSafeInteger(p.dayIndex) && p.dayIndex===p.initiatedAtDayIndex+1
      && validCultureDate(p.gameDate) && W.CivicationCalendar?.getGameDate?.(p.dayIndex)===p.gameDate
      && Number.isInteger(p.startMinute) && p.startMinute>=0 && p.endMinute===p.startMinute+30
      && p.endMinute<1440 && p.durationMinutes===30 && p.costNok===0;
  }
  function isPlannedParkWalk(p){ return isStarterWalk(p)||isHistoryRoutineWalk(p); }
  function canAcceptStarterWalk(p,clock=W.CivicationCalendar?.getClock?.()){
    if(!isPlannedParkWalk(p)||!Number.isSafeInteger(clock?.dayIndex)||!Number.isInteger(clock.currentMinutes)
      ||clock.dayIndex<1||clock.dayIndex>p.dayIndex
      ||(clock.dayIndex===p.dayIndex&&(clock.currentMinutes>=p.startMinute||phaseRank(clock.phase)>phaseRank(p.phase)))
      ||!socialActivityPlaceAllowed(p.kind,p.placeId))return false;
    const start=W.CivicationCalendar?.getPhaseEndMinute?.("lunch"),end=W.CivicationCalendar?.getPhaseEndMinute?.(p.phase);
    if(!Number.isInteger(start)||!Number.isInteger(end)||p.startMinute<start||p.endMinute>=end)return false;
    if(clock.dayIndex===p.dayIndex){
      const walking=W.CivicationTravelState?.estimateMapTravelMinutes?.(p.placeId);
      if(Number.isInteger(walking)&&clock.currentMinutes+walking>p.startMinute)return false;
    }
    return true;
  }

  const SARA_HOME_VISIT = Object.freeze({kind:"home_visit", friendId:"friend_demo_03",
    placeId:"friend_home_demo_03",placeName:"Saras hjem",phase:"evening",
    direction:"incoming",startMinute:1200,endMinute:1230,durationMinutes:30,costNok:0});
  function saraHomeVisitOffer(clock=W.CivicationCalendar?.getClock?.()){
    if (!Number.isSafeInteger(clock?.dayIndex) || clock.currentMinutes>=SARA_HOME_VISIT.startMinute) return null;
    if (!clock.leisureHistory?.some(r=>r.kind==="shared_reading"&&r.friendId===SARA_HOME_VISIT.friendId
      &&r.dayIndex===clock.dayIndex-1)) return null;
    const gameDate=W.CivicationCalendar?.getGameDate?.(clock.dayIndex);
    return validCultureDate(gameDate) ? {...SARA_HOME_VISIT,dayIndex:clock.dayIndex,
      initiatedAtDayIndex:clock.dayIndex,gameDate} : null;
  }
  function isSaraHomeVisit(p){
    return !!p && Object.keys(SARA_HOME_VISIT).every(key=>p[key]===SARA_HOME_VISIT[key])
      && Number.isSafeInteger(p.dayIndex) && p.dayIndex>1 && p.initiatedAtDayIndex===p.dayIndex
      && validCultureDate(p.gameDate) && p.gameDate===W.CivicationCalendar?.getGameDate?.(p.dayIndex)
      && W.CivicationCalendar?.getClock?.()?.leisureHistory?.some(r=>r.kind==="shared_reading"
        &&r.friendId===p.friendId&&r.dayIndex===p.dayIndex-1)===true;
  }
  function saraVisitTarget(){
    const target=W.CivicationFriendsEngine?.getFriendHomeTravelTarget?.(SARA_HOME_VISIT.friendId);
    return target?.id===SARA_HOME_VISIT.placeId?target:null;
  }
  function acceptedHomeVisitTarget(placeId){
    if(placeId!==SARA_HOME_VISIT.placeId)return null;
    const day=W.CivicationCalendar?.getClock?.()?.dayIndex;
    if(!Number.isInteger(day))return null;
    const visits=W.CivicationMailEngine?.getAcceptedWalkAppointments?.(day);
    return visits?.some(isSaraHomeVisit)?saraVisitTarget():null;
  }
  function socialActivityDefinition(kind) {
    return Object.prototype.hasOwnProperty.call(SOCIAL_ACTIVITY_KINDS,kind)?SOCIAL_ACTIVITY_KINDS[kind]:null;
  }
  function fixedCultureEvent(kind){
    const id=socialActivityDefinition(kind)?.eventId;
    return id?CULTURE_PROGRAM.find(e=>e.id===id)||null:null;
  }
  function futureCultureTarget(kind,dayIndex,clock=W.CivicationCalendar?.getClock?.()){
    const e=fixedCultureEvent(kind),def=socialActivityDefinition(kind);
    if(!e||!Number.isSafeInteger(clock?.dayIndex)||!Number.isSafeInteger(dayIndex)
      ||dayIndex<=clock.dayIndex||dayIndex>clock.dayIndex+14
      ||W.CivicationCalendar?.getGameDate?.(dayIndex)!==e.date)return null;
    return {dayIndex,phase:def.phase,event:e};
  }
  function canPlanFutureCulture(p,clock=W.CivicationCalendar?.getClock?.()){
    const target=futureCultureTarget(p?.kind,p?.dayIndex,clock);
    if(!target||!cultureProposalMatches(p,target)||!socialActivityPlaceAllowed(p.kind,p.placeId))return false;
    const appointments=W.CivicationMailEngine?.getAcceptedWalkAppointments?.(p.dayIndex);
    if(!Array.isArray(appointments))return false;
    return !appointments.some(a=>a.startMinute<p.endMinute&&p.startMinute<a.endMinute);
  }
  function canCancelCultureInvitation(p){
    const clock=W.CivicationCalendar?.getClock?.(),e=fixedCultureEvent(p?.kind);
    if(!e||!["proposed","accepted"].includes(p.status)||!cultureProposalMatches(p,{dayIndex:p.dayIndex},true)
      ||!Number.isSafeInteger(clock?.dayIndex)||!Number.isInteger(clock.currentMinutes)
      ||clock.dayIndex>p.dayIndex||(clock.dayIndex===p.dayIndex&&clock.currentMinutes>=p.startMinute))return false;
    const wallet=W.CivicationState?.getWallet?.(),tickets=cultureTicketRows(wallet);
    return !!wallet&&!!tickets&&!tickets.some(t=>t.eventId===e.id&&t.eventDateISO===e.date)
      &&!clock.leisureHistory?.some(r=>r.mailId===p.id)
      &&clock.cultureEventProgress?.socialMailId!==p.id;
  }
  function cultureProposalMatches(p,clock,requireDate=false){
    const e=fixedCultureEvent(p?.kind),def=socialActivityDefinition(p?.kind);
    return !!e&&p.eventId===e.id&&p.placeId===e.placeId&&p.phase===def.phase
      &&p.dayIndex===clock?.dayIndex&&W.CivicationCalendar?.getGameDate?.(p.dayIndex)===e.date
      &&(!requireDate||p.gameDate===e.date)&&p.startMinute===e.startMinute&&p.endMinute===e.startMinute+e.duration
      &&p.amountMinor===e.priceMinor;
  }
  function validateSharedCultureReceipt(r){
    const def=Object.values(SOCIAL_ACTIVITY_KINDS).find(d=>"eventId" in d && d.eventId===r?.eventId);
    const e=CULTURE_PROGRAM.find(x=>x.id===r?.eventId);
    if(!def||!("phase" in def)||!e||r.kind!==def.receiptKind||r.placeId!==e.placeId||r.startMinute!==e.startMinute
      ||r.endMinute!==e.startMinute+e.duration||r.costNok!==e.priceMinor/100||r.phase!==def.phase)return false;
    if(e.priceMinor===0)return true;
    const ticketId=r.dayIndex+":culture-ticket:"+e.id;
    return r.ticketId===ticketId&&cultureTicketRows(W.CivicationState?.getWallet?.())?.some(t=>t.id===ticketId
      &&t.eventId===e.id&&t.eventDateISO===e.date&&t.amountMinor===e.priceMinor)===true;
  }
  function socialActivityPlaceAllowed(kind,placeId) {
    const event=fixedCultureEvent(kind);
    if(event)return placeId===event.placeId&&W.CivicationHistoryGoPlaceLayer?.getPlaces?.()?.some(p=>p.id===placeId)===true;
    if(kind==="restaurant_visit")return W.CivicationMealPlan?.hasCuratedDiningPlace?.(placeId)===true
      && W.CivicationHistoryGoPlaceLayer?.getPlaces?.()?.some(p=>p.id===placeId)===true;
    if(kind==="home_visit")return placeId===SARA_HOME_VISIT.placeId&&!!saraVisitTarget();
    if(["library_shared_read","library_shared_study"].includes(kind))return isMappedLibrary(placeId);
    if(!isMappedPark(placeId))return false;
    if(kind==="park_walk")return true;
    if(kind==="park_training")return isMappedTrainingArea(placeId);
    if(kind==="park_art")return W.CivicationCityMap?.get?.(placeId)?.buildingTypeId==="building_axial_sculpture_park";
    return false;
  }
  function isSharedReceipt(r) {
    return ["shared_walk","shared_training","shared_art","shared_dining","shared_home_visit","shared_reading","shared_study","shared_cinema","shared_culture"].includes(r?.kind);
  }
  // Only restaurant reservations support planning into a later phase today.
  // Execution still requires the actual phase, venue and time.
  function socialAppointmentPhaseAllowed(kind, phase, clock) {
    if (!clock?.phase || !phase || phaseRank(phase) >= PHASES.length) return false;
    const def=socialActivityDefinition(kind);
    if(kind==="home_visit")return phase==="evening"&&phaseRank(clock.phase)<=phaseRank(phase);
    if(def?.eventId)return phase===def.phase&&phaseRank(clock.phase)<=phaseRank(phase);
    return phase === clock.phase || (kind === "restaurant_visit" &&
      ["lunch", "afternoon", "evening"].includes(phase) &&
      phaseRank(clock.phase) < phaseRank(phase));
  }

  function socialAppointmentWindow(kind, phase, clock = W.CivicationCalendar?.getClock?.()) {
    if (!socialAppointmentPhaseAllowed(kind, phase, clock)) return null;
    const calendar = W.CivicationCalendar;
    const future = phase !== clock.phase;
    const start = future ? calendar?.getPhaseEndMinute?.(PHASES[phaseRank(phase) - 1]) : 0;
    let end = future ? calendar?.getPhaseEndMinute?.(phase) : calendar?.getCurrentPhaseEndMinute?.();
    const event=fixedCultureEvent(kind),next=nextCulturePhase(phase);
    if(event&&event.startMinute+event.duration>end&&next)end=calendar?.getPhaseEndMinute?.(next);
    return Number.isInteger(start) && Number.isInteger(end) && start < end
      ? { start, end: Math.min(end, 1440), future } : null;
  }

  function canScheduleSocialWalk(proposal) {
    const clock = W.CivicationCalendar?.getClock?.();
    if(fixedCultureEvent(proposal?.kind)){
      if(proposal.dayIndex>clock?.dayIndex)return canPlanFutureCulture(proposal,clock);
      if(!cultureProposalMatches(proposal,clock)||!socialAppointmentWindow(proposal.kind,proposal.phase,clock)
        ||clock.currentMinutes>=proposal.startMinute||clock.cultureEventProgress?.dayIndex===clock.dayIndex
        ||W.CivicationTravelState?.getActiveMapTrip?.()
        ||!socialActivityPlaceAllowed(proposal.kind,proposal.placeId)
        ||!Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items))return false;
      const q=cultureEventQuote(proposal.eventId);
      if(!q||!["travel","wait","phase_boundary"].includes(q.state)||!["available","paid","free"].includes(q.ticketStatus)
        ||!Number.isInteger(q.travelMinutes)||clock.currentMinutes+q.travelMinutes>q.startMinute)return false;
      // Existing cinema invitation remains on-site; stage pilots also allow planning before departure.
      if(proposal.kind==="cinema_mongoland"&&(q.state!=="wait"||q.travelMinutes!==0))return false;
      return !acceptedSocialWalks().some(p=>!p.completed&&p.timeState!=="elapsed"&&p.startMinute<proposal.endMinute&&proposal.startMinute<p.endMinute);
    }
    if(proposal?.kind==="home_visit"){
      const meeting=socialAppointmentWindow(proposal.kind,proposal.phase,clock), target=saraVisitTarget();
      if(!meeting||!target||!isSaraHomeVisit(proposal)||proposal.dayIndex!==clock.dayIndex
        ||proposal.startMinute<=clock.currentMinutes||proposal.startMinute<meeting.start||proposal.endMinute>=meeting.end
        ||W.CivicationTravelState?.getActiveMapTrip?.())return false;
      const quote=W.CivicationTravelState?.previewMapTravel?.(target);
      const walking=quote?.reason==="already_here"?0:quote?.durationMinutes;
      return Number.isInteger(walking)&&clock.currentMinutes+walking<=proposal.startMinute;
    }
    const meeting = socialAppointmentWindow(proposal?.kind, proposal?.phase, clock);
    if (!proposal || !meeting || proposal.dayIndex !== clock?.dayIndex
      || !Number.isInteger(clock.currentMinutes) || !Number.isInteger(proposal.startMinute)
      || proposal.startMinute <= clock.currentMinutes || !socialActivityDefinition(proposal.kind) || proposal.endMinute !== proposal.startMinute + socialActivityDefinition(proposal.kind).duration
      || proposal.startMinute < meeting.start || proposal.endMinute >= meeting.end
      || !socialActivityPlaceAllowed(proposal.kind,proposal.placeId)
      || !Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items)) return false;
    const candidate = proposal.kind==="restaurant_visit"
      ? (meeting.future || leisurePhaseAvailable() ? {travelMinutes:W.CivicationTravelState?.estimateMapTravelMinutes?.(proposal.placeId)}:null)
      : nearbyLeisurePlaces().find(p => p.id === proposal.placeId);
    if (!candidate || !Number.isInteger(candidate.travelMinutes) || candidate.travelMinutes<0
      || clock.currentMinutes + candidate.travelMinutes > proposal.startMinute) return false;
    if(proposal.kind==="restaurant_visit"){
      const q=W.CivicationMealPlan?.validateDiningSelection?.(proposal.diningRow,proposal.placeId);
      if(!q?.ok||!q.affordable||q.restaurantId!==proposal.restaurantId
        ||q.dishName!==proposal.dishName||q.amountMinor!==proposal.amountMinor)return false;
    }
    if(proposal.kind==="park_training" && (getLeisureHistory().some(r=>r.dayIndex===clock.dayIndex
      && (r.kind.startsWith("training_")||r.kind==="shared_training"))
      || acceptedSocialWalks().some(p=>p.kind==="park_training"&&!p.completed&&p.timeState!=="elapsed")))return false;
    return !acceptedSocialWalks().some(p => p.startMinute < proposal.endMinute && proposal.startMinute < p.endMinute);
  }

  function acceptedSocialWalks() {
    const clock = W.CivicationCalendar?.getClock?.();
    if (!Number.isSafeInteger(clock?.dayIndex) || !Number.isInteger(clock.currentMinutes)) return [];
    const appointments = W.CivicationMailEngine?.getAcceptedWalkAppointments?.(clock.dayIndex);
    if (!Array.isArray(appointments)) return [];
    return appointments.filter(p => p?.status === "accepted" && p.dayIndex === clock.dayIndex
      && socialActivityDefinition(p.kind) && Number.isInteger(p.startMinute) && p.endMinute === p.startMinute + socialActivityDefinition(p.kind).duration
      && (!(p.starterWalk||p.historyRoutineId)||isPlannedParkWalk(p))
      && (p.kind!=="home_visit"||isSaraHomeVisit(p))
      && (!fixedCultureEvent(p.kind)||cultureProposalMatches(p,clock,true))
      && p.startMinute >= 0 && p.endMinute < 1440 && norm(p.placeId) && norm(p.placeName))
      .sort((a,b) => a.startMinute - b.startMinute)
      .map(p => {
        const completed = clock.dailyFlags?.["civi_shared_walk:"+p.id]?.day === clock.dayIndex
          || getLeisureHistory().some(r=>isSharedReceipt(r) && r.mailId===p.id && r.dayIndex===clock.dayIndex);
        const inProgress=fixedCultureEvent(p.kind)&&clock.cultureEventProgress?.dayIndex===clock.dayIndex&&clock.cultureEventProgress?.socialMailId===p.id;
        return {...p,completed,timeState:completed?"completed":inProgress?"in_progress":phaseRank(clock.phase)>phaseRank(p.phase)?"elapsed":clock.currentMinutes < p.startMinute ? "upcoming"
          : clock.currentMinutes === p.startMinute ? "current" : "elapsed"};
      });
  }

  function canCompleteSocialDining(appt) {
    const cal=W.CivicationCalendar,clock=cal?.getClock?.(),end=cal?.getCurrentPhaseEndMinute?.();
    if(appt?.kind!=="restaurant_visit"||appt.status!=="accepted"||appt.dayIndex!==clock?.dayIndex
      ||appt.phase!==clock.phase||!Number.isInteger(appt.startMinute)||clock.currentMinutes!==appt.startMinute
      ||appt.endMinute!==appt.startMinute+30||!Number.isFinite(end)||appt.endMinute>=Math.min(end,1440)
      ||!socialActivityPlaceAllowed(appt.kind,appt.placeId)||!leisurePhaseAvailable()
      ||!Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items))return false;
    const pos=W.CivicationTravelState?.getCurrentLocation?.();
    if(pos?.status!=="arrived"||pos.dayIndex!==clock.dayIndex||pos.placeId!==appt.placeId
      ||!Number.isInteger(pos.calendarMinute)||pos.calendarMinute>clock.currentMinutes)return false;
    const accepted=W.CivicationMailEngine?.getAcceptedWalkAppointments?.(clock.dayIndex);
    if(!Array.isArray(accepted)||!accepted.some(p=>p.id===appt.id&&p.kind===appt.kind
      &&p.startMinute===appt.startMinute&&p.endMinute===appt.endMinute&&p.placeId===appt.placeId))return false;
    return !accepted.some(p=>p.id!==appt.id&&p.startMinute<appt.endMinute&&appt.startMinute<p.endMinute);
  }

  // Wallet receipt is authoritative after debit. Repair missing calendar
  // history without ever charging again or moving the clock backwards.
  function reconcileDiningPayments() {
    const paid=W.CivicationMealPlan?.getSettledDiningReceipts?.();
    if(!Array.isArray(paid))return {ok:false,reason:"payment_history_unavailable"};
    if(!paid.length)return {ok:true,applied:0};
    const cal=W.CivicationCalendar,clock=cal?.getClock?.();
    if(!Number.isSafeInteger(clock?.dayIndex)||!Number.isInteger(clock.currentMinutes))
      return {ok:false,reason:"clock_unavailable"};
    const history=getLeisureHistory(), ids=new Set(history.map(r=>r.id)), missing=[];
    let end=clock.currentMinutes;
    const flags={...(clock.dailyFlags||{})};
    for(const payment of paid){
      const a=payment.activity;
      if(!a||a.kind!=="shared_dining"||a.mailId!==payment.mailId||a.dayIndex!==payment.dayIndex
        ||a.id!==a.dayIndex+":civi_shared_walk:"+a.mailId||a.dayIndex>clock.dayIndex
        ||!Number.isInteger(a.startMinute)||a.startMinute<0||!Number.isInteger(a.endMinute)
        ||a.endMinute!==a.startMinute+30||a.endMinute>=1440
        ||W.CivicationMealPlan?.matchesDiningPlace?.(a.placeId,payment.restaurantSlug)!==true
        ||!norm(a.friendId)||!["lunch","afternoon","evening"].includes(a.phase)
        ||a.costNok!==payment.amountMinor/100)return {ok:false,reason:"invalid_receipt"};
      if(ids.has(a.id))continue;
      ids.add(a.id);missing.push(a);
      if(a.dayIndex===clock.dayIndex){
        // Later phase/day transitions are not replayed or reversed.
        if(a.phase===clock.phase)end=Math.max(end,a.endMinute);
        flags["civi_shared_walk:"+a.mailId]={day:a.dayIndex,kind:a.kind,placeId:a.placeId,
          friendName:a.friendName,startMinute:a.startMinute,endMinute:a.endMinute};
      }
    }
    if(!missing.length)return {ok:true,applied:0};
    try{cal.setClock({leisureHistory:[...history,...missing],dailyFlags:flags,currentMinutes:end});}
    catch{return {ok:false,reason:"calendar_recovery_pending"};}
    const saved=cal.getClock();
    if(saved.dayIndex!==clock.dayIndex||saved.currentMinutes!==end
      ||!missing.every(a=>saved.leisureHistory?.some(r=>r.id===a.id)))return {ok:false,reason:"calendar_recovery_pending"};
    for(const a of missing)W.CivicationFriendMessages?.reconcileSharedWalkRelationship?.(a.id);
    return {ok:true,applied:missing.length};
  }

  // Use the same gate for the controls and the commit. On a cold reload the
  // appointment and last arrival can be restored before the day's queue.
  function socialWalkReadiness(walk, clock = W.CivicationCalendar?.getClock?.()) {
    if (!walk || walk.completed || walk.phase !== clock?.phase) return "not_available";
    const planned = isPlannedParkWalk(walk);
    if (!Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items)
        || (planned && W.CivicationCityMap?.isLoaded?.() === false && plannedWalkMapStatus !== "failed")) return "loading";
    if (!leisurePhaseAvailable()) return "day_action";
    if (!socialActivityPlaceAllowed(walk.kind,walk.placeId)) return "not_available";
    const pos=W.CivicationTravelState?.getCurrentLocation?.();
    // A confirmed plan is not one of the optional, capped nearby suggestions.
    const here=walk.kind==="restaurant_visit" || walk.kind==="home_visit" || planned
      ? pos?.status==="arrived"&&pos.dayIndex===clock.dayIndex&&pos.placeId===walk.placeId
        &&(walk.kind!=="home_visit"||pos.origin==="simulated_friend_home")
        &&Number.isInteger(pos.calendarMinute)&&pos.calendarMinute<=clock.currentMinutes
      : nearbyLeisurePlaces().find(p=>p.id===walk.placeId && p.travelMinutes===0);
    const phaseEnd=W.CivicationCalendar?.getCurrentPhaseEndMinute?.();
    return here && Number.isFinite(phaseEnd) && walk.endMinute < phaseEnd ? "ready" : "not_available";
  }

  function socialWalkAction(mailId, action) {
    const walk = acceptedSocialWalks().find(p => p.id === mailId);
    const calendar = W.CivicationCalendar;
    const clock = calendar?.getClock?.();
    if (walk?.kind==="home_visit"&&action==="stay")return stayAtSara(walk,clock);
    if (walk?.kind==="home_visit"&&action==="finish_without_visit") {
      if (!canFinishEveningWithoutVisit(walk,clock)) return {ok:false,reason:"not_available"};
      return W.CivicationDayProgression.advancePhaseIfReady().then(r=>r?.advanced===true
        ? {ok:true,responseText:"Du avsluttet kvelden uten å besøke Sara."} : {ok:false,reason:"not_available"});
    }
    if (!walk || walk.completed || (walk.phase !== clock?.phase && action!=="visit_travel")) return {ok:false,reason:"not_available"};
    if(fixedCultureEvent(walk.kind)){
      if (!Array.isArray(W.CivicationDailyMailBuilder?.inspect?.()?.runtime?.items)
          || !socialActivityPlaceAllowed(walk.kind,walk.placeId)) return {ok:false,reason:"not_available"};
      const q=cultureEventQuote(walk.eventId);
      return q?.socialMailId===mailId?performCultureEvent(q,action):{ok:false,reason:"not_available"};
    }
    if(walk.kind==="home_visit"&&action==="visit_travel")return travelToSara(walk,clock);
    const readiness = socialWalkReadiness(walk,clock);
    if (readiness !== "ready") return {ok:false,reason:"not_available"};
    if(walk.kind==="park_training" && getLeisureHistory().some(r=>r.dayIndex===clock.dayIndex
      && (r.kind.startsWith("training_")||r.kind==="shared_training")))return {ok:false,reason:"training_already_completed"};
    const definition=socialActivityDefinition(walk.kind);
    const waiting = action === "wait" && clock.currentMinutes < walk.startMinute;
    const completing = action === "complete" && clock.currentMinutes === walk.startMinute;
    if (!waiting && !completing) return {ok:false,reason:"stale"};
    if(completing&&walk.kind==="restaurant_visit"){
      const payment=W.CivicationMealPlan?.settleSocialDining?.(mailId);
      if(!payment?.ok)return {ok:false,reason:payment?.reason||"payment_unavailable",responseText:"Ingen ny betaling. Menypris, saldo eller avtale må kontrolleres."};
      const recovery=reconcileDiningPayments();
      scheduleRender();
      return recovery.ok?{ok:true,completed:true,minutes:30,responseText:"Serveringsbesøket er gjennomført. "+(payment.receipt.amountMinor/100)+" kr er registrert i spillregnskapet."}
        :{ok:false,reason:"calendar_recovery_pending",responseText:"Spillbetalingen er registrert. Tidsføringen må gjenopprettes; ikke betal på nytt."};
    }
    const end = waiting ? walk.startMinute : walk.endMinute;
    const key = "civi_shared_walk:"+walk.id;
    const patch = {currentMinutes:end,lastAdvancedAt:Date.now()};
    const receiptId = clock.dayIndex+":"+key;
    if (completing) {
      const history = getLeisureHistory();
      if (history.some(r=>r.id===receiptId)) return {ok:false,reason:"already_completed"};
      patch.leisureHistory = [...history,{id:receiptId,dayIndex:clock.dayIndex,kind:definition.receiptKind,
        mailId:walk.id,friendId:walk.friendId,friendName:walk.friendName,relationshipSeed:walk.relationshipSeed,
        placeId:walk.placeId,placeName:walk.placeName,phase:walk.phase,
        startMinute:walk.startMinute,endMinute:walk.endMinute,costNok:0}];
      patch.dailyFlags = {...(clock.dailyFlags||{}),
        [key]:{day:clock.dayIndex,kind:definition.receiptKind,placeId:walk.placeId,friendName:walk.friendName,
          startMinute:walk.startMinute,endMinute:walk.endMinute}};
    }
    try { calendar.setClock(patch); } catch { return {ok:false,reason:"storage"}; }
    const saved = calendar.getClock();
    if (saved.currentMinutes !== end || saved.dayIndex !== clock.dayIndex
      || (completing && (saved.dailyFlags?.[key]?.day !== clock.dayIndex
        || !saved.leisureHistory?.some(r=>r.id===receiptId)))) return {ok:false,reason:"storage"};
    if (completing) W.CivicationFriendMessages?.reconcileSharedWalkRelationship?.(receiptId);
    try { W.dispatchEvent(new Event("updateProfile")); } catch {}
    scheduleRender();
    return {ok:true,minutes:end-clock.currentMinutes,completed:completing};
  }

  // Do not let the inbox skip an achievable invitation, but offer a
  // deliberate exit instead of leaving Min dag with no usable next step.
  function canFinishEveningWithoutVisit(walk,clock) {
    const day=W.CivicationDayProgression;
    if (walk?.kind!=="home_visit" || walk.completed || clock?.phase!=="evening"
      || getCurrentAction() || !day?.advancePhaseIfReady || !day.inspect?.()?.canAdvance
      || day.isAdvanceInFlight?.() || W.CivicationTravelState?.getActiveMapTrip?.()
      || clock.cultureEventProgress?.dayIndex===clock.dayIndex
      || W.CivicationPlayerMeetForecast?.availableDeparture?.()) return false;
    if (acceptedSocialWalks().some(p=>p.id!==walk.id && !p.completed && p.timeState!=="elapsed")) return false;
    return !cultureDayAgenda().some(q=>["later","depart_soon","depart_now","arrived","travelling"].includes(q.agendaStatus));
  }

  function travelToSara(walk,clock){
    if (!["dinner","evening"].includes(clock.phase)) return {ok:false,reason:"not_available"};
    const travel=W.CivicationTravelState, target=acceptedHomeVisitTarget(walk.placeId);
    const quote=target&&travel?.previewMapTravel?.(target);
    if(!quote?.ok || quote.arrivalMinute>walk.startMinute || clock.currentMinutes>walk.startMinute
      || clock.cultureEventProgress?.dayIndex===clock.dayIndex)return {ok:false,reason:"not_available"};
    return travel.travelAcrossDayPhase(target,quote,walk.id).then(r=>r.ok
      ? {...r,responseText:"Du er framme hos Sara."}:r);
  }

  function validateSaraVisitReceipt(receipt){
    const appointment=W.CivicationMailEngine?.getAcceptedWalkAppointments?.(receipt?.dayIndex)
      ?.find(p=>p.id===receipt?.mailId);
    return isSaraHomeVisit(appointment) && receipt?.kind==="shared_home_visit"
      && receipt.friendId===appointment.friendId && receipt.placeId===appointment.placeId
      && receipt.startMinute===appointment.startMinute && receipt.endMinute===appointment.endMinute;
  }
  function saraStayContext(walk,clock){
    if(walk?.kind!=="home_visit")return null;
    const travel=W.CivicationTravelState, here=travel?.getCurrentLocation?.();
    const receipt=clock?.leisureHistory?.find(r=>r.kind==="shared_home_visit" && r.dayIndex===clock.dayIndex
      &&r.mailId===walk.id&&r.friendId===walk.friendId&&r.placeId===walk.placeId&&r.endMinute===walk.endMinute);
    return walk.completed && receipt && here?.status==="arrived" && here.origin==="simulated_friend_home" && here.placeId===walk.placeId
      && here.dayIndex===clock.dayIndex && !!here.arrivedAt && here.calendarMinute<=walk.startMinute
      && clock.currentMinutes>=walk.endMinute && ["evening","day_end"].includes(clock.phase)
      && !travel?.getActiveMapTrip?.() ? {receipt,here}:null;
  }
  function stayAtSara(walk,clock){
    const ctx=saraStayContext(walk,clock);
    if(!ctx||clock.friendOvernight?.dayIndex===clock.dayIndex)return {ok:false,reason:"not_available"};
    const stay={dayIndex:clock.dayIndex,placeId:walk.placeId,receiptId:ctx.receipt.id,
      friendId:walk.friendId,arrivedAt:ctx.here.arrivedAt};
    try{W.CivicationCalendar.setClock({friendOvernight:stay});}
    catch{return {ok:false,reason:"storage"};}
    if(W.CivicationCalendar.getClock().friendOvernight?.receiptId!==stay.receiptId)
      return {ok:false,reason:"storage"};
    return {ok:true,responseText:"Du blir over hos Sara. Neste morgen starter her hvis du blir værende."};
  }

  function socialDepartureQuote(appointment, clock = W.CivicationCalendar?.getClock?.()) {
    const travel = W.CivicationTravelState;
    if (!appointment || appointment.status !== "accepted" || appointment.completed
        || !["upcoming", "current"].includes(appointment.timeState)
        || appointment.dayIndex !== clock?.dayIndex || !Number.isInteger(clock?.currentMinutes)
        || !Number.isInteger(appointment.startMinute) || travel?.getActiveMapTrip?.()) return null;
    const walking = travel?.estimateMapTravelMinutes?.(appointment.placeId);
    if (!Number.isInteger(walking) || walking < 0) return null;
    return { walking, latestDeparture: appointment.startMinute - walking };
  }

  function nonCultureSocialDepartures(walks = acceptedSocialWalks()) {
    const clock = W.CivicationCalendar?.getClock?.();
    return walks.flatMap(p => {
      const quote = fixedCultureEvent(p.kind) ? null : socialDepartureQuote(p, clock);
      if (!quote) return [];
      const { walking, latestDeparture } = quote, slack = latestDeparture - clock.currentMinutes;
      const title = (p.kind === "park_walk" ? "gåturen" : "avtalen") + (p.friendName ? " med " + p.friendName : "");
      return [{ id: p.id, dayIndex: p.dayIndex, title, latestDeparture, currentMinute: clock.currentMinutes,
        agendaStatus: slack < 0 ? "late" : walking === 0 ? "arrived" : slack === 0 ? "depart_now" : slack <= 20 ? "depart_soon" : "later" }];
    });
  }

  function starterWalkDeparture() {
    const first = acceptedSocialWalks().find(a => isPlannedParkWalk(a) && !a.completed && a.timeState !== "elapsed");
    return first ? nonCultureSocialDepartures([first]) : [];
  }

  function friendInitiatives(){
    const clock=W.CivicationCalendar?.getClock?.(),mail=W.CivicationMailEngine;
    if(!Number.isSafeInteger(clock?.dayIndex)||!Number.isInteger(clock.currentMinutes))return [];
    const today=mail?.getWalkInvitations?.(clock.dayIndex)||[];
    const future=mail?.getFutureCultureInvitations?.()||[];
    const starter=(mail?.getStarterWalkInvitations?.()||[]).filter(p=>p.dayIndex>clock.dayIndex);
    return [...today,...future,...starter].filter(p=>p.direction==="incoming"&&p.status==="proposed"
      &&(isPlannedParkWalk(p)||isSaraHomeVisit(p)||(fixedCultureEvent(p.kind)&&cultureProposalMatches(p,{dayIndex:p.dayIndex},true))))
      .map(p=>({...p,expired:p.dayIndex===clock.dayIndex&&(clock.currentMinutes>=p.startMinute
        ||(!isPlannedParkWalk(p)&&!socialAppointmentPhaseAllowed(p.kind,p.phase,clock)))}))
      .sort((a,b)=>a.dayIndex-b.dayIndex||a.startMinute-b.startMinute||a.id.localeCompare(b.id));
  }
  function socialActorName(p){
    return isHistoryRoutineWalk(p)?p.friendName+" (simulert History Go-person)":p.friendName;
  }
  function friendInitiativesHtml(rows=friendInitiatives()){
    if(!rows.length)return "";
    const time=n=>String(Math.floor(n/60)).padStart(2,"0")+"."+String(n%60).padStart(2,"0");
    const button=(p,action,label)=>'<button type="button" class="civi-spatial-map-btn" data-civi-walk-id="'
      +escapeHtml(p.id)+'" data-civi-walk-action="'+action+'">'+label+'</button>';
    const wallet=W.CivicationState?.getWallet?.();
    const ticketNote=p=>{
      if(p.expired||isPlannedParkWalk(p)||!p.amountMinor)return "";
      const inactive=wallet?.nok_v1?.active!==true||wallet.nok_v1.version!==1;
      const blocker=inactive?cultureNokTicketBlocker():"";
      const billing=blocker?"Å takke ja reserverer ingen billett.":"Du kjøper billetten selv på arrangementsdagen.";
      const precondition=inactive?" "+cultureNokTicketText(blocker)
        : (cultureBalanceMinor(wallet)??Infinity)<p.amountMinor ? " Du har ikke nok spillpenger nå." : "";
      return '<small>'+escapeHtml(billing+precondition)+'</small>';
    };
    const inviteTitle=p=>isPlannedParkWalk(p)?"med på gåtur":isSaraHomeVisit(p)
      ?"hjem på te":"til "+fixedCultureEvent(p.kind).title;
    const isFreeVisit=p=>isPlannedParkWalk(p)||isSaraHomeVisit(p);
    return '<h4>Invitasjoner fra venner</h4><p class="muted">Forslag fra figurer i spillet. Ingen avtale før du takker ja.</p><ul>'
      +rows.map(p=>'<li><strong>'+escapeHtml(socialActorName(p)+" inviterer deg "+inviteTitle(p))+'</strong><small>'
        +escapeHtml((isFreeVisit(p)?"Spilldag "+p.dayIndex+" · kl. ":p.gameDate+" · ")+time(p.startMinute)+"–"+time(p.endMinute)+" · "+p.placeName)+'</small><small>'
        +escapeHtml(isFreeVisit(p)?"Gratis · ingen billett":p.amountMinor/100+" kr for egen spillbillett")+'</small>'+ticketNote(p)
        +(p.expired?'<small>Starttidspunktet er passert.</small>':button(p,"friend_accept","Takk ja")+button(p,"friend_decline","Takk nei"))+'</li>').join("")+'</ul>';
  }
  function decorateFriendInitiatives(){
    const panel=document.getElementById("civiDayPlaces")||document.getElementById("civiLifestoryPanel");
    if(!panel)return false;
    const old=panel.querySelector("#civiFriendInitiatives"),html=friendInitiativesHtml();
    if(!html){old?.remove();return false;}
    if(!old||old.innerHTML!==html){
      const section=old||document.createElement("section");
      section.id="civiFriendInitiatives";
      section.setAttribute("aria-label","Invitasjoner fra venner");
      section.innerHTML=html;
      if(!old)panel.appendChild(section);
    }
    return true;
  }
  // Generation is asynchronous and independent of the day's required tasks.
  // Retry when the catalogue is not loaded; persist deduplication in mail.
  let initiativeRefreshDay=null,initiativeRefreshPending=false;
  function refreshFriendInitiativesForDay(){
    const day=W.CivicationCalendar?.getClock?.()?.dayIndex;
    const fn=W.CivicationFriendMessages?.refreshFriendInitiatives;
    if(!Number.isSafeInteger(day)||initiativeRefreshDay===day||initiativeRefreshPending
      ||typeof fn!=="function"||!document.getElementById("civiDayPlaces")&&!document.getElementById("civiLifestoryPanel"))return;
    initiativeRefreshPending=true;
    const catalog=W.CivicationHistoryGoPlaceLayer;
    const catalogAtStart=catalog?.getPlaces?.();
    let needsCatalog=false;
    Promise.resolve(fn()).then(result=>{
      if(result?.ok&&W.CivicationCalendar?.getClock?.()?.dayIndex===day)initiativeRefreshDay=day;
      needsCatalog=result?.reason==="catalogue_not_ready";
      if(result?.created){try{W.showToast?.("Du har fått en invitasjon fra en venn.");}catch{}}
      if(result?.created)scheduleRender();
    }).catch(()=>{}).finally(()=>{
      initiativeRefreshPending=false;
      if(W.CivicationCalendar?.getClock?.()?.dayIndex!==day){scheduleRender();return;}
      // A friend's initiative can be the day's first use of the map catalog.
      // Start the shared load only when an eligible initiative needs it.
      const currentPlaces=catalog?.getPlaces?.();
      if(needsCatalog&&currentPlaces===null)catalog.ensureLoaded?.();
      else if(needsCatalog&&catalogAtStart===null&&currentPlaces?.length)scheduleRender();
    });
  }
  let plannedWalkMapStatus = "";
  function loadPlannedWalkMap() {
    const city = W.CivicationCityMap;
    if (!city?.load || city.isLoaded?.() !== false || plannedWalkMapStatus) return;
    plannedWalkMapStatus = "loading";
    Promise.resolve().then(() => city.load()).then(
      () => { plannedWalkMapStatus = "loaded"; },
      () => { plannedWalkMapStatus = "failed"; }
    ).finally(scheduleRender);
  }

  function decorateSocialWalks() {
    const panel = document.getElementById("civiDayPlaces") || document.getElementById("civiLifestoryPanel");
    if (!panel) return false;
    const old = panel.querySelector("#civiSpatialSocialWalks");
    const clock = W.CivicationCalendar?.getClock?.();
    const invites = (W.CivicationMailEngine?.getWalkInvitations?.(clock?.dayIndex) || []).filter(p=>p.direction!=="incoming"||p.status!=="proposed");
    const walks = acceptedSocialWalks();
    const later = (W.CivicationMailEngine?.getStarterWalkInvitations?.()||[])
      .filter(p=>p.status==="accepted"&&p.dayIndex>clock?.dayIndex);
    if (!invites.length && !walks.length && !later.length) { old?.remove(); return false; }
    const timeLabel = minute => String(Math.floor(minute / 60)).padStart(2, "0")
      + "." + String(minute % 60).padStart(2, "0");
    const button = (id,action,label,descriptionId="")=>'<button type="button" class="civi-spatial-map-btn" data-civi-walk-id="'
      + escapeHtml(id) + '" data-civi-walk-action="' + escapeHtml(action) + '"'
      + (descriptionId ? ' aria-describedby="' + escapeHtml(descriptionId) + '"' : '')
      + '>'+escapeHtml(label)+'</button>';
    const paid=W.CivicationMealPlan?.getSettledDiningReceipts?.();
    const cancelButton=p=>{
      const start=p.status==="counterproposed"?p.counterStartMinute:p.startMinute;
      if(fixedCultureEvent(p.kind))return canCancelCultureInvitation(p)?button(p.id,"cancel_culture","Avlys ubetalt avtale"):"";
      return p.kind==="restaurant_visit"&&["proposed","counterproposed","accepted"].includes(p.status)
        &&Array.isArray(paid)&&!paid.some(r=>r.mailId===p.id)&&!p.completed
        &&p.dayIndex===clock?.dayIndex&&socialAppointmentPhaseAllowed(p.kind,p.phase,clock)&&Number.isInteger(start)
        &&clock.currentMinutes<=start?button(p.id,"cancel_dining","Avlys ubetalt besøk"):"";
    };
    const diningLabel=p=>fixedCultureEvent(p.kind)?'<small>'+escapeHtml(fixedCultureEvent(p.kind).title+" · "+p.amountMinor/100+" kr for egen spillbillett")+'</small>':p.kind==="restaurant_visit"&&Number.isSafeInteger(p.amountMinor)
      ?'<small>'+escapeHtml(p.dishName+" · "+(p.amountMinor/100)+" kr for egen servering · ingen ekte bestilling")+'</small>':"";
    const html = '<h4>Felles aktiviteter</h4><p class="muted">Fiktive personers svar i simuleringen. Ikke sanntidskontakt.</p><ul>'
      + later.map(p=>'<li><strong>'+escapeHtml("Gåtur med "+socialActorName(p))+'</strong><small>'
        +escapeHtml("Spilldag "+p.dayIndex+" · kl. "+timeLabel(p.startMinute)+" · "+p.placeName)
        +'</small><small>Bekreftet avtale · gratis</small></li>').join("")
      + invites.filter(p=>p.status!=="accepted").map(p=>{
        const controls = p.status==="proposed" ? button(p.id,"reply","Sjekk simulert svar")
          : p.status==="counterproposed" ? '<small>Nytt forslag kl. '+escapeHtml(timeLabel(p.counterStartMinute))
            +'–'+escapeHtml(timeLabel(p.counterEndMinute))+'</small>'+button(p.id,"accept","Godta ny tid")+button(p.id,"decline","Takk nei") : "";
        return '<li><strong>'+escapeHtml((socialActivityDefinition(p.kind)?.label||"Avtale")+" med "+(socialActorName(p)||"en venn"))+'</strong><small>'
          +escapeHtml(p.placeName+" · "+timeLabel(p.startMinute)+"–"+timeLabel(p.endMinute))
          +'</small><small>'+escapeHtml(p.responseText||(p.status==="proposed"?"Venter på svar":"Ingen avtale"))+'</small>'+diningLabel(p)+controls+cancelButton(p)+'</li>';
      }).join("")
      + walks.map((p,index)=>{
        const travel = W.CivicationTravelState;
        const here = travel?.getCurrentLocation?.();
        const atPlace = here?.status==="arrived" && here.dayIndex===clock.dayIndex && here.placeId===p.placeId;
        const readiness = (isPlannedParkWalk(p)||p.kind==="home_visit") && atPlace && !p.completed && p.phase===clock?.phase
          && ["upcoming","current"].includes(p.timeState) ? socialWalkReadiness(p,clock) : "ready";
        // A separate player agreement stays in its own inbox. Only advise
        // about the walk from the current venue; never change either plan.
        const readingWarning = p.kind==="library_shared_read" && atPlace && p.phase===clock?.phase
          && ["upcoming","current"].includes(p.timeState) && socialWalkReadiness(p,clock)==="ready"
          ? W.CivicationPlayerMeetForecast?.leisureArrivalWarning?.(p.endMinute) : null;
        const warningId = readingWarning ? "civiSharedReadingMeetWarning-" + index : "";
        const warning = readingWarning ? '<small id="' + warningId + '" data-civi-player-meet-social-warning>'
          + escapeHtml("Med felles lesing blir anslått ankomst kl. " + timeLabel(readingWarning.arrivalMinute)
            + ", etter spillavtalen kl. " + timeLabel(readingWarning.startMinute) + ".") + '</small>' : "";
        const ticket = atPlace && p.timeState==="current" && fixedCultureEvent(p.kind) ? cultureEventQuote(p.eventId) : null;
        const visitTarget=p.kind==="home_visit"&&!atPlace ? acceptedHomeVisitTarget(p.placeId) : null;
        const visitTrip=visitTarget?travel?.previewMapTravel?.(visitTarget):null;
        const visitControls=p.kind!=="home_visit"?button(p.id,"map","Se møtested")
          : !["dinner","evening"].includes(clock.phase) ? "<small>Du kan gå til Sara fra middagsfasen.</small>"
          : visitTrip?.ok&&visitTrip.arrivalMinute<=p.startMinute
            ? button(p.id,"visit_travel",(visitTrip.resume?"Fortsett til Sara":"Gå til Sara")+" · ca. "+visitTrip.durationMinutes+" min")
            : '<small>'+escapeHtml(visitTrip?.reason==="phase_tasks"?"Gjør ferdig det åpne valget før du går."
              : visitTrip?.arrivalMinute>p.startMinute?"Det er for sent å rekke besøket til fots.":"Reisen kan ikke startes akkurat nå.")+'</small>';
        const stay=p.completed?saraStayContext(p,clock):null;
        const stayControls=stay?clock.friendOvernight?.dayIndex===clock.dayIndex
          ? '<small>Du blir over hos Sara.</small>' : '<small>Sara spør om du vil bli over. Det er også greit å gå hjem.</small>'
            +button(p.id,"stay","Bli over hos Sara") : "";
        const controls = p.completed ? stayControls : p.timeState==="elapsed" ? "" : p.timeState==="in_progress"?'<small>Fortsett under Arrangementer.</small>' : !atPlace ? visitControls
          : p.timeState==="upcoming" && p.phase!==clock.phase ? '<small>Avtalen er i en senere dagsfase.</small>'
          : readiness==="loading" ? '<small role="status">Klargjør dagsplanen og møtestedet …</small>'
          : readiness==="day_action" ? (p.kind==="home_visit"
            ? '<small>Gjør ferdig det åpne valget i Min dag før besøket.</small>'
            : '<small>Fullfør det åpne valget i Min dag før du kan vente eller gå tur.</small>')
          : readiness!=="ready" ? (p.kind==="home_visit"
            ? '<small>Besøket kan ikke starte her akkurat nå.</small>'
            : '<small>Gåturen kan ikke startes her akkurat nå.</small>')
          : p.timeState==="upcoming" ? button(p.id,"wait","Vent til kl. "+timeLabel(p.startMinute),warningId)
          : fixedCultureEvent(p.kind)&&!["paid","free"].includes(ticket?.ticketStatus)
            ? '<small>'+escapeHtml(ticket?.ticketStatus==="nok_inactive"?cultureNokTicketText()
              :"Kjøp egen billett under Arrangementer før gjennomføring.")+'</small>'
          : button(p.id,"complete",socialActivityDefinition(p.kind).completionLabel+" · "+socialActivityDefinition(p.kind).duration+" min"
            +(p.kind==="restaurant_visit"?" · betal "+(p.amountMinor/100)+" kr i spillet":""),warningId);
        const quote = atPlace ? null : socialDepartureQuote(p, clock);
        const departure = quote && quote.walking > 0
          ? '<small>'+escapeHtml(quote.latestDeparture < clock.currentMinutes
            ? "For sent til fots med dagens ganganslag."
            : "Dra senest kl. "+timeLabel(quote.latestDeparture)+" til fots (anslag).")+'</small>' : "";
        const exit=canFinishEveningWithoutVisit(p,clock)
          ? '<small>Avslutter du kvelden nå, blir det ikke noe besøk hos Sara.</small>'
            +button(p.id,"finish_without_visit","Avslutt kvelden uten besøket") : "";
        return '<li><strong>'+escapeHtml((socialActivityDefinition(p.kind)?.label||"Avtale")+" med "+(socialActorName(p)||"en venn"))+'</strong><small>'
          +escapeHtml(p.placeName+" · "+timeLabel(p.startMinute)+"–"+timeLabel(p.endMinute))+'</small><small>'
          +escapeHtml(p.completed?"Gjennomført":p.timeState==="in_progress"?"Pågående arrangement":p.timeState==="upcoming"?"Bekreftet avtale":p.timeState==="current"?"Avtaletid nå":p.kind==="home_visit"?"Du besøkte ikke Sara denne kvelden.":"Tidspunktet passerte uten registrert gjennomføring")
          +'</small>'+diningLabel(p)+departure+warning+controls+exit+cancelButton(p)+'</li>';
      }).join("")+'</ul>';
    const starter=walks.find(p=>isPlannedParkWalk(p)&&!p.completed&&p.timeState!=="elapsed");
    const catalog=W.CivicationHistoryGoPlaceLayer;
    if (walks.some(p => ["upcoming", "current"].includes(p.timeState)) && catalog?.getPlaces?.()===null) {
      catalog.ensureLoaded?.();
    }
    if(starter) loadPlannedWalkMap();
    notifyCultureDepartures(starterWalkDeparture());
    if (old && old.innerHTML === html) return true;
    // A player-agenda refresh may change a warning without changing the
    // focused action. Keep that same button in the keyboard flow.
    const selector = "button[data-civi-walk-id][data-civi-walk-action]";
    const active = document.activeElement?.closest?.(selector);
    const focused = active && old?.contains(active) ? {
      id:active.getAttribute("data-civi-walk-id"), action:active.getAttribute("data-civi-walk-action")
    } : null;
    const section = old || document.createElement("section");
    section.id = "civiSpatialSocialWalks";
    section.setAttribute("aria-label", "Felles aktiviteter");
    section.innerHTML = html;
    if (!old) panel.appendChild(section);
    if (focused) {
      const replacement = /** @type {HTMLButtonElement | undefined} */ (
        Array.from(section.querySelectorAll(selector)).find(button =>
          button.getAttribute("data-civi-walk-id") === focused.id
          && button.getAttribute("data-civi-walk-action") === focused.action));
      if (replacement && !replacement.disabled) replacement.focus({ preventScroll:true });
    }
    return true;
  }

  function leisureReceiptTitle(r) {
    const shared = Object.values(SOCIAL_ACTIVITY_KINDS).find(a => a.receiptKind === r.kind);
    if (shared) return (r.eventTitle || shared.label) + " med " + (r.friendName || "en venn");
    if (r.kind === "culture_event") return r.eventTitle || "Kulturarrangement";
    return LEISURE_ACTIVITIES[r.kind].title;
  }

  // Show only completed activities from this exact game day. The calendar's
  // existing receipts are the source; a planned or cancelled visit never counts.
  function renderDayLeisureRecap(dayIndex = W.CivicationCalendar?.getClock?.()?.dayIndex) {
    if (!Number.isSafeInteger(dayIndex) || dayIndex < 1) return "";
    const rows = getLeisureHistory().filter(r => r.dayIndex === dayIndex)
      .sort((a,b) => a.startMinute - b.startMinute || a.id.localeCompare(b.id));
    if (!rows.length) return "";
    const time = n => String(Math.floor(n/60)).padStart(2,"0") + "." + String(n%60).padStart(2,"0");
    return '<section data-civi-day-leisure-recap aria-label="Fritid i dag"><h4>Fritid i dag</h4><ul>'
      + rows.map(r => '<li><strong>' + escapeHtml(leisureReceiptTitle(r)) + '</strong><br>'
        + escapeHtml(time(r.startMinute) + "–" + time(r.endMinute) + " · " + (r.placeName || r.placeId))
        + '</li>').join("") + '</ul></section>';
  }

  let leisureHistoryVisible = 5;
  function getLeisureHistoryPage(limit=5) {
    const rows = getLeisureHistory().slice().sort((a,b)=>b.dayIndex-a.dayIndex || b.endMinute-a.endMinute || a.id.localeCompare(b.id));
    const size = Number.isSafeInteger(limit) && limit>0 ? limit : 5;
    return {total:rows.length,items:rows.slice(0,size),hasMore:rows.length>size};
  }
  function decorateLeisureHistory() {
    const panel = document.getElementById("civiDayPlaces") || document.getElementById("civiLifestoryPanel");
    if (!panel) return false;
    const old = panel.querySelector("#civiLeisureHistory");
    const history = getLeisureHistoryPage(leisureHistoryVisible);
    if (!history.total) {old?.remove();return false;}
    const summary = leisureSummary();
    const rows = history.items;
    const activityLabel = summary.activityCount === 1 ? ' aktivitet' : ' aktiviteter';
    const html = '<h4>Aktivitetshistorikk</h4><p>'+summary.activityCount+activityLabel+' · '
      +summary.activityMinutes+' spillminutter de siste sju spilldagene.</p><p>'
      +summary.movementMinutes+' min fysisk aktivitet fordelt på '+summary.movementDays+' dager. '
      +summary.trainingMinutes+' min gjennomført trening · '+summary.recoveryMinutes+' min hvile etter trening.</p><ul>'+rows.map(r=>{
        const title = leisureReceiptTitle(r);
        return '<li><strong>'+escapeHtml(title)+'</strong><small>'+escapeHtml("Dag "+r.dayIndex+" · "
          +(r.placeName||r.placeId)+" · "+(r.endMinute-r.startMinute)+" min")+'</small></li>';
      }).join("")+'</ul><small>Viser '+rows.length+' av '+history.total+' registrerte aktiviteter.</small>'
      +(history.hasMore?'<button type="button" class="civi-spatial-map-btn" data-civi-history-more="1">Vis flere aktiviteter</button>':"")
      +(leisureHistoryVisible>5?'<button type="button" class="civi-spatial-map-btn" data-civi-history-collapse="1">Vis bare de siste fem</button>':"")
      +'<small>Registrert aktivitet i spillet, ikke målt kondisjon, energinivå eller helseeffekt.</small>'
      +renderMonthLeisureRecap();
    if (old && old.innerHTML===html) return true;
    const section = old || document.createElement("section");
    section.id="civiLeisureHistory";section.setAttribute("aria-label","Aktivitetshistorikk");
    section.innerHTML=html;if(!old)panel.appendChild(section);return true;
  }

  function decorateMinDay() {
    // Story renders replace their HTML on load, return and a fresh scene.
    // The day itinerary must not disappear when the story panel redraws.
    const panel = document.getElementById("civiDayPlaces") || document.getElementById("civiLifestoryPanel");
    if (!panel) return false;
    panel.querySelector(`#${PLAN_ID}`)?.remove();
    const plan = getDayPlan();
    if (!plan.length) return false;
    const section = document.createElement("section");
    section.id = PLAN_ID;
    section.setAttribute("aria-label", "Dagens steder");
    section.innerHTML = `<h4>Dagens steder</h4><ul>${plan.map((row) => {
      const appointment = getAppointmentForAction(row.id);
      const when = appointment?.deadlineText ? ` · ${escapeHtml(appointment.deadlineText)}` : "";
      const message = row.action && appointment?.message ? `<small>${escapeHtml(appointment.message)}</small>` : "";
      const open = row.action && appointment
        ? `<button type="button" class="civi-spatial-map-btn" data-civi-spatial-appointment-id="${escapeHtml(row.id)}">Åpne avtalen</button>`
        : "";
      return `<li><span class="civi-spatial-state">${stateLabel(row.state)}</span><span class="civi-spatial-copy"><strong>${escapeHtml(row.subject)}</strong><small>📍 ${escapeHtml(row.map_context.label || row.map_context.place_id || row.map_context.district_id || "Sted")}${when}</small>${message}</span><span><button type="button" class="civi-spatial-map-btn" data-civi-spatial-plan-id="${escapeHtml(row.id || "")}">Kart</button>${open}</span></li>`;
    }).join("")}</ul>`;
    panel.appendChild(section);
    return true;
  }

  function patchNextActionUI() {
    const ui = W.CivicationNextActionUI;
    if (!ui || ui[PATCH]) return false;
    ["open", "render", "refresh"].forEach((name) => {
      const original = ui[name];
      if (typeof original !== "function") return;
      ui[name] = function () {
        const result = original.apply(ui, arguments);
        setTimeout(() => { try { decorateNextAction(); } catch {} }, 0);
        return result;
      };
    });
    ui[PATCH] = true;
    return true;
  }

  function renderAll() {
    patchTaskEngine();
    backfillOpenTaskContexts();
    patchNextActionSelector();
    patchNextActionUI();
    decorateMinDay();
    reconcileDiningPayments();
    decorateCultureDayAgenda();
    W.CivicationFriendMessages?.expireFriendInitiatives?.();
    decorateFriendInitiatives();
    refreshFriendInitiativesForDay();
    reconcileLeisureRelationships();
    decorateSocialWalks();
    decorateLeisure();
    decorateLeisureHistory();
    decorateNextAction();
    // A renderer can be unready during a return. Never make the day or inbox
    // wait on map projection, which is a separate view of the same data.
    renderMapLayer();
  }
  let queued = false;
  function scheduleRender() {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; try { renderAll(); } catch (error) { if (W.DEBUG) console.warn("[CivicationSpatialDayBridge] render", error); } }, 0);
  }

  function findPlanRow(id) {
    const wanted = norm(id);
    return getDayPlan().find((row) => norm(row.id) === wanted) || null;
  }
  function handleClick(event) {
    const target = event?.target;
    if (!target?.closest) return;
    if (target.closest("[data-civi-leisure-explore]")) {
      event.preventDefault();
      const map = document.getElementById("btnCiviMap");
      map?.click();
      map?.focus({ preventScroll: true });
      return;
    }
    const historyBtn = target.closest("[data-civi-history-more], [data-civi-history-collapse]");
    if (historyBtn) {
      event.preventDefault();
      leisureHistoryVisible = historyBtn.hasAttribute("data-civi-history-more")
        ? Math.min(leisureHistoryVisible+10,getLeisureHistory().length) : 5;
      decorateLeisureHistory();
      return;
    }
    const walkBtn = target.closest("[data-civi-walk-id]");
    if (walkBtn) {
      event.preventDefault();
      if (walkBtn.disabled) return;
      const id = walkBtn.getAttribute("data-civi-walk-id");
      const act = walkBtn.getAttribute("data-civi-walk-action");
      if (act==="map") {
        const p = acceptedSocialWalks().find(w=>w.id===id);
        if (p) openPlannedPlace({place_id:p.placeId,label:p.placeName,purpose:"meeting"});
        return;
      }
      walkBtn.disabled = true;
      const result = act==="reply" ? W.CivicationFriendMessages?.simulateWalkInvitationResponse?.(id)
        : ["friend_accept","friend_decline"].includes(act) ? W.CivicationFriendMessages?.respondToFriendInitiative?.(id,act==="friend_accept")
        : ["accept","decline"].includes(act) ? W.CivicationMailEngine?.respondToWalkCounterproposal?.(id,act==="accept")
        : act==="cancel_dining" ? W.CivicationMailEngine?.cancelDiningInvitation?.(id)
        : act==="cancel_culture" ? W.CivicationMailEngine?.cancelCultureInvitation?.(id)
        : socialWalkAction(id,act);
      Promise.resolve(result).then(r=>{
        // A separately saved plan for this event survives the cancelled invitation.
        if(act==="cancel_culture"&&r?.ok&&r.proposal?.eventId
          &&!cultureDayAgenda().some(q=>q.id===r.proposal.eventId)){
          W.HGToastRuntime?.dismissByKey?.(cultureDepartureToastKey(r.proposal.dayIndex,r.proposal.eventId));
        }
        try { W.showToast?.(r?.ok?(r.responseText||(r.completed?"Aktiviteten er gjennomført.":"Du ventet til avtalt tid."))
          :(r?.responseText||"Ingen endring. Svar eller avtale er ikke tilgjengelig akkurat nå.")); } catch {}
      }).catch(()=>{}).finally(()=>{walkBtn.disabled=false;scheduleRender();});
      return;
    }
    const culturePlanBtn=target.closest("[data-civi-culture-plan-id]");
    if(culturePlanBtn){
      event.preventDefault();
      const action=culturePlanBtn.getAttribute("data-civi-culture-plan-action");
      if(!["add","remove"].includes(action))return;
      const result=setCulturePlan(culturePlanBtn.getAttribute("data-civi-culture-plan-id"),action==="add");
      try{W.showToast?.(result.ok?(result.selected?"Lagt i min arrangementsplan.":"Fjernet fra min arrangementsplan.")
        :result.reason==="overlap"?"Tidsrommet overlapper et arrangement du allerede har valgt.":"Arrangementsplanen kunne ikke endres.");}catch{}
      scheduleRender();
      return;
    }
    const agendaMap=target.closest("[data-civi-culture-agenda-map]");
    if(agendaMap){
      event.preventDefault();
      const q=cultureDayAgenda().find(e=>e.id===agendaMap.getAttribute("data-civi-culture-agenda-map"));
      if(q&&["later","depart_soon","depart_now","arrived","travelling"].includes(q.agendaStatus))
        openPlannedPlace({place_id:q.placeId,label:q.venue,purpose:"activity"});
      return;
    }
    const futureMap=target.closest("[data-civi-culture-future-map]");
    if(futureMap){
      event.preventDefault();
      const e=cultureProgramme().find(q=>q.daysUntil>0&&q.id===futureMap.getAttribute("data-civi-culture-future-map"));
      if(e)openPlannedPlace({place_id:e.placeId,label:e.venue,purpose:"activity"},"",true);
      return;
    }
    const cultureMap=target.closest("[data-civi-culture-map]");
    if(cultureMap){
      event.preventDefault();
      const q=cultureEventQuote(cultureMap.getAttribute("data-civi-culture-map"));
      if(q&&["travel","phase_boundary"].includes(q.state))openPlannedPlace({place_id:q.placeId,label:q.venue,purpose:"activity"});
      return;
    }
    const cultureBtn=target.closest("[data-civi-culture-event]");
    if(cultureBtn){
      event.preventDefault();
      const q=cultureEventQuote(cultureBtn.getAttribute("data-civi-culture-event"));
      const action=cultureBtn.getAttribute("data-civi-culture-action");
      // A pending-to-ready refresh can change the label on an ongoing event
      // without changing its clock. Leaving is valid in either state; buying
      // or completing still needs the exact displayed quote.
      const stateMatches=action==="cancel"
        ? q?.inProgress&&!["transitioning","restoring"].includes(q.state)
        : q?.state===cultureBtn.getAttribute("data-civi-culture-state");
      const valid=q&&stateMatches&&q.dayIndex===Number(cultureBtn.getAttribute("data-civi-culture-day"))
        &&q.currentMinute===Number(cultureBtn.getAttribute("data-civi-culture-minute"))&&q.phase===cultureBtn.getAttribute("data-civi-culture-phase");
      cultureBtn.disabled=true;
      Promise.resolve(valid?(action==="advance"?advanceCultureEventPhase(q):action==="buy"?purchaseCultureTicket(q):performCultureEvent(q,action)):{ok:false}).then(result=>{
        try{W.showToast?.(result.ok?(result.purchased?"Spillbilletten er kjøpt.":result.completed?"Kulturarrangementet er gjennomført.":result.cancelled?"Arrangementet er avbrutt.":result.transition?"Neste dagsfase er åpnet.":result.inProgress?"Første del er gjennomført.":"Du ventet til programstart."):"Program eller spilltid har endret seg.");}catch{}
      }).catch(()=>{}).finally(()=>{cultureBtn.disabled=false;scheduleRender();});
      return;
    }
    const outdoorBtn = target.closest("[data-civi-outdoor-place]");
    if (outdoorBtn) {
      event.preventDefault();
      const result = completeOutdoorActivity({
        placeId: outdoorBtn.getAttribute("data-civi-outdoor-place"),
        day: Number(outdoorBtn.getAttribute("data-civi-outdoor-day")),
        start: Number(outdoorBtn.getAttribute("data-civi-outdoor-start")),
        end: Number(outdoorBtn.getAttribute("data-civi-outdoor-end")),
        phase: outdoorBtn.getAttribute("data-civi-outdoor-phase"),
        kind: outdoorBtn.getAttribute("data-civi-outdoor-kind") || "outdoor"
      });
      try { W.showToast?.(result.ok ? (LEISURE_ACTIVITIES[result.activity.kind].feedback
        + " " + result.activity.duration + " spillminutter, ingen kostnad.")
        : "Tiden eller stedet har endret seg. Se de tilgjengelige valgene på nytt."); } catch {}
      W.dispatchEvent(new Event("civi:leisureActivityChanged"));
      scheduleRender();
      return;
    }
    const leisureBtn = target.closest("[data-civi-leisure-place], [data-civi-morning-place]");
    if (leisureBtn) {
      event.preventDefault();
      const morningId = leisureBtn.getAttribute("data-civi-morning-place");
      const id = morningId ?? leisureBtn.getAttribute("data-civi-leisure-place");
      const place = (morningId ? morningWalkSuggestions() : nearbyLeisurePlaces()).find(p => p.id === id);
      if (place) openPlannedPlace({ place_id: place.id, label: place.name, purpose: "activity" });
      else scheduleRender();
      return;
    }
    const mapBtn = target.closest("[data-civi-spatial-open-map]");
    if (mapBtn) {
      event.preventDefault();
      const action = getCurrentAction();
      if (action?.map_context && getAppointmentForAction(action.id)) {
        W.CivicationMiniSectionsUI?.closePopup?.();
        openPlannedPlace(action.map_context, action.id);
      } else openAction(action);
      return;
    }
    const appointmentBtn = target.closest("[data-civi-spatial-appointment-id]");
    if (appointmentBtn) {
      event.preventDefault();
      const action = getCurrentAction();
      const id = appointmentBtn.getAttribute("data-civi-spatial-appointment-id");
      if (action?.id === id && getAppointmentForAction(id)) W.CivicationNextActionUI?.open?.();
      return;
    }
    const planBtn = target.closest("[data-civi-spatial-plan-id]");
    if (planBtn) {
      event.preventDefault();
      const row = findPlanRow(planBtn.getAttribute("data-civi-spatial-plan-id"));
      if (row?.map_context) openPlannedPlace(row.map_context, getAppointmentForAction(row.id) ? row.id : "");
      return;
    }
    const marker = target.closest("[data-spatial-mail-id]");
    if (marker) {
      event.preventDefault();
      const id = marker.getAttribute("data-spatial-mail-id");
      const row = findPlanRow(id);
      if (row?.state === "now") W.CivicationNextActionUI?.open?.();
      else if (row?.map_context) openMap(row.map_context);
    }
  }

  function boot() {
    if (typeof document === "undefined") return false;
    document.addEventListener("click", handleClick);
    ["civi:dataReady", "civi:booted", "civi:dayReady", "civi:dayPhaseChanged", "civi:inboxChanged", "civi:travelStateUpdated", "civi:lifestoryChanged", "civi:placeCatalogLoaded", "civi:mapRendered", "civi:canvasMapTransformChanged", "civi:threeMapTransformChanged", "civi:nokActivationReady", "civi:playerMeetAgendaUpdated", "updateProfile", "resize"].forEach((name) => W.addEventListener(name, scheduleRender));
    [0, 120, 500, 1400].forEach((ms) => setTimeout(scheduleRender, ms));
    return true;
  }

  const api = {
    PHASES,
    normalizeMapContext,
    resolveMailContext,
    describeAppointment,
    getAppointmentForAction,
    previewActivityTime,
    getMapAppointmentAt,
    enrichAction,
    getDayPlan,
    nearbyLeisurePlaces,
    morningWalkSuggestions,
    acceptedSocialWalks,
    socialAppointmentPhaseAllowed,
    socialAppointmentWindow,
    canScheduleSocialWalk,
    canCompleteSocialDining,
    reconcileDiningPayments,
    socialActivityDefinition,
    starterWalkOffer,
    saraHomeVisitOffer,
    isSaraHomeVisit,
    validateSaraVisitReceipt,
    acceptedHomeVisitTarget,
    isStarterWalk,
    isHistoryRoutineWalk,
    isPlannedParkWalk,
    canAcceptStarterWalk,
    fixedCultureEvent,
    futureCultureTarget,
    canPlanFutureCulture,
    canCancelCultureInvitation,
    validateSharedCultureReceipt,
    socialActivityPlaceAllowed,
    socialWalkAction,
    socialWalkReadiness,
    socialDepartureQuote,
    outdoorActivityQuote,
    afterShiftActivityHtml,
    canTakeAfterShiftPause: () => leisurePhaseAvailable(true),
    afterShiftRoutePlan,
    homeWalkConflict,
    previewPrivateStoryTime,
    cultureEventsToday,
    cultureProgramme,
    culturePlan,
    cultureDayAgenda,
    cultureDayAgendaHtml,
    culturePhaseAdvanceAdvice,
    activeCultureWindow,
    pendingCultureDeparture,
    deferrableCultureMail,
    friendInitiatives,
    friendInitiativesHtml,
    notifyCultureDepartures,
    setCulturePlan,
    cultureEventsHtml,
    cultureEventQuote,
    purchaseCultureTicket,
    advanceCultureEventPhase,
    performCultureEvent,
    completeOutdoorActivity,
    getLeisureHistory,
    getLeisureHistoryPage,
    renderDayLeisureRecap,
    leisureSummary,
    leisureMonthSummary,
    renderMonthLeisureRecap,
    reconcileLeisureRelationships,
    contextAnchor,
    openMap,
    openPlannedPlace,
    openAction,
    persistTaskMapContext,
    backfillOpenTaskContexts,
    patchTaskEngine,
    patchNextActionSelector,
    patchNextActionUI,
    renderMapLayer,
    decorateNextAction,
    decorateMinDay,
    showLeisureDiscovery,
    scheduleRender,
    boot
  };
  W.CivicationSpatialDayBridge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
    else boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
