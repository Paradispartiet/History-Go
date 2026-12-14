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

  function saveStore(store, options) {
    const opts = options && typeof options === "object" ? options : {};
    ensureMeta(store);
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


  function trimInbox(items) {
    if (items.length <= MAX_INBOX) return items.slice();
    // A compatibility sync can provide a full list of older, resolved
    // messages while a fresh actionable message exists only in this store.
    // Keep the open action instead of evicting it to preserve old history.
    const keep = new Set(items.filter(isActiveThreadItem).slice(0, MAX_INBOX));
    for (const item of items) {
      if (keep.size >= MAX_INBOX) break;
      keep.add(item);
    }
    return items.filter(item => keep.has(item));
  }

  function mergeByIdPreserveHistory(existingItems, incomingItems) {
    const existing = Array.isArray(existingItems) ? existingItems.slice() : [];
    const incoming = Array.isArray(incomingItems) ? incomingItems : [];
    if (!incoming.length) return trimInbox(existing);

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

    return trimInbox(ordered);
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
    // Resolve only the exact private invitation. No generic job answer,
    // thread suppression, relationship effect or elapsed time.
    recordWalkInvitationResponse(mailId, response) {
      const id = String(mailId || "").trim();
      const store = migrateOldInboxIfNeeded();
      const row = (store.items || []).find(m => m.id === id && m.event?.id === id);
      const ev = row?.event;
      const p = ev?.activityProposal;
      if (!row || row.deleted || row.archived || row.resolved
        || ev?.actionId !== "invite" || ev?.channel !== "private"
        || !["park_walk","park_training","park_art","restaurant_visit","library_shared_read","library_shared_study","cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal","home_visit"].includes(p?.kind) || p.status !== "proposed") return { ok:false, reason:"not_pending" };
      const duration=window.CivicationSpatialDayBridge?.socialActivityDefinition?.(p.kind)?.duration ?? (p.kind==="library_shared_read"?45:p.kind==="library_shared_study"?60:p.kind==="cinema_mongoland"?84:30);
      if(p.endMinute-p.startMinute!==duration)return {ok:false,reason:"invalid_time"};
      const kind = response?.kind;
      const incoming=p.direction==="incoming";
      const bridge = window.CivicationSpatialDayBridge;
      const starter=bridge?.isPlannedParkWalk?.(p)===true&&p.friendId===ev.friendId;
      if((p.starterWalk===true||p.historyRoutineId)&&!starter)return {ok:false,reason:"invalid_starter_walk"};
      const homeVisit=bridge?.isSaraHomeVisit?.(p)===true&&p.friendId===ev.friendId;
      if(p.kind==="home_visit"&&!homeVisit)return {ok:false,reason:"invalid_home_visit"};
      if(incoming&&(ev.source!=="civication_friend_initiative"||(!starter&&!homeVisit&&!bridge?.fixedCultureEvent?.(p.kind))
        ||(kind!=="expired"&&response.actor!=="player")))return {ok:false,reason:"player_response_required"};
      if(!incoming&&response?.actor==="player")return {ok:false,reason:"not_incoming"};
      if((starter||homeVisit||bridge?.fixedCultureEvent?.(p.kind))&&kind==="counterproposed")return {ok:false,reason:"fixed_programme"};
      if (!["accepted", "declined", "counterproposed", "expired"].includes(kind))
        return { ok:false, reason:"invalid_response" };
      const clock = window.CivicationCalendar?.getClock?.();
      if (!Number.isSafeInteger(clock?.dayIndex) || !Number.isInteger(clock.currentMinutes))
        return { ok:false, reason:"clock_unavailable" };
      const phaseAllowed = starter ? ["morning","forenoon","workday","lunch","afternoon"].includes(clock.phase)
        : bridge?.socialAppointmentPhaseAllowed?.(p.kind,p.phase,clock) ?? (clock.phase === p.phase);
      const expired = clock.dayIndex > p.dayIndex
        || (clock.dayIndex === p.dayIndex && (clock.currentMinutes >= p.startMinute || !phaseAllowed));
      const starterAccepted=starter&&bridge?.canAcceptStarterWalk?.(p,clock)===true;
      const future=starter?starterAccepted:!!bridge?.canPlanFutureCulture?.(p,clock);
      const futureDecline=incoming&&kind==="declined"&&(starter||!!bridge?.futureCultureTarget?.(p.kind,p.dayIndex,clock));
      if (kind === "expired" ? !expired : expired || (clock.dayIndex !== p.dayIndex&&!future&&!futureDecline))
        return { ok:false, reason:"stale" };
      if (kind === "accepted" || kind === "counterproposed") {
        const meeting = bridge?.socialAppointmentWindow?.(p.kind,p.phase,clock);
        const start = kind === "accepted" ? p.startMinute : response.startMinute;
        if (!Number.isInteger(start) || (!future&&(start <= clock.currentMinutes
          || !meeting || start < meeting.start || start + duration >= meeting.end)))
          return { ok:false, reason:"invalid_time" };
        if (kind === "accepted" && !(starter?starterAccepted:bridge?.canScheduleSocialWalk?.(p)===true))
          return {ok:false, reason:"schedule_conflict"};
        if (kind === "accepted" && store.items.some(other => {
          const q = other.event?.activityProposal;
          return other.id !== id && q?.status === "accepted" && q.dayIndex === p.dayIndex
            && q.startMinute < p.endMinute && p.startMinute < q.endMinute;
        })) return { ok:false, reason:"overlap" };
      }
      const seed = incoming?p.relationshipSeed:response.baseRelationshipLevel;
      const proposal = { ...p, status:kind, respondedAtDayIndex:clock.dayIndex, respondedAtMinute:clock.currentMinutes,
        ...(Number.isInteger(seed) && seed >= 0 && seed <= 5 ? {relationshipSeed:seed} : {}),
        ...(kind === "counterproposed" ? { counterStartMinute:response.startMinute, counterEndMinute:response.startMinute+duration } : {}) };
      const responseText = kind === "accepted" ? "Aktiviteten er avtalt."
        : kind === "declined" ? (incoming?"Du takket nei til invitasjonen.":response.reasonCode==="no_time_window"
          ? "Vennen har ikke nok ledig tid i denne fasen." : "Vennen takket nei.")
        : kind === "expired" ? "Tidspunktet passerte uten svar."
        : "Vennen foreslo et annet tidspunkt. Ingen ny avtale er bekreftet.";
      const next = { ...row, read:true, resolved:true, status:"resolved", resolvedAt:new Date().toISOString(),
        event:{ ...ev, status:kind, activityProposal:proposal, activityResponseText:responseText } };
      try {
        saveStore({ ...store, items:store.items.map(m => m.id === id ? next : m) });
      } catch { return { ok:false, reason:"storage" }; }
      return { ok:true, proposal, responseText };
    },
    // Player explicitly accepts or rejects a counterproposal. Keep the same
    // invitation record and do not spend time merely by agreeing.
    respondToWalkCounterproposal(mailId, accept) {
      if (typeof accept !== "boolean") return {ok:false,reason:"invalid_response"};
      const store = migrateOldInboxIfNeeded();
      const row = (store.items || []).find(m => m.id === mailId && m.event?.id === mailId);
      const p = row?.event?.activityProposal;
      if (!row || row.deleted || row.archived || p?.status !== "counterproposed"
        || !["park_walk","park_training","park_art","restaurant_visit","library_shared_read","library_shared_study","cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal","home_visit"].includes(p.kind) || !Number.isInteger(p.counterStartMinute)
        || p.counterEndMinute !== p.counterStartMinute + (window.CivicationSpatialDayBridge?.socialActivityDefinition?.(p.kind)?.duration ?? (p.kind==="library_shared_read"?45:p.kind==="library_shared_study"?60:p.kind==="cinema_mongoland"?84:30))) return {ok:false,reason:"not_pending"};
      const clock = window.CivicationCalendar?.getClock?.();
      if(window.CivicationSpatialDayBridge?.fixedCultureEvent?.(p.kind))return {ok:false,reason:"fixed_programme"};
      const candidate = {...p,startMinute:p.counterStartMinute,endMinute:p.counterEndMinute};
      const phaseAllowed = window.CivicationSpatialDayBridge?.socialAppointmentPhaseAllowed?.(p.kind,p.phase,clock) ?? (clock?.phase === p.phase);
      if (accept && (clock?.dayIndex !== p.dayIndex || !phaseAllowed
        || clock.currentMinutes >= candidate.startMinute
        || window.CivicationSpatialDayBridge?.canScheduleSocialWalk?.(candidate) !== true))
        return {ok:false,reason:"schedule_conflict"};
      if (accept && store.items.some(other => {
        const q = other.event?.activityProposal;
        return other.id !== mailId && q?.status === "accepted" && q.dayIndex === p.dayIndex
          && q.startMinute < candidate.endMinute && candidate.startMinute < q.endMinute;
      })) return {ok:false,reason:"overlap"};
      const proposal = {...(accept ? candidate : p),status:accept?"accepted":"declined"};
      const responseText = accept ? "Du godtok det nye tidspunktet." : "Du takket nei til det nye tidspunktet.";
      const next = {...row,event:{...row.event,status:proposal.status,activityProposal:proposal,activityResponseText:responseText}};
      try { saveStore({...store,items:store.items.map(m=>m.id===mailId?next:m)}); }
      catch { return {ok:false,reason:"storage"}; }
      return {ok:true,proposal,responseText};
    },
    // An unpaid restaurant proposal can be withdrawn without a refund,
    // time expenditure or relationship effect. A committed wallet receipt
    // wins even if its calendar projection is still being recovered.
    cancelDiningInvitation(mailId) {
      const store=migrateOldInboxIfNeeded();
      const row=(store.items||[]).find(m=>m.id===mailId&&m.event?.id===mailId);
      const p=row?.event?.activityProposal;
      if(!row||row.deleted||row.archived||p?.kind!=="restaurant_visit"
        ||!["proposed","counterproposed","accepted"].includes(p.status))
        return {ok:false,reason:"not_pending"};
      const clock=window.CivicationCalendar?.getClock?.();
      const phaseAllowed=window.CivicationSpatialDayBridge?.socialAppointmentPhaseAllowed?.(p.kind,p.phase,clock) ?? (clock?.phase===p.phase);
      if(clock?.dayIndex!==p.dayIndex||!phaseAllowed
        ||!Number.isInteger(clock.currentMinutes)
        ||clock.currentMinutes>(p.status==="counterproposed"?p.counterStartMinute:p.startMinute))
        return {ok:false,reason:"stale"};
      const paid=window.CivicationMealPlan?.getSettledDiningReceipts?.();
      if(!Array.isArray(paid))return {ok:false,reason:"payment_history_unavailable"};
      if(paid.some(r=>r.mailId===mailId)||clock.leisureHistory?.some(r=>r.mailId===mailId&&r.kind==="shared_dining"))
        return {ok:false,reason:"already_paid",responseText:"Betalingen er allerede registrert. Avtalen kan ikke avlyses som ubetalt."};
      const proposal={...p,status:"cancelled",cancelledAtMinute:clock.currentMinutes};
      const responseText="Du avlyste serveringsbesøket. Ingen penger ble trukket.";
      const next={...row,read:true,resolved:true,status:"resolved",resolvedAt:new Date().toISOString(),
        event:{...row.event,status:"cancelled",activityProposal:proposal,activityResponseText:responseText}};
      try{saveStore({...store,items:store.items.map(m=>m.id===mailId?next:m)});}catch{return {ok:false,reason:"storage"};}
      return {ok:true,proposal,responseText};
    },
    cancelCultureInvitation(mailId) {
      const store=migrateOldInboxIfNeeded(),row=(store.items||[]).find(m=>m.id===mailId&&m.event?.id===mailId);
      const p=row?.event?.activityProposal,bridge=window.CivicationSpatialDayBridge;
      if(!row||row.deleted||row.archived||!bridge?.canCancelCultureInvitation?.({...p,id:mailId}))
        return {ok:false,reason:"not_cancellable"};
      const clock=window.CivicationCalendar.getClock();
      const proposal={...p,status:"cancelled",cancelledAtDayIndex:clock.dayIndex,cancelledAtMinute:clock.currentMinutes};
      const responseText="Du avlyste avtalen. Ingen penger ble trukket.";
      const next={...row,read:true,resolved:true,status:"resolved",resolvedAt:new Date().toISOString(),
        event:{...row.event,status:"cancelled",activityProposal:proposal,activityResponseText:responseText}};
      try{saveStore({...store,items:store.items.map(m=>m.id===mailId?next:m)});}catch{return {ok:false,reason:"storage"};}
      return {ok:true,proposal,responseText};
    },
    getStarterWalkInvitations(){
      return (migrateOldInboxIfNeeded().items||[]).filter(row=>{
        const p=row.event?.activityProposal;
        return !row.deleted&&!row.archived&&p?.friendId===row.event?.friendId
          &&window.CivicationSpatialDayBridge?.isPlannedParkWalk?.(p)===true;
      }).map(row=>({id:row.id,friendName:row.event.friendName,...row.event.activityProposal}));
    },
    getFutureCultureInvitations(){
      const day=window.CivicationCalendar?.getClock?.()?.dayIndex;
      if(!Number.isSafeInteger(day))return [];
      return (migrateOldInboxIfNeeded().items||[]).filter(row=>{
        const p=row.event?.activityProposal;
        return !row.deleted&&!row.archived&&p?.dayIndex>day&&p.dayIndex<=day+14
          &&!!window.CivicationSpatialDayBridge?.futureCultureTarget?.(p.kind,p.dayIndex);
      }).map(row=>({id:row.id,friendId:row.event.friendId,friendName:row.event.friendName,...row.event.activityProposal}));
    },
    getWalkInvitations(dayIndex) {
      return (migrateOldInboxIfNeeded().items || []).filter(row =>
        !row.deleted && !row.archived && ["park_walk","park_training","park_art","restaurant_visit","library_shared_read","library_shared_study","cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal","home_visit"].includes(row.event?.activityProposal?.kind)
        && row.event.activityProposal.dayIndex === dayIndex
      ).map(row => ({ id:row.id, friendName:row.event.friendName,
        responseText:row.event.activityResponseText || "", ...row.event.activityProposal }));
    },
    getAcceptedWalkAppointments(dayIndex) {
      return (migrateOldInboxIfNeeded().items || []).filter(row =>
        ["park_walk","park_training","park_art","restaurant_visit","library_shared_read","library_shared_study","cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal","home_visit"].includes(row.event?.activityProposal?.kind)
        && row.event.activityProposal.status === "accepted"
        && (row.event.activityProposal.kind!=="home_visit" || (row.event.friendId===row.event.activityProposal.friendId
          && row.event.source==="civication_friend_initiative"))
        && ((row.event.activityProposal.kind!=="restaurant_visit"&&row.event.activityProposal.kind!=="home_visit"&&!row.event.activityProposal.starterWalk&&!row.event.activityProposal.historyRoutineId&&!window.CivicationSpatialDayBridge?.fixedCultureEvent?.(row.event.activityProposal.kind))||(!row.deleted&&!row.archived))
        && row.event.activityProposal.dayIndex === dayIndex
      ).map(row => ({ id:row.id, friendId:row.event.friendId, friendName:row.event.friendName, ...row.event.activityProposal }));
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
    isAnswerEngineReady(mailId) {
      const mail = this.getMail(mailId);
      if (mail?.event?.source_type === "lifestory_wave_a") {
        return typeof window.CivicationWaveAInboxBridge?.answer === "function";
      }
      return typeof window.HG_CiviEngine?.answer === "function";
    },
    async answerMail(mailId, choiceId) {
      const mail = this.getMail(mailId);
      const eventId = mail?.event?.id || mailId;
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
