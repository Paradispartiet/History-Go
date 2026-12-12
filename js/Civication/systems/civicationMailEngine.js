(function () {
  "use strict";

  const LS_MAIL = "hg_civi_mail_v1";
  const LS_INBOX = "hg_civi_inbox_v1";
  const MAX_INBOX = 80;

  function safeParse(raw, fallback) {
    if (raw === null || raw === undefined || raw === "") return fallback;
    try { return JSON.parse(raw); } catch { return fallback; }
  }

  function getLegacyInbox() {
    const parsed = safeParse(localStorage.getItem(LS_INBOX), []);
    return Array.isArray(parsed) ? parsed : [];
  }

  function setLegacyInbox(items) {
    localStorage.setItem(LS_INBOX, JSON.stringify(Array.isArray(items) ? items : []));
  }

  function normalizeEnvelope(input) {
    const event = input?.event || input || {};
    const id = String(event?.id || input?.id || `mail_${Date.now()}`).trim();
    const key = String(event?.mail_key || event?.id || id).trim();
    return {
      id,
      key,
      type: String(event?.mail_type || event?.type || "system"),
      from: String(event?.from || event?.source || "Civication"),
      subject: String(event?.subject || "Melding"),
      body: Array.isArray(event?.situation) ? event.situation.join("\n") : String(event?.summary || ""),
      createdAt: String(input?.enqueued_at || event?.createdAt || new Date().toISOString()),
      read: !!input?.read,
      archived: !!input?.archived,
      deleted: !!input?.deleted,
      resolved: !!input?.resolved || String(input?.status || "") === "resolved",
      resolvedAt: input?.resolvedAt || input?.resolved_at || null,
      status: String(input?.status || "pending"),
      event
    };
  }


  function normalizeText(value) {
    return String(value || "").trim().toLowerCase();
  }

  function slugifyKey(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 80);
  }

  // Avklaringspakkene (micro/followup/knowledge/consequence) er varianter av
  // samme story-node per narrative_arc og deler derfor tråd. Speiler
  // threadKeyForMail i civicationDailyMailBuilder (builderen stempler
  // thread_key ved bygging; dette er lesesiden for mailer fra andre motorer
  // og gamle saves som mangler feltet).
  const CASE_THREAD_MAIL_TYPES = new Set(["micro", "followup", "knowledge", "consequence"]);

  function threadKeyOf(mailOrEvent) {
    const event = mailOrEvent?.event || mailOrEvent || {};
    const explicit = String(event.thread_key || event.threadKey || mailOrEvent?.thread_key || "").trim();
    if (explicit) return explicit;
    const scope = slugifyKey(event.role_scope) || "role";
    const arc = slugifyKey(event.narrative_arc);
    const type = String(event.mail_type || event.type || "").trim();
    if (arc && CASE_THREAD_MAIL_TYPES.has(type)) return scope + ".case." + arc;
    const id = slugifyKey(event.source_mail_id || event.id || mailOrEvent?.id);
    return id ? scope + ".mail." + id : "";
  }

  function isActiveThreadItem(m) {
    if (!m || m.deleted === true || m.archived === true || m.resolved === true) return false;
    const status = String(m.status || "pending").toLowerCase();
    return status !== "resolved" && status !== "suppressed";
  }

  function suppressEnvelope(m, now) {
    return {
      ...m,
      read: true,
      archived: true,
      suppressed_duplicate: true,
      suppressedAt: now,
      status: "suppressed"
    };
  }

  function isJobRelatedMail(event) {
    const ev = event || {};
    if (typeof window.CivicationEventChannels?.getMessageChannel === "function") {
      return window.CivicationEventChannels.getMessageChannel(ev) === "job";
    }

    const explicit = normalizeText(ev.channel || ev.messageChannel);
    const type = normalizeText(ev.mail_type || ev.type || ev.kind);
    const mailClass = normalizeText(ev.mail_class);
    const sourceType = normalizeText(ev.source_type);
    const track = normalizeText(ev.track || ev.arc);

    return (
      explicit === "job" ||
      explicit === "jobmail" ||
      type === "job" ||
      type === "jobmail" ||
      track === "career" ||
      track === "job" ||
      mailClass === "job_message" ||
      mailClass === "opportunity_blocked" ||
      mailClass === "career_outcome" ||
      mailClass === "daily_workday" ||
      sourceType === "blocked_job" ||
      sourceType === "workday" ||
      sourceType === "daily_generated" ||
      sourceType === "daily_extra" ||
      sourceType === "brand_progression" ||
      sourceType === "role_outcome" ||
      !!ev.role_content_meta ||
      !!ev.mail_plan_meta ||
      !!ev.career_outcome_meta ||
      !!ev.career_id ||
      !!ev.role_key ||
      !!ev.brand_id ||
      !!ev.brand_name
    );
  }

  function ensureMeta(store) {
    if (!store.meta || typeof store.meta !== "object") store.meta = {};
    if (!store.meta.delivery || typeof store.meta.delivery !== "object") {
      store.meta.delivery = { byKey: {}, byWeek: {}, byType: {} };
    }
    const d = store.meta.delivery;
    if (!d.byKey || typeof d.byKey !== "object") d.byKey = {};
    if (!d.byWeek || typeof d.byWeek !== "object") d.byWeek = {};
    if (!d.byType || typeof d.byType !== "object") d.byType = {};
  }

  function normalizeStoreShape(store) {
    const next = (store && typeof store === "object") ? store : { version: 1, items: [] };
    if (!Array.isArray(next.items)) next.items = [];
    ensureMeta(next);
    return next;
  }

  function getRawMailStore() {
    return localStorage.getItem(LS_MAIL);
  }

  // Parse-cache nøklet på den rå strengen: getInbox/getMail/hasReceived/canDeliver
  // leser mail-storet tusenvis av ganger under ett svar. Enhver skriver som endrer
  // strengen buster cachen automatisk.
  let _mailCacheRaw = null;
  let _mailCacheParsed = null;
  function parseMailStore() {
    const raw = getRawMailStore();
    if (raw === _mailCacheRaw) return _mailCacheParsed;
    const parsed = safeParse(raw, null);
    _mailCacheRaw = raw;
    _mailCacheParsed = parsed;
    return parsed;
  }

  function getStore() {
    const parsed = parseMailStore();
    if (parsed && Array.isArray(parsed.items)) return normalizeStoreShape(parsed);
    return normalizeStoreShape({ version: 1, items: [] });
  }

  // Preserve population delivery history inside the canonical mail store,
  // including envelopes removed by inbox capacity or archived by the player.
  function syncPopulationHistory(store) {
    const rows=(store.items||[]).filter(m=>m.event?.source_type==="civication_population_invitation_review");
    if(!rows.length&&!store.meta.populationInvitationHistory)return;
    const ledger={...(store.meta.populationInvitationHistory||{})};
    for(const row of rows){
      const p=row.event.populationReview,o=p?.offerSnapshot;
      if(!o||o.offer_id!==p.offerId||o.occurrence_id!==p.occurrenceId||o.friendId!==row.event.friendId)continue;
      ledger[o.offer_id]={offer_id:o.offer_id,occurrence_id:o.occurrence_id,candidate_id:o.candidate_id,
        offered_absolute_minute:o.offered_absolute_minute,expires_absolute_minute:o.expires_absolute_minute,
        status:p.status==="pending_review"?(row.archived||row.deleted||row.resolved?"dismissed":"pending"):p.status};
    }
    store.meta.populationInvitationHistory=ledger;
  }

  function populationHistory(store,now) {
    ensureMeta(store);
    syncPopulationHistory(store);
    return Object.values(store.meta.populationInvitationHistory||{}).map(h=>({...h,
      status:h.status==="pending"&&Number.isSafeInteger(now)&&now>=h.expires_absolute_minute?"expired":h.status}));
  }

  function saveStore(store, options) {
    const opts = options && typeof options === "object" ? options : {};
    ensureMeta(store);
    syncPopulationHistory(store);
    const serialized = JSON.stringify(store);
    localStorage.setItem(LS_MAIL, serialized);
    // Prim cachen med det vi skrev, så neste lesning slipper re-parse.
    _mailCacheRaw = serialized;
    _mailCacheParsed = store;
    const legacy = (store.items || [])
      .filter((m) => !m.deleted && !m.archived)
      .map((m) => ({
        status: m.status,
        read: !!m.read,
        resolved: !!m.resolved,
        resolvedAt: m.resolvedAt || null,
        enqueued_at: m.createdAt,
        event: m.event
      }));
    setLegacyInbox(legacy.slice(0, MAX_INBOX));
    if (!opts.silent) {
      try { window.dispatchEvent(new Event("civi:inboxChanged")); } catch {}
    }
  }

  // Engangsopprydding per økt for eksisterende saves: gamle lagre kan allerede
  // inneholde flere AKTIVE mailer med samme threadKey (bygd før tråd-dedupe).
  // Eldste aktive instans beholdes; senere aktive duplikater undertrykkes.
  // Besvart/arkivert historikk røres ikke.
  let threadCleanupDone = false;
  function cleanupDuplicateActiveThreadsOnce(store) {
    if (threadCleanupDone) return store;
    threadCleanupDone = true;

    const items = Array.isArray(store?.items) ? store.items : [];
    const oldestByThread = new Map();
    for (const m of items) {
      if (!isActiveThreadItem(m)) continue;
      const threadKey = threadKeyOf(m);
      if (!threadKey) continue;
      const current = oldestByThread.get(threadKey);
      if (!current || String(m.createdAt || "") < String(current.createdAt || "")) {
        oldestByThread.set(threadKey, m);
      }
    }

    let changed = false;
    const now = new Date().toISOString();
    store.items = items.map((m) => {
      if (!isActiveThreadItem(m)) return m;
      const threadKey = threadKeyOf(m);
      if (!threadKey || oldestByThread.get(threadKey) === m) return m;
      changed = true;
      console.warn("[Civication mail dedupe] duplicate threadKey suppressed", threadKey, m?.event?.id || m?.id);
      return suppressEnvelope(m, now);
    });

    if (changed) saveStore(store, { silent: true });
    return store;
  }

  function migrateOldInboxIfNeeded() {
    const parsedMailStore = parseMailStore();

    // If the new mail store already exists, even with an empty items array,
    // this is not a migration case. Returning here prevents read-only calls
    // from repeatedly saving an empty store and dispatching civi:inboxChanged.
    if (parsedMailStore && typeof parsedMailStore === "object" && Array.isArray(parsedMailStore.items)) {
      return cleanupDuplicateActiveThreadsOnce(normalizeStoreShape(parsedMailStore));
    }

    const legacy = getLegacyInbox();

    // No new store and no legacy inbox means there is nothing to migrate.
    // Return an empty normalized store without writing or dispatching events.
    // This avoids a render → getInbox → saveStore → inboxChanged → render loop.
    if (!legacy.length) {
      return normalizeStoreShape({ version: 1, items: [] });
    }

    const items = legacy.map(normalizeEnvelope);
    const next = normalizeStoreShape({ version: 1, items });
    saveStore(next, { silent: true });
    return cleanupDuplicateActiveThreadsOnce(next);
  }

  function resolveMailMatch(m, mailId, eventId) {
    const mid = String(mailId || "").trim();
    const eid = String(eventId || "").trim();
    return (
      (mid && String(m?.id || "").trim() === mid) ||
      (eid && String(m?.event?.id || "").trim() === eid) ||
      (eid && String(m?.key || "").trim() === eid)
    );
  }

  function markJobMailIdsRead(ids) {
    const normalized = (Array.isArray(ids) ? ids : [])
      .map(function (value) { return String(value || "").trim(); })
      .filter(Boolean);
    if (!normalized.length) return;
    window.CivicationState?.markJobMailsRead?.(Array.from(new Set(normalized)));
  }

  function markResolved(mailId, eventId, choiceId) {
    const store = migrateOldInboxIfNeeded();
    const now = new Date().toISOString();
    let changed = false;
    const readIds = [mailId, eventId];
    const resolvedThreadKeys = new Set();

    store.items = (store.items || []).map((m) => {
      if (!resolveMailMatch(m, mailId, eventId)) return m;
      changed = true;
      readIds.push(m?.id, m?.event?.id, m?.key);
      const threadKey = threadKeyOf(m);
      if (threadKey) resolvedThreadKeys.add(threadKey);
      return {
        ...m,
        read: true,
        resolved: true,
        resolvedAt: now,
        status: "resolved",
        answeredChoiceId: choiceId || m.answeredChoiceId || null
      };
    });

    // Andre aktive instanser av samme tråd skal ikke bli liggende som åpne
    // saker når casen er besvart — de undertrykkes (arkiveres), historikk
    // som allerede er besvart beholdes urørt.
    if (resolvedThreadKeys.size) {
      store.items = (store.items || []).map((m) => {
        if (resolveMailMatch(m, mailId, eventId)) return m;
        if (!isActiveThreadItem(m)) return m;
        const threadKey = threadKeyOf(m);
        if (!threadKey || !resolvedThreadKeys.has(threadKey)) return m;
        changed = true;
        console.warn("[Civication mail dedupe] duplicate threadKey suppressed", threadKey, m?.event?.id || m?.id);
        return suppressEnvelope(m, now);
      });
    }

    if (changed) {
      saveStore(store);
      markJobMailIdsRead(readIds);
    }
    return changed;
  }

  function suppressDuplicateMail(mailId, threadKey) {
    const id = String(mailId || "").trim();
    if (!id) return false;
    const store = migrateOldInboxIfNeeded();
    const now = new Date().toISOString();
    let changed = false;
    store.items = (store.items || []).map((m) => {
      if (!resolveMailMatch(m, id, id)) return m;
      if (!isActiveThreadItem(m)) return m;
      changed = true;
      console.warn("[Civication mail dedupe] duplicate threadKey suppressed", threadKey || threadKeyOf(m), m?.event?.id || m?.id);
      return suppressEnvelope(m, now);
    });
    if (changed) saveStore(store);
    return changed;
  }


  function mergeByIdPreserveHistory(existingItems, incomingItems) {
    const existing = Array.isArray(existingItems) ? existingItems.slice() : [];
    const incoming = Array.isArray(incomingItems) ? incomingItems : [];
    if (!incoming.length) return existing.slice(0, MAX_INBOX);

    const map = new Map();
    existing.forEach((item) => {
      const id = String(item?.id || item?.event?.id || '').trim();
      if (id) map.set(id, item);
    });

    const mergedIncoming = [];
    incoming.forEach((item) => {
      const normalized = normalizeEnvelope(item);
      const id = String(normalized?.id || normalized?.event?.id || '').trim();
      if (!id) return;
      const prev = map.get(id) || null;
      const next = prev ? { ...prev, ...normalized, event: { ...(prev.event || {}), ...(normalized.event || {}) } } : normalized;
      map.set(id, next);
      mergedIncoming.push(next);
    });

    const seen = new Set();
    const ordered = [];
    for (const item of mergedIncoming) {
      const id = String(item?.id || item?.event?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ordered.push(item);
    }
    for (const item of existing) {
      const id = String(item?.id || item?.event?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ordered.push(item);
    }

    return ordered.slice(0, MAX_INBOX);
  }

  // Defensivt sikkerhetsnett når meldingslisten bygges: skulle to AKTIVE
  // mailer med samme threadKey likevel finnes samtidig (generator-bug,
  // race, gammel save midt i en økt), vises kun den eldste. Hovedfiksen er
  // at generatorene ikke lager duplikater — dette er bare siste skanse.
  const warnedInboxThreadKeys = new Set();
  function dedupeActiveInboxItems(items) {
    const oldestByThread = new Map();
    for (const m of items) {
      if (!isActiveThreadItem(m)) continue;
      const threadKey = threadKeyOf(m);
      if (!threadKey) continue;
      const current = oldestByThread.get(threadKey);
      if (!current || String(m.createdAt || "") < String(current.createdAt || "")) {
        oldestByThread.set(threadKey, m);
      }
    }
    return items.filter((m) => {
      if (!isActiveThreadItem(m)) return true;
      const threadKey = threadKeyOf(m);
      if (!threadKey || oldestByThread.get(threadKey) === m) return true;
      if (!warnedInboxThreadKeys.has(threadKey)) {
        warnedInboxThreadKeys.add(threadKey);
        console.warn("[Civication mail dedupe] duplicate threadKey suppressed", threadKey, m?.event?.id || m?.id);
      }
      return false;
    });
  }

  const api = {

    // Opt-in staging integration. The population runtime adapter must supply
    // authoritative offers and fresh validation; never use caller-authored
    // activity data as a booking or as a general EventEngine choice.
    registerPopulationInvitationReview(offerId) {
      const adapter = window.CivicationPopulationRuntimeAdapter;
      const review = window.CivicationPopulationInvitationReview;
      if (window.CIVICATION_POPULATION_INVITATIONS_ENABLED !== true ||
          !adapter?.getReviewOffer || !review?.view) return {ok:false,reason:"not_enabled"};
      const now = adapter.getAbsoluteMinute?.();
      const offer = adapter.getReviewOffer(offerId);
      if (offer?.offer_id !== offerId) return {ok:false,reason:"unknown_offer"};
      const card = review.view([offer],now)[0];
      if (card?.status !== "preview_only") return {ok:false,reason:"invalid_or_expired_offer"};
      const store = migrateOldInboxIfNeeded();
      ensureMeta(store);
      const key = "population_review:" + offerId;
      if (store.meta.delivery.byKey[key] || store.items.some(row => row.key === key)) return {ok:false,reason:"duplicate_key"};
      if (populationHistory(store,now).some(h=>h.occurrence_id===offer.occurrence_id))
        return {ok:false,reason:"duplicate_occurrence"};
      if (populationHistory(store,now).some(h=>h.candidate_id===offer.candidate_id &&
          (h.status==="pending"||!Number.isSafeInteger(h.offered_absolute_minute)||now-h.offered_absolute_minute<10080)))
        return {ok:false,reason:"candidate_cooldown"};
      if (store.items.length >= MAX_INBOX) return {ok:false,reason:"inbox_capacity"};
      // Use the existing envelope and delivery history. A review has no
      // activityProposal: the appointment engine must not interpret it as one.
      const event = {id:key,mail_key:key,thread_key:"population_review:"+offer.friendId,
        mail_type:"private_message",mail_class:"private_message",channel:"private",
        source:"civication_population_invitation_review",source_type:"civication_population_invitation_review",
        friendId:offer.friendId,friendName:offer.name,from:offer.name,subject:card.title,
        summary:card.body,populationReview:{offerId,occurrenceId:offer.occurrence_id,status:"pending_review",
          activity:card.activity,placeId:card.placeId,dayIndex:card.dayIndex,startLabel:card.startLabel,
          endLabel:card.endLabel,durationMinutes:card.durationMinutes,priceStatus:"unverified",
          offerSnapshot:JSON.parse(JSON.stringify(offer))}};
      return this.sendMail(event);
    },
    getPopulationInvitationHistory() {
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return [];
      return populationHistory(migrateOldInboxIfNeeded(),window.CivicationPopulationRuntimeAdapter?.getAbsoluteMinute?.());
    },
    getPopulationInvitationSnapshot(offerId) {
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return null;
      const row=migrateOldInboxIfNeeded().items.find(m=>m.event?.source_type==="civication_population_invitation_review"&&m.event?.populationReview?.offerId===offerId);
      const o=row?.event?.populationReview?.offerSnapshot;
      return o&&o.offer_id===offerId?JSON.parse(JSON.stringify(o)):null;
    },
    expirePopulationInvitationReviews() {
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return 0;
      const now=window.CivicationPopulationRuntimeAdapter?.getAbsoluteMinute?.();
      if(!Number.isSafeInteger(now)||now<0)return 0;
      const store=migrateOldInboxIfNeeded();let count=0;
      const items=store.items.map(row=>{
        const p=row.event?.populationReview,o=p?.offerSnapshot;
        if(row.event?.source_type!=="civication_population_invitation_review"||row.resolved||row.deleted||row.archived||
          p?.status!=="pending_review"||!Number.isSafeInteger(o?.expires_absolute_minute)||now<o.expires_absolute_minute)return row;
        count++;
        return {...row,read:true,resolved:true,status:"resolved",resolvedAt:new Date().toISOString(),
          event:{...row.event,populationReview:{...p,status:"expired",respondedAbsoluteMinute:now}}};
      });
      if(count)saveStore({...store,items});
      return count;
    },
    respondToPopulationInvitationReview(mailId, choice, proposedStart) {
      const adapter = window.CivicationPopulationRuntimeAdapter;
      const review = window.CivicationPopulationInvitationReview;
      if (window.CIVICATION_POPULATION_INVITATIONS_ENABLED !== true ||
          !adapter?.getReviewOffer || !review?.reviewResponse) return {ok:false,reason:"not_enabled"};
      const store = migrateOldInboxIfNeeded();
      const row = store.items.find(m => m.id === mailId && m.event?.id === mailId);
      const p = row?.event?.populationReview;
      if (!row || row.deleted || row.archived || row.resolved ||
          row.event.source_type !== "civication_population_invitation_review" ||
          p?.status !== "pending_review") return {ok:false,reason:"not_pending"};
      const now = adapter.getAbsoluteMinute?.();
      // The displayed terms are immutable. An adapter must revalidate those
      // exact terms, not silently replace the offer with a newly generated one.
      const offer = p.offerSnapshot || adapter.getReviewOffer(p.offerId);
      if (offer?.offer_id !== p.offerId || offer.occurrence_id !== p.occurrenceId ||
          offer.friendId !== row.event.friendId || offer.place_id !== p.placeId ||
          offer.activity !== p.activity || offer.duration_minutes !== p.durationMinutes)
        return {ok:false,reason:"offer_changed"};
      const current=choice==="decline"?null:adapter.getReviewOffer(p.offerId);
      if(choice!=="decline"&&(!current||["offer_id","occurrence_id","candidate_id","friendId","activity_id","place_id","kind",
          "earliest_start_absolute_minute","latest_start_absolute_minute","duration_minutes","npc_duration_minutes"]
          .some(k=>current[k]!==offer[k])))return {ok:false,reason:"offer_changed"};
      const validation = choice === "decline" ? null :
        adapter.validateReviewResponse?.(p.offerId,choice,proposedStart);
      const result = review.reviewResponse({offer,now,choice,proposedStart,history:[],validation});
      if (!result?.ok) return result || {ok:false,reason:"invalid_response"};
      // Only the intent is stored. No calendar entry, cost, relationship
      // change, or activity receipt is created by this operation.
      const next = {...row,read:true,resolved:true,status:"resolved",
        resolvedAt:new Date().toISOString(),event:{...row.event,populationReview:{...p,
          status:result.status,choice:result.choice,startAbsoluteMinute:result.start_absolute_minute,
          endAbsoluteMinute:result.end_absolute_minute,respondedAbsoluteMinute:now}}};
      try { saveStore({...store,items:store.items.map(m=>m.id===mailId?next:m)}); }
      catch { return {ok:false,reason:"storage"}; }
      return {ok:true,status:result.status,persisted:true,appointment_created:false,charged:false};
    },
    // Calendar appointments remain in the canonical mailbox store, rather
    // than being duplicated in a separate calendar database. Execution,
    // payment and UI activation are deliberately not part of this pilot.
    confirmPopulationAppointment(mailId) {
      const adapter=window.CivicationPopulationRuntimeAdapter, api=window.CivicationPopulationAppointments;
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true||
        !api?.appointmentForReview||!adapter?.confirmReviewedAppointment||!adapter?.getCalendarCommitments)
        return {ok:false,reason:"not_enabled"};
      const clock=window.CivicationCalendar?.getClock?.();
      const store=migrateOldInboxIfNeeded();
      const row=store.items.find(m=>m.id===mailId&&m.event?.id===mailId);
      const p=row?.event?.populationReview;
      if(!p||!["accept_review_requested","counter_review_requested"].includes(p.status))
        return {ok:false,reason:"not_reviewed"};
      const existing=Object.values(store.meta.populationAppointments||{});
      if(existing.some(a=>a.occurrence_id===p.occurrenceId))return {ok:false,reason:"duplicate_appointment"};
      const commitments=adapter.getCalendarCommitments(clock?.startDateISO);
      if(!Array.isArray(commitments))return {ok:false,reason:"commitments_unavailable"};
      const confirmation=adapter.confirmReviewedAppointment(p.offerId,p.startAbsoluteMinute,p.endAbsoluteMinute);
      const current=window.CivicationCalendar?.getClock?.();
      if(!clock||current?.startDateISO!==clock.startDateISO||api.absoluteMinute(current)!==api.absoluteMinute(clock))
        return {ok:false,reason:"clock_changed"};
      const result=api.appointmentForReview({row,clock,confirmation,commitments:[
        ...commitments,...existing.filter(a=>a.calendar_anchor===clock.startDateISO&&a.status==="confirmed")
      ]});
      if(!result.ok)return result;
      const appointment=result.appointment;
      const next={...row,event:{...row.event,populationReview:{...p,status:"appointment_confirmed",appointmentId:appointment.id}}};
      const ledger={...(store.meta.populationAppointments||{}),[appointment.id]:appointment};
      try{saveStore({...store,meta:{...store.meta,populationAppointments:ledger},items:store.items.map(m=>m.id===mailId?next:m)});}
      catch{return {ok:false,reason:"storage"};}
      return {ok:true,appointment:{...appointment},persisted:true,charged:false};
    },
    getPopulationUpcomingAppointments() {
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return [];
      const clock=window.CivicationCalendar?.getClock?.(),api=window.CivicationPopulationAppointments;
      const now=api?.absoluteMinute?.(clock);
      if(!Number.isSafeInteger(now)||!clock?.startDateISO)return [];
      const execution=window.CivicationPopulationActivityExecution;
      return Object.values(migrateOldInboxIfNeeded().meta.populationAppointments||{})
        .filter(a=>a.calendar_anchor===clock.startDateISO&&a.status==="confirmed"&&
          Number.isSafeInteger(a.start_absolute_minute)&&a.start_absolute_minute>now&&
          !execution?.completedReceipt?.(a,clock))
        .map(a=>({...a}))
        .sort((a,b)=>a.start_absolute_minute-b.start_absolute_minute||a.id.localeCompare(b.id));
    },
    getPopulationAppointmentsForDay(dayIndex) {
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return [];
      const clock=window.CivicationCalendar?.getClock?.(),api=window.CivicationPopulationAppointments;
      if(!clock||!api?.project||!Number.isSafeInteger(dayIndex)||dayIndex!==clock.dayIndex)return [];
      const store=migrateOldInboxIfNeeded();
      const execution=window.CivicationPopulationActivityExecution;
      return api.project(Object.values(store.meta.populationAppointments||{}),clock).map(a=>{
        const receipt=execution?.completedReceipt?.(a,clock);
        return receipt?{...a,status:"completed",timeState:"completed",receiptId:receipt.id}:a;
      });
    },
    // Complete only an explicitly selected free activity. The calendar is the
    // single writer of both elapsed time and the canonical leisure receipt.
    completePopulationAppointment(appointmentId) {
      const execution=window.CivicationPopulationActivityExecution,adapter=window.CivicationPopulationRuntimeAdapter;
      const calendar=window.CivicationCalendar;
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true||
        !execution?.completionPatch||!adapter?.confirmAppointmentExecution||!calendar?.getClock||!calendar?.setClock)
        return {ok:false,reason:"not_enabled"};
      const store=migrateOldInboxIfNeeded(),a=store.meta.populationAppointments?.[appointmentId];
      if(!a||a.id!==appointmentId)return {ok:false,reason:"unknown_appointment"};
      const clock=calendar.getClock();
      if(execution.completedReceipt(a,clock))return {ok:false,reason:"already_completed"};
      const confirmation=adapter.confirmAppointmentExecution(appointmentId);
      const current=calendar.getClock();
      if(JSON.stringify(current)!==JSON.stringify(clock))return {ok:false,reason:"clock_changed"};
      const currentAppointment=migrateOldInboxIfNeeded().meta.populationAppointments?.[appointmentId];
      if(JSON.stringify(currentAppointment)!==JSON.stringify(a))return {ok:false,reason:"appointment_changed"};
      const q=execution.completionPatch({appointment:a,clock,confirmation});
      if(!q.ok)return q;
      try{calendar.setClock({...q.patch,lastAdvancedAt:Date.now()});}
      catch{return {ok:false,reason:"storage"};}
      const saved=calendar.getClock(),receipt=execution.completedReceipt(a,saved);
      if(!receipt||saved.currentMinutes!==a.endMinute||saved.dayIndex!==a.dayIndex)
        return {ok:false,reason:"calendar_verification_failed"};
      // The parallel day-rhythm branch owns the relationship effect and its
      // idempotency marker. Never fabricate a second relationship writer.
      let relationshipApplied=false;
      try{relationshipApplied=window.CivicationFriendMessages?.reconcilePopulationActivityRelationship?.(receipt.id)?.ok===true;}catch{}
      try{window.dispatchEvent(new Event("civi:inboxChanged"));}catch{}
      return {ok:true,completed:true,minutes:a.durationMinutes,receiptId:receipt.id,charged:false,relationshipApplied,relationshipPending:!relationshipApplied};
    },
    reconcilePopulationActivityRelationships() {
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return [];
      const reconcile=window.CivicationFriendMessages?.reconcilePopulationActivityRelationship;
      if(typeof reconcile!=="function")return [];
      return this.getPopulationActivityReceipts().map(receipt=>{
        try{return {receiptId:receipt.id,...reconcile(receipt.id)};}
        catch{return {receiptId:receipt.id,ok:false,reason:"relationship_unavailable"};}
      });
    },
    getPopulationActivityReceipts() {
      if(window.CIVICATION_POPULATION_INVITATIONS_ENABLED!==true)return [];
      const execution=window.CivicationPopulationActivityExecution,clock=window.CivicationCalendar?.getClock?.();
      if(!execution?.completedReceipt||!clock)return [];
      return Object.values(migrateOldInboxIfNeeded().meta.populationAppointments||{}).map(a=>execution.completedReceipt(a,clock)).filter(Boolean).map(r=>({...r}));
    },
    getInbox() {
      const store = migrateOldInboxIfNeeded();
      return dedupeActiveInboxItems((store.items || []).filter((m) => !m.deleted && !m.archived))
        .map((m) => ({
          status: m.status,
          read: !!m.read,
          resolved: !!m.resolved,
          resolvedAt: m.resolvedAt || null,
          enqueued_at: m.createdAt,
          event: m.event
        }));
    },
    getMail(mailId) {
      const store = migrateOldInboxIfNeeded();
      return (store.items || []).find((m) => m.id === mailId || m?.event?.id === mailId) || null;
    },
    hasReceived(mailKey) {
      const key = String(mailKey || "").trim();
      if (!key) return false;
      const store = migrateOldInboxIfNeeded();
      return (store.items || []).some((m) => m.key === key);
    },
    canDeliver(mailKey, options) {
      const key = String(mailKey || "").trim();
      const opts = options && typeof options === "object" ? options : {};
      const store = migrateOldInboxIfNeeded();
      ensureMeta(store);
      if (key && this.hasReceived(key)) return false;

      const guardType = String(opts.guardType || opts.type || "").trim();
      const weekKey = String(opts.weekKey || "").trim();
      const maxPending = Number(opts.maxPending || 0);

      if (maxPending > 0 && guardType) {
        const pending = (store.items || []).filter(function (m) {
          return m && !m.archived && !m.deleted && !m.resolved && m.status === "pending" && String(m.type || "") === guardType;
        }).length;
        if (pending >= maxPending) return false;
      }

      if (guardType && weekKey) {
        const stamp = store.meta.delivery.byWeek[guardType + "::" + weekKey];
        if (stamp) return false;
      }
      return true;
    },
    sendMail(mailOrEvent) {
      const event = mailOrEvent?.event || mailOrEvent;
      const key = String(event?.mail_key || event?.id || "").trim();
      const guardType = String(event?.mail_type || event?.type || "system");
      const guardWeek = String(event?.week_key || event?.calendar_week || "").trim();
      if (key && !this.canDeliver(key, { guardType, weekKey: guardWeek })) return { ok: false, reason: "duplicate_key" };
      // Tråd-vakt: så lenge en AKTIV mail med samme threadKey ligger i
      // innboksen, avvises nye instanser av samme case (re-send av samme id
      // er lov — det er en oppdatering, ikke et duplikat).
      const threadKey = threadKeyOf(mailOrEvent);
      if (threadKey) {
        const existingStore = migrateOldInboxIfNeeded();
        const eventId = String(event?.id || "").trim();
        const activeSameThread = (existingStore.items || []).find((m) =>
          isActiveThreadItem(m) &&
          threadKeyOf(m) === threadKey &&
          String(m?.event?.id || m?.id || "").trim() !== eventId
        );
        if (activeSameThread) {
          console.warn("[Civication mail dedupe] duplicate threadKey suppressed", threadKey, event?.id || event?.subject);
          return { ok: false, reason: "duplicate_thread", threadKey };
        }
      }
      const store = migrateOldInboxIfNeeded();
      const envelope = normalizeEnvelope(mailOrEvent);
      store.items = mergeByIdPreserveHistory(store.items || [], [envelope]);
      ensureMeta(store);
      if (envelope.key) store.meta.delivery.byKey[envelope.key] = envelope.createdAt;
      if (guardType) store.meta.delivery.byType[guardType] = envelope.createdAt;
      if (guardType && guardWeek) store.meta.delivery.byWeek[guardType + "::" + guardWeek] = envelope.createdAt;
      saveStore(store);
      if (isJobRelatedMail(envelope.event)) {
        window.CivicationState?.markJobMailUnread?.(envelope.id || envelope.event?.id);
      }
      return { ok: true, mail: envelope };
    },
    markRead(mailId) {
      const store = migrateOldInboxIfNeeded();
      const readIds = [mailId];
      store.items = (store.items || []).map((m) => {
        if (m.id !== mailId && m?.event?.id !== mailId) return m;
        readIds.push(m?.id, m?.event?.id, m?.key);
        return { ...m, read: true };
      });
      saveStore(store);
      markJobMailIdsRead(readIds);
    },
    markUnread(mailId) {
      const store = migrateOldInboxIfNeeded();
      store.items = (store.items || []).map((m) => m.id === mailId || m?.event?.id === mailId ? { ...m, read: false } : m);
      saveStore(store);
    },
    archiveMail(mailId) {
      const store = migrateOldInboxIfNeeded();
      store.items = (store.items || []).map((m) => m.id === mailId || m?.event?.id === mailId ? { ...m, archived: true } : m);
      saveStore(store);
    },
    // Used by the Life Story projection when employment changes: an
    // unanswerable envelope leaves the active inbox without being resolved.
    // Returning to the role can restore that *same* unanswered envelope.
    setArchived(mailId, archived) {
      const store = migrateOldInboxIfNeeded();
      let changed = false;
      store.items = (store.items || []).map(m => {
        if (m.id !== mailId && m?.event?.id !== mailId) return m;
        if (m.resolved || m.archived === !!archived) return m;
        changed = true;
        return { ...m, archived: !!archived };
      });
      if (changed) saveStore(store);
      return changed;
    },
    deleteMail(mailId) {
      const store = migrateOldInboxIfNeeded();
      store.items = (store.items || []).map((m) => m.id === mailId || m?.event?.id === mailId ? { ...m, deleted: true } : m);
      saveStore(store);
    },
    async answerMail(mailId, choiceId) {
      const mail = this.getMail(mailId);
      const eventId = mail?.event?.id || mailId;
      if (mail?.event?.source_type === "civication_population_invitation_review") {
        return {ok:false,reason:"population_review_response_required"};
      }
      // Wave-A is one Life Story scene with two presentation surfaces.
      // Do not send its choice through EventEngine's unrelated numeric
      // scoring logic; the canonical Life Story runner is the sole writer.
      if (mail?.event?.source_type === "lifestory_wave_a") {
        return window.CivicationWaveAInboxBridge?.answer?.(eventId, choiceId) ||
          { ok: false, reason: "wave_a_bridge_unavailable" };
      }
      const result = /** @type {{ ok?: unknown, dailyRuntimeAnswered?: unknown }} */ (window.HG_CiviEngine?.answer
        ? await window.HG_CiviEngine.answer(eventId, choiceId)
        : { ok: false, reason: "no_event_engine" });

      if (result?.ok !== false && result?.dailyRuntimeAnswered !== true) {
        markResolved(mailId, eventId, choiceId);
      }

      return result;
    },
    markResolved,
    suppressDuplicateMail,
    deriveThreadKey: threadKeyOf,
    replaceInbox(items) {
      const store = migrateOldInboxIfNeeded();
      store.items = mergeByIdPreserveHistory(store.items || [], Array.isArray(items) ? items : []);
      saveStore(store);
      return store.items;
    },
    migrateOldInboxIfNeeded
  };

  window.CivicationMailEngine = api;
})();
