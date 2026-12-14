// civicationFriendMessages.js
// Bro mellom Civication-vennehandlinger (profilkortet på bykartet) og spillets
// personlige meldinger / innkommende.
//
// Når spilleren bruker en sosial handling på en venn (Send melding / Inviter)
// skal handlingen bli synlig som en PERSONLIG melding i innkommende-systemet –
// aldri som jobbmail. Denne modulen lager en trygg, deterministisk action-modell
// for meldingen og registrerer den i det eksisterende meldingssystemet via en
// tydelig adapter.
//
// VIKTIG separasjon:
//   - Personlige vennehandlinger bruker ALLTID channel "private"/"personal".
//   - Vi setter aldri jobb-/karrierefelt (role_*, career_*, brand_*) på disse,
//     slik at de aldri kan havne i Jobbmail.
//   - Jobbmail og personlige meldinger forblir adskilte flyter.
//
// Ingen backend, ingen ekte multiplayer-synk – kun lokal, datadrevet spillflyt.
(function () {
  "use strict";

  if (window.CivicationFriendMessages) return;

  // Stabilt kildemerke for alle meldinger som kommer fra vennehandlinger.
  const SOURCE = "civication_friend_action";

  // Kildemerke for henvendelser som starter fra et sosialt sted (samme sted i
  // siste fase). Holdes adskilt fra vanlige vennehandlinger, men er fortsatt en
  // PERSONLIG melding (privat kanal, aldri jobbmail).
  const SOCIAL_ENCOUNTER_SOURCE = "civication_social_encounter";

  // Svarvalg mottakeren får på en sosial henvendelse (Mål 5).
  const RESPONSE_OPTIONS = ["reply", "ignore", "decline"];

  // Personlig/privat kanal. Brukes konsekvent slik at meldingene sorteres under
  // "Personlige meldinger" i innkommende, aldri under "Jobbmail".
  const PRIVATE_CHANNEL = "private";

  // Kildemerke for en NY personlig melding som oppstår når spilleren svarer på en
  // sosial henvendelse (followup / samtalestart). Egen kilde, fortsatt privat.
  const SOCIAL_RESPONSE_SOURCE = "civication_social_response";

  // Hvilke actionId-er som regnes som en sosial henvendelse (kan besvares).
  // Holdes eksplisitt smal: kun "approach" i dag. Jobbmail er ALDRI her.
  const SOCIAL_ACTIONS = ["approach"];

  // Norske labels for svarvalgene (fallback når motoren ikke er lastet).
  const SOCIAL_RESPONSE_LABEL = { reply: "Svar", ignore: "Ignorer", decline: "Avvis" };

  // Datadrevet konsekvensmodell pr. svarvalg. status/relationshipDelta/canFollowup
  // og brukervendt resultattekst – alt deterministisk, ingen tilfeldighet.
  //
  // Relasjonsmotoren (CivicationRelationshipEngine) er kilden til de fulle
  // dimensjonene (trust/familiarity/availability). Vi speiler dem her som rene
  // data slik at bridgen også fungerer i fallback uten motoren lastet.
  const SOCIAL_RESPONSE_CONSEQUENCE = {
    reply: {
      status: "replied",
      relationshipDelta: 1,
      trustDelta: 1,
      familiarityDelta: 1,
      availabilityModifier: "warmer",
      canFollowup: true,
      text: "Du svarer på henvendelsen. Samtalen kan fortsette."
    },
    ignore: {
      status: "ignored",
      relationshipDelta: 0,
      trustDelta: 0,
      familiarityDelta: 0,
      availabilityModifier: "unchanged",
      canFollowup: false,
      text: "Du ignorerer henvendelsen."
    },
    decline: {
      status: "declined",
      relationshipDelta: -1,
      trustDelta: -1,
      familiarityDelta: 0,
      availabilityModifier: "cooler",
      canFollowup: false,
      text: "Du avviser henvendelsen."
    }
  };

  // status -> kort, brukervendt resultatetikett i Personlige meldinger.
  const SOCIAL_RESPONSE_STATUS_LABEL = {
    pending_response: "Venter på svar",
    replied: "Besvart",
    ignored: "Ignorert",
    declined: "Avvist"
  };

  // Lokale, testbare lager for sosial relasjon + behandlede henvendelser.
  // Speiles til localStorage når tilgjengelig; ellers holdes alt i minne.
  const RELATIONSHIP_STORE_KEY = "civi.socialRelationships.v1";
  const RESPONSE_STORE_KEY = "civi.socialResponses.v1";

  // Semantisk fase -> brukervendt frase ("i fritidsfasen"). Deterministisk;
  // ingen klokke, ingen tilfeldighet.
  const PHASE_WORD = {
    morning: "morgenfasen",
    work: "arbeidsfasen",
    leisure: "fritidsfasen",
    evening: "kveldsfasen",
    reflection: "refleksjonsfasen"
  };

  const SNAPSHOT_PHASES = ["morning", "work", "leisure", "evening", "reflection"];

  // Enkel, lokal sekvensteller slik at hver registrerte melding får en unik id
  // selv om flere meldinger sendes til samme tråd i samme runde.
  let _seq = 0;
  function nextSeq() {
    _seq += 1;
    return _seq;
  }

  function norm(value) {
    return String(value == null ? "" : value).trim();
  }

  function obj(value) {
    return value && typeof value === "object" ? value : {};
  }

  // Første endelige tall blant argumentene, ellers null. Brukes for å lese et
  // valgfritt seed-relasjonsnivå fra kontekst/melding uten å kaste.
  function firstNumber() {
    for (let i = 0; i < arguments.length; i += 1) {
      const v = arguments[i];
      if (v == null || v === "") continue;
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
    return null;
  }

  // Normaliser til en gyldig semantisk fase. Faller trygt tilbake til "morning".
  function normalizePhase(phase) {
    const eng = window.CivicationFriendsEngine;
    if (eng && typeof eng.normalizeSnapshotPhase === "function") {
      return eng.normalizeSnapshotPhase(phase);
    }
    const p = norm(phase).toLowerCase();
    return SNAPSHOT_PHASES.includes(p) ? p : "morning";
  }

  function firstName(name) {
    const n = norm(name) || "vennen";
    return n.endsWith(" (simulert versjon)") ? n : (n.split(/\s+/)[0] || n);
  }

  function phaseInWords(phase) {
    return PHASE_WORD[normalizePhase(phase)] || "fasen";
  }

  // Stabil tråd-id pr. venn. Eksempel: friendId "friend_demo_01" ->
  // "friend_friend_demo_01". Samme venn gir alltid samme tråd.
  function resolvePrivateThreadForFriend(friendId) {
    const fid = norm(friendId);
    if (!fid) return "";
    return "friend_" + fid;
  }

  // Leser felles kontekst ut av et action-resultat. Tåler både hele resultatet
  // fra CivicationFriendsEngine.handleFriendAction ({ ok, action, model, ... })
  // og en rå action-modell. Trygt ved manglende/ufullstendig snapshot.
  function readActionContext(actionResult) {
    const ar = actionResult && typeof actionResult === "object" ? actionResult : {};
    const model = ar.model && typeof ar.model === "object" ? ar.model : ar;
    return {
      friendId: norm(model.friendId || ar.friendId),
      friendName: norm(model.friendName || model.name) || "vennen",
      phase: normalizePhase(model.phase || ar.phase),
      locationId: norm(model.locationId) || null,
      locationLabel: norm(model.locationLabel) || "",
      // Ekte stedskobling (CivicationSocialPlaceResolver) når den finnes.
      sourcePlaceId: norm(model.sourcePlaceId) || null,
      brandId: norm(model.brandId) || null,
      socialPlaceType: norm(model.socialPlaceType) || null,
      placeLabel: norm(model.placeLabel) || "",
      actionId: norm(model.action || model.actionId || ar.action).toLowerCase()
    };
  }

  // ---------------------------------------------------------------------------
  // Action-modeller (rene, deterministiske, testbare)
  // ---------------------------------------------------------------------------
  // Form per oppgaven: type/channel "private", source, actionId, friendId,
  // phase, threadId, title, body, status. locationId følger med for invite.

  // Send melding: forbereder en personlig meldingstråd med vennen.
  function createPrivateMessageFromFriendAction(actionResult) {
    const ctx = readActionContext(actionResult);
    const first = firstName(ctx.friendName);
    return {
      type: PRIVATE_CHANNEL,
      channel: PRIVATE_CHANNEL,
      source: SOURCE,
      actionId: "message",
      friendId: ctx.friendId,
      friendName: ctx.friendName,
      phase: ctx.phase,
      threadId: resolvePrivateThreadForFriend(ctx.friendId),
      title: "Melding til " + first,
      body: "Du starter en personlig melding til " + first + ".",
      status: "draft"
    };
  }

  // Inviter: lager en personlig invitasjon knyttet til aktiv fase (og sted når
  // det er relevant).
  function createInviteMessageFromFriendAction(actionResult) {
    const ctx = readActionContext(actionResult);
    const first = firstName(ctx.friendName);
    const placePart = ctx.locationLabel ? (" til " + ctx.locationLabel) : "";
    const message = {
      type: PRIVATE_CHANNEL,
      channel: PRIVATE_CHANNEL,
      source: SOURCE,
      actionId: "invite",
      friendId: ctx.friendId,
      friendName: ctx.friendName,
      phase: ctx.phase,
      threadId: resolvePrivateThreadForFriend(ctx.friendId),
      title: "Invitasjon til " + first,
      body: "Du inviterer " + first + placePart + " i " + phaseInWords(ctx.phase) + ".",
      status: "draft"
    };
    if (ctx.locationId) message.locationId = ctx.locationId;
    return message;
  }

  // A proposal is private correspondence, not a confirmed appointment.
  // The place UI revalidates arrival and the other person's phase snapshot.
  function createWalkInvitationFromAction(actionResult, proposal) {
    const ctx = readActionContext(actionResult);
    const p = obj(proposal);
    const definition=window.CivicationSpatialDayBridge?.socialActivityDefinition?.(p.kind);
    if (actionResult?.ok !== true || ctx.actionId !== "invite" || !ctx.friendId || !ctx.locationId
      || !definition || window.CivicationSpatialDayBridge?.canScheduleSocialWalk?.(p)!==true || !norm(p.placeId) || !norm(p.placeName)
      || !Number.isSafeInteger(p.dayIndex) || p.dayIndex < 1
      || !Number.isInteger(p.startMinute) || p.startMinute < 0
      || p.endMinute !== p.startMinute + definition.duration || p.endMinute >= 1440) return null;
    const calendar = window.CivicationCalendar;
    const clock = calendar?.getClock?.();
    const date = calendar?.getGameDate?.(p.dayIndex);
    const meeting = window.CivicationSpatialDayBridge?.socialAppointmentWindow?.(p.kind, p.phase, clock);
    const future=definition.eventId&&window.CivicationSpatialDayBridge?.canPlanFutureCulture?.(p,clock);
    if ((!future&&(clock?.dayIndex !== p.dayIndex || !meeting
      || !Number.isInteger(clock.currentMinutes) || p.startMinute <= clock.currentMinutes
      || p.startMinute < meeting.start || p.endMinute >= meeting.end))
      || !/^\d{4}-\d{2}-\d{2}$/.test(date || "")) return null;
    const label = n => String(Math.floor(n / 60)).padStart(2, "0") + "." + String(n % 60).padStart(2, "0");
    return {
      ...createInviteMessageFromFriendAction(actionResult),
      title: definition.label+" – forslag til "+firstName(ctx.friendName),
      body: (definition.eventId?"Vil du oppleve "+definition.label+" sammen, med hver vår billett":p.kind==="park_walk"?"Vil du gå en tur":p.kind==="park_training"?"Vil du trene rolig utendørs":p.kind==="restaurant_visit"?"Vil du ta en halvtime til et serveringsbesøk":p.kind==="library_shared_read"?"Vil du lese sammen":p.kind==="library_shared_study"?"Vil du fordype deg i et faglig tema sammen":"Vil du se på skulpturene og snakke om dem")+" ved " + norm(p.placeName) + " kl. " + label(p.startMinute)
        + (future?" den "+date+"?":" i dag?")+" Vi setter av "+definition.duration+" minutter. Gi beskjed om det passer.",
      status: "pending_response",
      sourcePlaceId: norm(p.placeId),
      activityProposal: { kind: p.kind, placeId: norm(p.placeId), placeName: norm(p.placeName),
        dayIndex: p.dayIndex, gameDate: date, phase: p.phase,
        startMinute: p.startMinute, endMinute: p.endMinute, durationMinutes: definition.duration,
        costNok: p.kind==="restaurant_visit"||definition.eventId?p.amountMinor/100:0, status: "proposed",
        ...(definition.eventId?{eventId:p.eventId,amountMinor:p.amountMinor}:{}),
        ...(p.kind==="restaurant_visit"?{diningRow:JSON.parse(JSON.stringify(p.diningRow)),
          restaurantId:p.restaurantId,dishName:p.dishName,amountMinor:p.amountMinor}:{}) }
    };
  }

  function registerWalkInvitation(actionResult, proposal) {
    const message = createWalkInvitationFromAction(actionResult, proposal);
    if (!message) return { ok: false, reason: "invalid_proposal" };
    const inbox = window.CivicationMailEngine?.getInbox?.();
    if (!Array.isArray(inbox)) return { ok: false, reason: "inbox_unavailable" };
    if (inbox.some(row => {
      const ev = row?.event || row;
      return ["park_walk","park_training","park_art","restaurant_visit","library_shared_read","library_shared_study","cinema_mongoland","culture_snofall","culture_arja","museum_munch","sport_jordal"].includes(ev?.activityProposal?.kind)
        && ev.activityProposal.dayIndex === message.activityProposal.dayIndex
        && ev.friendId === message.friendId;
    })) return { ok: false, reason: "already_proposed_today" };
    const reg = registerPrivateMessage(message);
    return { ok: reg.registered, event: reg.event, reason: reg.registered ? null : "registration_failed" };
  }

  async function maybeInviteToStarterWalk(clock,friends,bridge,engine,mail){
    const cal=window.CivicationCalendar;
    const offerPhases=["morning","forenoon","workday"];
    if(clock.dayIndex!==1)return null;
    const phase=cal?.getPhase?.();
    if(!phase)return {ok:false,reason:"clock_not_ready",created:0};
    if(!offerPhases.includes(phase))return null;
    const offer=bridge.starterWalkOffer?.(),friend=friends.find(f=>f.id===offer?.friendId);
    if(!offer||!friend)return null;
    const id=resolvePrivateThreadForFriend(friend.id)+"_walk_proposal_day_"+offer.dayIndex;
    if(mail.getMail(id))return {ok:true,created:0};
    // One known park needs only the existing curated CityMap entry and the
    // friend's phase snapshot, not the whole History Go place catalogue.
    const city=window.CivicationCityMap,resolver=window.CivicationSocialPlaceResolver;
    if(!city?.get||!resolver?.buildSocialPlaceFromPlace)return {ok:false,reason:"starter_place_not_ready",created:0};
    if(!city.get(offer.placeId))await city.load?.();
    const park=city.get(offer.placeId);
    if(!park||!bridge.socialActivityPlaceAllowed(offer.kind,offer.placeId))
      return {ok:false,reason:"starter_place_not_ready",created:0};
    const place=resolver.buildSocialPlaceFromPlace({id:offer.placeId,name:park.name||offer.placeName,
      category:"by",place_type:"park",lat:park.lat,lon:park.lon});
    if(place?.socialPlaceType!=="park_public_space")return {ok:false,reason:"starter_place_not_ready",created:0};
    const snapshots=await engine.loadSnapshots?.();
    const current=cal.getClock?.();
    if(current?.dayIndex!==clock.dayIndex||!offerPhases.includes(cal.getPhase?.()))return {ok:false,reason:"stale",created:0};
    if(!Array.isArray(snapshots))return {ok:false,reason:"model_not_ready",created:0};
    const snapshotPhase="leisure",locations=[place];
    const rows=engine.friendSnapshotRows([friend],snapshotPhase,snapshots,offer.dayIndex,{locations,socialPlaces:locations});
    const row=rows.find(r=>r.friend?.id===friend.id);
    const pref=friend.socialActivityPreferences?.park_walk;
    if(row?.presence?.locationId!==place.id||!engine.activeLocations(locations,offer.phase).some(l=>l.id===place.id)
      ||!engine.isOpenToContact(row?.presence)||row.presence?.state!==pref?.requiredState
      ||!pref?.availabilityWindows?.some(w=>w.phase===offer.phase&&w.fromMinute<=offer.startMinute&&w.toMinute>=offer.endMinute))
      return {ok:false,reason:"starter_presence_unavailable",created:0};
    const action=engine.handleFriendAction("invite",friend.id,{friend:row.friend,snapshot:row.presence,phase:snapshotPhase,locations});
    if(action?.ok!==true)return {ok:false,reason:"starter_presence_unavailable",created:0};
    const message=createInviteMessageFromFriendAction(action);
    if(!message||mail.getMail(id))return {ok:true,created:0};
    const reg=registerPrivateMessage({...message,source:"civication_friend_initiative",
      sourcePlaceId:offer.placeId,title:"Jonas foreslår en gåtur",
      body:"Hei! Jeg går en tur på St. Hanshaugen om to dager kl. fire. Vil du bli med? Vi kan møtes i parken.",
      status:"pending_response",activityProposal:{...offer,direction:"incoming",status:"proposed",relationshipSeed:friend.relationshipLevel}});
    return reg.registered?{ok:true,created:1,id:reg.event.id}:{ok:false,reason:"registration_failed",created:0};
  }

  function simulationApproachMailId(friendId, dayIndex) {
    return resolvePrivateThreadForFriend(friendId) + "_approach_day_" + dayIndex;
  }

  function hasSimulationApproach(friendId, dayIndex) {
    if (!norm(friendId).startsWith("hg-sim:") || !Number.isInteger(dayIndex)) return false;
    const id = simulationApproachMailId(friendId, dayIndex);
    const mail = window.CivicationMailEngine;
    return !!(getSocialResponseRecord(id) || mail?.getMail?.(id) ||
      mail?.getInbox?.()?.some(row => norm((row?.event || row)?.id) === id));
  }

  // Optional invitation from a simulated identity, not from a player account.
  // A stable one-off ID also covers decline, deletion and reopening the app.
  function historyWalkMailId(friendId) {
    return resolvePrivateThreadForFriend(friendId)+"_routine_walk_v1";
  }
  async function maybeInviteToHistoryWalk(clock,bridge,engine,mail){
    const binding=engine.historyWalkBinding;
    if (clock.dayIndex<3 || !binding || !engine.historyWalkPresence) return null;
    const friendId="hg-sim:"+binding.personId, id=historyWalkMailId(friendId);
    if (mail.getMail(id)) return null;
    const dayIndex=clock.dayIndex+1;
    const slot=await engine.historyWalkPresence(dayIndex);
    if (slot?.actor?.actor_id!==friendId || !engine.isOpenToContact(slot)) return null;
    const cal=window.CivicationCalendar, city=window.CivicationCityMap;
    if (!city?.get?.(slot.placeId)) await city?.load?.();
    if (cal?.getClock?.()?.dayIndex!==clock.dayIndex) return {ok:false,reason:"stale",created:0};
    if (mail.getMail(id)) return null;
    const p={kind:"park_walk",historyRoutineId:binding.routineId, direction:"incoming",
      friendId, initiatedAtDayIndex:clock.dayIndex, dayIndex, gameDate:slot.gameDate, phase:"afternoon",
      placeId:slot.placeId, placeName:binding.placeName, startMinute:slot.startMinute,
      endMinute:slot.endMinute, durationMinutes:30,costNok:0,status:"proposed",relationshipSeed:0};
    if (!bridge.canAcceptStarterWalk?.(p)) return {ok:false,reason:"routine_place_or_time_unavailable",created:0};
    const time=String(Math.floor(p.startMinute/60)).padStart(2,"0")+"."+String(p.startMinute%60).padStart(2,"0");
    const name=slot.person.name;
    const reg=registerPrivateMessage({
      ...createInviteMessageFromFriendAction({friendId,friendName:name,phase:"leisure",locationLabel:p.placeName}),
      source:"civication_friend_initiative",sourcePlaceId:p.placeId,title:name+" foreslår en gåtur",
      body:"Simulert History Go-person. I Civication går "+name+" en tur i "+p.placeName+
        " i morgen kl. "+time+". Vil du bli med? Dette er en spillhendelse, ikke biografi eller en ekte avtale.",
      status:"pending_response",activityProposal:p
    });
    return reg.registered?{ok:true,created:1,id:reg.event.id}:{ok:false,reason:"registration_failed",created:0};
  }

  // A single invitation follows an actually completed shared reading. No
  // fictitious calendar entry, and nothing is sent outside the game.
  const saraHomeVisitMailId=(friendId,dayIndex)=>resolvePrivateThreadForFriend(friendId)+"_home_visit_day_"+dayIndex;
  async function maybeInviteToSaraHome(clock,friends,bridge,engine,mail){
    const offer=bridge.saraHomeVisitOffer?.(clock);
    const friend=friends.find(f=>f.id===offer?.friendId);
    if(!offer||!friend)return null;
    const id=saraHomeVisitMailId(friend.id,offer.dayIndex);
    await engine.loadLocations?.();
    const current=window.CivicationCalendar?.getClock?.();
    if(!current||current.dayIndex!==clock.dayIndex||current.currentMinutes>=offer.startMinute)return null;
    if(mail.getMail(id))return null;
    if(!bridge.socialActivityPlaceAllowed(offer.kind,offer.placeId))
      return {ok:false,reason:"catalogue_not_ready",created:0};
    const reg=registerPrivateMessage({
      ...createInviteMessageFromFriendAction({friendId:friend.id,friendName:friend.name,
        phase:"evening",locationId:offer.placeId,locationLabel:offer.placeName}),
      source:"civication_friend_initiative",title:"Sara inviterer deg hjem",
      body:"Hei! Så hyggelig å lese sammen i går. Vil du komme innom på te hos meg på Frogner kl. åtte? Hilsen Sara",
      status:"pending_response",activityProposal:{...offer,status:"proposed",relationshipSeed:friend.relationshipLevel}
    });
    return reg.registered?{ok:true,created:1,id:reg.event.id}:{ok:false,reason:"registration_failed",created:0};
  }

  // Authored, date-bound initiatives. No invitation is a confirmed appointment.
  // The deterministic friend/day mail ID is shared with outgoing proposals,
  // so reopening the app or deleting a message cannot create another invitation.
  let initiativeInFlight=false;
  async function refreshFriendInitiatives(){
    if(initiativeInFlight)return {ok:false,reason:"in_flight",created:0};
    const bridge=window.CivicationSpatialDayBridge,engine=window.CivicationFriendsEngine,mail=window.CivicationMailEngine;
    const cal=window.CivicationCalendar,clock=cal?.getClock?.();
    // Planning a later date only needs the inbox, not today's work queue.
    if(!Number.isSafeInteger(clock?.dayIndex)||!bridge?.futureCultureTarget||!engine?.loadFriends
      ||!mail?.getMail||!Array.isArray(mail.getInbox?.()))
      return {ok:false,reason:"not_ready",created:0};
    initiativeInFlight=true;
    try{
      const friends=await engine.loadFriends();
      if(!Array.isArray(friends)||!friends.length)return {ok:false,reason:"friends_unavailable",created:0};
      const starter=await maybeInviteToStarterWalk(clock,friends,bridge,engine,mail);
      if(starter)return starter;
      const visit=await maybeInviteToSaraHome(clock,friends,bridge,engine,mail);
      if(visit)return visit;
      const candidates=[];
      for(const friend of friends){
        for(const [kind,pref] of Object.entries(friend.socialActivityPreferences||{})){
          const lead=pref?.initiativeLeadDays;
          if(!Number.isInteger(lead)||lead<1||lead>14||pref.response!=="accept")continue;
          const dayIndex=clock.dayIndex+lead,target=bridge.futureCultureTarget(kind,dayIndex,clock);
          if(!target)continue;
          const id=resolvePrivateThreadForFriend(friend.id)+"_walk_proposal_day_"+dayIndex;
          candidates.push({friend,kind,pref,dayIndex,target,id});
        }
      }
      candidates.sort((a,b)=>a.dayIndex-b.dayIndex||a.friend.id.localeCompare(b.friend.id)||a.kind.localeCompare(b.kind));
      // One initiative per day, including already declined/deleted ones.
      if(candidates.some(c=>mail.getMail(c.id)?.event?.activityProposal?.initiatedAtDayIndex===clock.dayIndex))
        return {ok:true,created:0};
      for(const c of candidates){
        if(mail.getMail(c.id))continue;
        const {friend,kind,pref,dayIndex,target}=c,ev=target.event;
        if(!bridge.socialActivityPlaceAllowed(kind,ev.placeId))return {ok:false,reason:"catalogue_not_ready",created:0};
        const model=await engine.getCityModel({activityKind:kind,activityPhase:target.phase,activityDayIndex:dayIndex});
        if(cal.getClock().dayIndex!==clock.dayIndex)return {ok:false,reason:"stale",created:0};
        const row=model?.friends?.find(r=>r.friend?.id===friend.id);
        const loc=model?.locations?.find(l=>l.sourcePlaceId===ev.placeId&&l.id===row?.presence?.locationId
          &&l.socialPlaceType===bridge.socialActivityDefinition(kind)?.socialPlaceType);
        const dated=model?.snapshots?.find(s=>s.friendId===friend.id)?.datedSnapshots?.[ev.date]?.[model.snapshotPhase];
        if(!model||model.dayIndex!==dayIndex||model.phase!==target.phase||!Array.isArray(model.snapshots)||!Array.isArray(model.locations))return {ok:false,reason:"model_not_ready",created:0};
        if(!loc&&dated?.locationId==="place:"+ev.placeId)return {ok:false,reason:"location_not_ready",created:0};
        if(!loc||dated?.locationId!==loc.id
          ||row.presence?.source!=="snapshot"||row.presence.visibleOnMap!==true||!engine.isOpenToContact(row.presence)
          ||row.presence.state!==pref.requiredState||!model.activeLocationIds?.includes(loc.id)
          ||!pref.availabilityWindows?.some(w=>w.phase===target.phase&&w.fromMinute<=ev.startMinute&&w.toMinute>=ev.startMinute+ev.duration))
          continue;
        if(window.CivicationRelationshipEngine?.shouldShowFriendAsSocialEncounter?.(friend.id,model.snapshotPhase,loc.id,getSocialRelationship(friend.id))===false)continue;
        if(mail.getMail(c.id))continue;
        const p={kind,eventId:ev.id,placeId:ev.placeId,placeName:loc.label||ev.venue,dayIndex,phase:target.phase,
          startMinute:ev.startMinute,endMinute:ev.startMinute+ev.duration,amountMinor:ev.priceMinor};
        const action=engine.handleFriendAction("invite",friend.id,{friend:row.friend,snapshot:row.presence,phase:model.snapshotPhase,locations:model.locations});
        const message=createWalkInvitationFromAction(action,p);
        if(!message)continue;
        message.source="civication_friend_initiative";
        message.title=firstName(friend.name)+" inviterer deg: "+ev.title;
        message.body="Hei! Har du lyst til å bli med på "+ev.title+" på "+ev.venue+" den "+ev.date+
          " kl. "+String(Math.floor(ev.startMinute/60)).padStart(2,"0")+"."+String(ev.startMinute%60).padStart(2,"0")+
          "? Egen spillbillett koster "+ev.priceMinor/100+" kr. Hilsen "+firstName(friend.name)+".";
        const result=registerPrivateMessage({
          ...message,
          activityProposal:{...message.activityProposal,direction:"incoming",initiatedAtDayIndex:clock.dayIndex,
            relationshipSeed:friend.relationshipLevel}
        });
        if(result.registered)return {ok:true,created:1,id:result.event.id};
        return {ok:false,reason:"registration_failed",created:0};
      }
      return await maybeInviteToHistoryWalk(clock,bridge,engine,mail)||{ok:true,created:0};
    }catch{return {ok:false,reason:"unavailable",created:0};}
    finally{initiativeInFlight=false;}
  }
  function expireFriendInitiatives(){
    const clock=window.CivicationCalendar?.getClock?.(),mail=window.CivicationMailEngine,bridge=window.CivicationSpatialDayBridge;
    if(!Number.isSafeInteger(clock?.dayIndex)||!Number.isInteger(clock.currentMinutes)||!mail?.recordWalkInvitationResponse)return 0;
    const inbox=mail.getInbox?.();
    if(!Array.isArray(inbox))return 0;
    let expired=0;
    for(const row of inbox){
      const ev=row.event,p=ev?.activityProposal;
      const starter=bridge?.isPlannedParkWalk?.(p)===true;
      if(p?.direction!=="incoming"||p.status!=="proposed"||(!starter&&!bridge?.isSaraHomeVisit?.(p)&&!bridge?.fixedCultureEvent?.(p.kind)))continue;
      if(p.dayIndex<clock.dayIndex||(p.dayIndex===clock.dayIndex&&(clock.currentMinutes>=p.startMinute
        ||(starter?["dinner","evening","day_end"].includes(clock.phase):!bridge.socialAppointmentPhaseAllowed(p.kind,p.phase,clock))))){
        if(mail.recordWalkInvitationResponse(ev.id,{kind:"expired"}).ok)expired++;
      }
    }
    return expired;
  }
  function respondToFriendInitiative(mailId,accept){
    if(typeof accept!=="boolean")return {ok:false,reason:"invalid_response"};
    const mail=window.CivicationMailEngine,p=mail?.getMail?.(mailId)?.event?.activityProposal;
    if(p?.direction!=="incoming"||p.status!=="proposed")return {ok:false,reason:"not_pending"};
    return mail.recordWalkInvitationResponse(mailId,{kind:accept?"accepted":"declined",actor:"player"});
  }

  // Fictional character policy, not an inference about a real person's
  // calendar. Never fabricate a reply from an unavailable phase snapshot.
  async function simulateWalkInvitationResponse(mailId) {
    const mail = window.CivicationMailEngine;
    const ev = mail?.getMail?.(mailId)?.event;
    const p = ev?.activityProposal;
    const calendar = window.CivicationCalendar;
    const before = calendar?.getClock?.();
    const definition=window.CivicationSpatialDayBridge?.socialActivityDefinition?.(p?.kind);
    if(p?.direction==="incoming")return {ok:false,reason:"player_response_required"};
    if (!definition || p.status !== "proposed" || p.endMinute-p.startMinute!==definition.duration)
      return {ok:false, reason:"not_pending"};
    const bridge = window.CivicationSpatialDayBridge;
    if (before?.dayIndex > p.dayIndex || (before?.dayIndex === p.dayIndex
      && (before.currentMinutes >= p.startMinute || !bridge.socialAppointmentPhaseAllowed(p.kind, p.phase, before))))
      return mail.recordWalkInvitationResponse(mailId, {kind:"expired"});
    const future=definition.eventId&&bridge.canPlanFutureCulture?.(p,before);
    if (before?.dayIndex !== p.dayIndex&&!future) return {ok:false, reason:"not_current_day"};
    const engine = window.CivicationFriendsEngine;
    const model = await engine?.getCityModel?.(p.kind === "restaurant_visit" ? { diningPhase: p.phase } : definition.eventId ? {activityKind:p.kind,activityPhase:p.phase,...(future?{activityDayIndex:p.dayIndex}:{})} : undefined);
    const clock = calendar?.getClock?.();
    if (!model || model.dayIndex !== p.dayIndex || model.phase !== p.phase
      || clock?.dayIndex !== before.dayIndex || clock.phase !== before.phase
      || clock.currentMinutes !== before.currentMinutes) return {ok:false, reason:"stale"};
    const row = model.friends?.find(r => r.friend?.id === ev.friendId);
    const loc = model.locations?.find(l => l.id === ev.locationId && l.sourcePlaceId === p.placeId
      && l.socialPlaceType === definition.socialPlaceType);
    const preference = row?.friend?.socialActivityPreferences?.[p.kind];
    const dateSpecific=model.snapshots?.find(s=>s.friendId===ev.friendId)?.datedSnapshots?.[p.gameDate]?.[model.snapshotPhase];
    if ((future&&(!dateSpecific||dateSpecific.locationId!==ev.locationId))||!loc || !model.activeLocationIds?.includes(loc.id) || !preference
      || row.presence?.source !== "snapshot" || row.presence.locationId !== loc.id
      || row.presence.visibleOnMap !== true || !engine.isOpenToContact(row.presence)
      || row.presence.state !== preference.requiredState)
      return {ok:false, reason:"no_simulated_response"};
    const relationship = getSocialRelationship(ev.friendId);
    if (window.CivicationRelationshipEngine?.shouldShowFriendAsSocialEncounter?.(ev.friendId,model.snapshotPhase,loc.id,relationship)===false)
      return {ok:false,reason:"no_simulated_response"};
    if (preference.response === "decline") return mail.recordWalkInvitationResponse(mailId,{kind:"declined"});
    if (!["accept","counter"].includes(preference.response)) return {ok:false,reason:"no_simulated_response"};
    const windows = (Array.isArray(preference.availabilityWindows)?preference.availabilityWindows:[])
      .filter(w=>w.phase===p.phase && Number.isInteger(w.fromMinute) && Number.isInteger(w.toMinute)
        && w.fromMinute>=0 && w.toMinute<1440 && w.toMinute-w.fromMinute>=definition.duration)
      .sort((a,b)=>a.fromMinute-b.fromMinute);
    if (!windows.length) return {ok:false,reason:"no_simulated_response"};
    const offset = preference.response==="counter" && [15,30].includes(preference.counterOffsetMinutes)
      ? preference.counterOffsetMinutes : 0;
    const meeting = bridge.socialAppointmentWindow(p.kind, p.phase, clock);
    if (!meeting&&!future) return {ok:false,reason:"clock_unavailable"};
    if(definition.eventId){
      const fits=preference.response==="accept"&&windows.some(w=>w.fromMinute<=p.startMinute&&w.toMinute>=p.endMinute)&&(future||p.endMinute<meeting.end);
      return mail.recordWalkInvitationResponse(mailId,fits?{kind:"accepted",baseRelationshipLevel:row.friend.relationshipLevel}:{kind:"declined",reasonCode:"no_time_window"});
    }
    for (const w of windows) {
      const start = Math.ceil(Math.max(p.startMinute+offset,w.fromMinute,clock.currentMinutes+1,meeting.start)/15)*15;
      if (start+definition.duration>w.toMinute || start+definition.duration>=meeting.end) continue;
      return mail.recordWalkInvitationResponse(mailId,start===p.startMinute
        ? {kind:"accepted",baseRelationshipLevel:row.friend.relationshipLevel}
        : {kind:"counterproposed",startMinute:start,baseRelationshipLevel:row.friend.relationshipLevel});
    }
    return mail.recordWalkInvitationResponse(mailId,{kind:"declined",reasonCode:"no_time_window"});
  }

  // Henvend deg: lager en personlig HENVENDELSE fra et sosialt sted (samme sted
  // i siste fase). Egen kilde (civication_social_encounter), status
  // "pending_response" og svarvalg reply/ignore/decline (Mål 4/5). Fortsatt en
  // personlig melding (privat kanal) – aldri jobb-/karrierefelt.
  function createApproachMessageFromEncounter(actionResult) {
    const ctx = readActionContext(actionResult);
    const first = firstName(ctx.friendName);
    const placeLabel = ctx.locationLabel || ctx.locationId || "stedet";
    const message = {
      type: PRIVATE_CHANNEL,
      channel: PRIVATE_CHANNEL,
      source: SOCIAL_ENCOUNTER_SOURCE,
      actionId: "approach",
      friendId: ctx.friendId,
      friendName: ctx.friendName,
      phase: ctx.phase,
      threadId: resolvePrivateThreadForFriend(ctx.friendId),
      title: "Henvendelse til " + first,
      body: "Du henvender deg til " + first + " på " + placeLabel +
        " i " + phaseInWords(ctx.phase) + ".",
      status: "pending_response",
      responseOptions: RESPONSE_OPTIONS.slice()
    };
    if (ctx.locationId) message.locationId = ctx.locationId;
    // Ekte stedskobling følger med henvendelsen (samtale + relasjon kan bruke den).
    if (ctx.sourcePlaceId) message.sourcePlaceId = ctx.sourcePlaceId;
    if (ctx.brandId) message.brandId = ctx.brandId;
    if (ctx.socialPlaceType) message.socialPlaceType = ctx.socialPlaceType;
    if (ctx.placeLabel) message.placeLabel = ctx.placeLabel;
    return message;
  }

  // Mål 5: modell for mottakerens svarvalg på en henvendelse. Bruker motorens
  // label-hjelper når den finnes, ellers trygg lokal fallback.
  function buildEncounterResponseModel(messageOrEvent) {
    const m = messageOrEvent && typeof messageOrEvent === "object" ? messageOrEvent : {};
    const opts = Array.isArray(m.responseOptions) && m.responseOptions.length
      ? m.responseOptions
      : RESPONSE_OPTIONS.slice();
    const eng = window.CivicationFriendsEngine;
    const fallbackLabels = { reply: "Svar", ignore: "Ignorer", decline: "Avvis" };
    const labelFor = (o) => {
      if (eng && typeof eng.getResponseOptionLabel === "function") {
        const lbl = eng.getResponseOptionLabel(o);
        if (lbl) return lbl;
      }
      return fallbackLabels[norm(o).toLowerCase()] || "";
    };
    return {
      friendId: norm(m.friendId),
      threadId: norm(m.threadId) || resolvePrivateThreadForFriend(m.friendId),
      status: norm(m.status) || "pending_response",
      options: opts.map((o) => ({ id: norm(o).toLowerCase(), label: labelFor(o) }))
    };
  }

  // ---------------------------------------------------------------------------
  // Adapter mot eksisterende meldingssystem
  // ---------------------------------------------------------------------------
  // Mapper en personlig vennemeldings-modell til konvolutten som
  // CivicationMailEngine forstår, og merker den eksplisitt som privat/personlig
  // (channel "private" + mail_class "private_message"). Da sorteres den under
  // "Personlige meldinger" i innkommende, og isJobRelatedMail/getMessageChannel
  // returnerer aldri "job" for den.
  //
  // TODO: Når innkommende får et fullverdig trådbasert privat meldingslager kan
  // denne adapteren peke dit i stedet. Inntil da gjenbruker vi mail-engine slik
  // at jobbmail og private meldinger holdes adskilt via channel/mail_class.
  function toMailEvent(message) {
    const m = message && typeof message === "object" ? message : {};
    const threadId = norm(m.threadId) || resolvePrivateThreadForFriend(m.friendId);
    const actionId = norm(m.actionId) || "message";
    const id = m.activityProposal?.historyRoutineId ? historyWalkMailId(m.friendId)
      : m.activityProposal?.kind==="home_visit" ? saraHomeVisitMailId(m.friendId,m.activityProposal.dayIndex)
      : m.activityProposal ? threadId + "_walk_proposal_day_" + m.activityProposal.dayIndex
      : actionId === "approach" && Number.isInteger(m.simulationDayIndex) && norm(m.friendId).startsWith("hg-sim:")
        ? simulationApproachMailId(m.friendId, m.simulationDayIndex)
        : threadId + "_" + actionId + "_" + nextSeq();
    const event = {
      id: id,
      mail_key: id,
      // Eksplisitt privat/personlig – aldri jobb.
      type: PRIVATE_CHANNEL,
      mail_type: PRIVATE_CHANNEL,
      channel: PRIVATE_CHANNEL,
      mail_class: "private_message",
      // Behold kilden (vennehandling vs. sosial henvendelse), default vennehandling.
      source: norm(m.source) || SOURCE,
      ...(m.activityProposal?.direction==="incoming"?{from:norm(m.friendName)}:{}),
      // Brukervendt innhold.
      subject: norm(m.title) || "Personlig melding",
      summary: norm(m.body),
      // Sporbar kontekst for personlige meldinger.
      friendId: norm(m.friendId),
      friendName: norm(m.friendName),
      phase: normalizePhase(m.phase),
      actionId: actionId,
      threadId: threadId,
      locationId: norm(m.locationId) || null,
      status: norm(m.status) || "draft",
      ...(Array.isArray(m.responseOptions) && m.responseOptions.length ? { responseOptions:m.responseOptions.slice() } : {}),
      ...(norm(m.sourcePlaceId) ? {sourcePlaceId:norm(m.sourcePlaceId)} : {}),
      ...(norm(m.brandId) ? {brandId:norm(m.brandId)} : {}),
      ...(norm(m.socialPlaceType) ? {socialPlaceType:norm(m.socialPlaceType)} : {}),
      ...(norm(m.placeLabel) ? {placeLabel:norm(m.placeLabel)} : {}),
      ...(m.activityProposal ? {activityProposal:{...m.activityProposal}} : {})
    };
    return event;
  }

  // Registrerer meldingen i innkommende via mail-engine når den er tilgjengelig.
  // Trygg lokal fallback (ingen kast) når engine ikke er lastet (test/headless).
  function registerPrivateMessage(message) {
    const event = toMailEvent(message);
    const mailEngine = window.CivicationMailEngine;
    if (mailEngine && typeof mailEngine.sendMail === "function") {
      try {
        const res = mailEngine.sendMail({ event: event });
        return { registered: !!(res && res.ok), mail: (res && res.mail) || null, event: event };
      } catch (_e) {
        return { registered: false, mail: null, event: event };
      }
    }
    return { registered: false, mail: null, event: event };
  }

  // Stabil event-hook: be UI-laget åpne den personlige meldingstråden med vennen.
  // Beholder bakoverkompatible felt (friendId/friendName/phase/status) i tillegg
  // til ny trådkontekst (threadId/channel/message).
  function dispatchPrivateMessageOpen(friendId, messageContext) {
    const msg = messageContext && typeof messageContext === "object" ? messageContext : {};
    const detail = {
      friendId: norm(friendId),
      friendName: norm(msg.friendName),
      phase: normalizePhase(msg.phase),
      threadId: resolvePrivateThreadForFriend(friendId),
      channel: PRIVATE_CHANNEL,
      status: norm(msg.status) || "draft",
      source: "civicationFriendMessages",
      message: messageContext || null
    };
    try {
      if (typeof window.dispatchEvent === "function" && typeof window.CustomEvent === "function") {
        window.dispatchEvent(new window.CustomEvent("civi:openPrivateMessage", { detail: detail }));
      }
    } catch (_e) {
      // Stille – event-hook er bekvemmelighet, ikke en hard avhengighet.
    }
    return detail;
  }

  // ---------------------------------------------------------------------------
  // Hoved-bro
  // ---------------------------------------------------------------------------
  // Tar et action-resultat (eller en modell) fra en vennehandling og kobler de
  // sosiale handlingene Send melding / Inviter til personlige meldinger:
  //   - bygger riktig personlig action-modell,
  //   - registrerer den i innkommende (privat kanal, aldri jobbmail),
  //   - åpner/forbereder tråden (kun Send melding),
  //   - returnerer en brukervendt feedback-tekst til kartlaget.
  function handleCivicationFriendMessageAction(actionResult) {
    // Respekter et eksplisitt feilresultat fra action-routeren (f.eks. ukjent
    // venn / ukjent handling) – da lager vi ingen personlig melding.
    if (actionResult && typeof actionResult === "object" && actionResult.ok === false) {
      const failedAction = norm(actionResult.action).toLowerCase();
      return {
        ok: false,
        reason: norm(actionResult.reason) || "action_not_ok",
        actionId: failedAction,
        channel: PRIVATE_CHANNEL
      };
    }

    const ctx = readActionContext(actionResult);
    const actionId = ctx.actionId;

    if (actionId !== "message" && actionId !== "invite" && actionId !== "approach") {
      return { ok: false, reason: "not_a_message_action", actionId: actionId, channel: PRIVATE_CHANNEL };
    }
    if (!ctx.friendId) {
      return { ok: false, reason: "missing_friend", actionId: actionId, channel: PRIVATE_CHANNEL };
    }

    const simulationDayIndex = actionResult?.model?.simulationDayIndex;
    if (ctx.friendId.startsWith("hg-sim:")) {
      const expected = window.CivicationFriendsEngine?.handleFriendAction?.("approach", ctx.friendId, {phase: ctx.phase});
      if (actionId !== "approach" || !expected?.ok || expected.model?.simulationDayIndex !== simulationDayIndex ||
          expected.model?.friendName !== ctx.friendName || expected.model?.locationId !== ctx.locationId) {
        return { ok: false, reason: "simulation_contact_unavailable", channel: PRIVATE_CHANNEL };
      }
      const inbox = window.CivicationMailEngine?.getInbox?.();
      if (!Array.isArray(inbox)) return {ok:false, reason:"simulation_inbox_unavailable", channel:PRIVATE_CHANNEL};
      if (hasSimulationApproach(ctx.friendId, simulationDayIndex)) {
        return {ok:false, reason:"simulation_contact_already_registered", channel:PRIVATE_CHANNEL};
      }
    }
    let message;
    if (actionId === "approach") message = createApproachMessageFromEncounter(actionResult);
    else if (actionId === "invite") message = createInviteMessageFromFriendAction(actionResult);
    else message = createPrivateMessageFromFriendAction(actionResult);

    if (ctx.friendId.startsWith("hg-sim:")) message.simulationDayIndex = simulationDayIndex;
    // Reopening an unsent draft is not another message. Keep the same
    // private row and thread, even after a reload or a phase change.
    const inbox = actionId === "message" ? window.CivicationMailEngine?.getInbox?.() : null;
    const openDraft = Array.isArray(inbox) && inbox.find(item => {
      const event = item?.event || item;
      return !item?.archived && !item?.resolved && !["archived", "resolved"].includes(item?.status)
        && event?.source === SOURCE && event?.actionId === "message" && event?.status === "draft"
        && event?.friendId === ctx.friendId && event?.threadId === message.threadId;
    });
    const reg = openDraft
      ? { registered: true, event: openDraft.event || openDraft }
      : registerPrivateMessage(message);

    // Send melding åpner/forbereder tråden; Inviter/Henvend deg legges i innkommende.
    if (actionId === "message") {
      dispatchPrivateMessageOpen(message.friendId, message);
    }

    const first = firstName(ctx.friendName);
    let feedbackText;
    if (actionId === "message") {
      feedbackText = reg.registered
        ? "Meldingsutkastet til " + first + " ligger i Innkommende. Ingen melding er sendt."
        : "Meldingsutkastet kunne ikke lagres. Ingen melding er sendt.";
    } else if (actionId === "approach") {
      const place = ctx.locationLabel || ctx.locationId || "stedet";
      feedbackText = "Du henvender deg til " + first + " på " + place + " i " + phaseInWords(ctx.phase) + ". Henvendelsen er lagt i Personlige meldinger.";
    } else {
      feedbackText = "Invitasjon til " + first + " er lagt i Personlige meldinger.";
    }

    return {
      ok: true,
      channel: PRIVATE_CHANNEL,
      actionId: actionId,
      friendId: message.friendId,
      threadId: message.threadId,
      message: message,
      mailEvent: reg.event,
      registered: reg.registered,
      // Svarvalg-modell følger med for henvendelser (Mål 5).
      responseModel: actionId === "approach" ? buildEncounterResponseModel(message) : null,
      feedbackText: feedbackText
    };
  }

  // ---------------------------------------------------------------------------
  // Sosial svarsløyfe (Svar / Ignorer / Avvis) – datadrevet, testbar
  // ---------------------------------------------------------------------------
  // Når en sosial henvendelse (actionId "approach", privat kanal,
  // mail_class "private_message") ligger i Personlige meldinger, kan spilleren
  // svare. Valget lagres som en sosial respons og gir tydelig konsekvens:
  //   reply   -> status "replied",  relationshipDelta +1, kan starte samtale
  //   ignore  -> status "ignored",  relationshipDelta  0, ingen ny samtale
  //   decline -> status "declined", relationshipDelta -1, ingen ny samtale
  //
  // SEPARASJON: denne flyten behandler ALDRI jobbmail. Resultatet er alltid
  // privat/personlig (channel "private", mail_class "private_message") og får
  // aldri job/work/career-felt. Alt er deterministisk og lokalt (ingen backend).

  // Normaliser et svarvalg til en gyldig id, ellers "" (ugyldig/manglende).
  function normalizeResponseId(responseId) {
    const r = norm(responseId).toLowerCase();
    return RESPONSE_OPTIONS.includes(r) ? r : "";
  }

  // Svarvalg -> norsk knappetekst ("Svar"/"Ignorer"/"Avvis"). Bruker motorens
  // label-hjelper når den finnes, ellers trygg lokal fallback.
  function getSocialResponseLabel(responseId) {
    const r = normalizeResponseId(responseId);
    if (!r) return "";
    const eng = window.CivicationFriendsEngine;
    if (eng && typeof eng.getResponseOptionLabel === "function") {
      const lbl = eng.getResponseOptionLabel(r);
      if (lbl) return lbl;
    }
    return SOCIAL_RESPONSE_LABEL[r] || "";
  }

  // status -> kort resultatetikett ("Besvart"/"Ignorert"/"Avvist").
  function getSocialResponseStatusLabel(status) {
    return SOCIAL_RESPONSE_STATUS_LABEL[norm(status).toLowerCase()] || "";
  }

  // Brukervendt resultattekst for et svar (fra responseId, ev. fra status).
  function getSocialResponseResultText(responseResult) {
    const rr = obj(responseResult);
    const rid = normalizeResponseId(rr.responseId);
    if (rid) return SOCIAL_RESPONSE_CONSEQUENCE[rid].text;
    const byStatus = { replied: "reply", ignored: "ignore", declined: "decline" }[norm(rr.status).toLowerCase()];
    return byStatus ? SOCIAL_RESPONSE_CONSEQUENCE[byStatus].text : "";
  }

  // Har meldingen noen jobb-/arbeids-/karrierefelt? Hard separasjonsvakt slik at
  // jobbmail aldri kan behandles av den sosiale svarsløyfen.
  function hasJobFields(message) {
    const m = obj(message);
    const jobKeys = [
      "career_id", "role_key", "role_id", "role_scope", "brand_id", "brand_name",
      "task_domain", "career_outcome_meta", "role_content_meta", "mail_plan_meta",
      "brand_progression_meta"
    ];
    if (jobKeys.some((k) => norm(m[k]))) return true;
    const ch = norm(m.channel || m.messageChannel).toLowerCase();
    if (ch === "job" || ch === "jobmail") return true;
    const mc = norm(m.mail_class).toLowerCase();
    if (mc === "job_message" || mc === "career_outcome" || mc === "daily_workday" ||
        mc === "opportunity_blocked" || mc === "job_milestone") return true;
    // Siste vakt: la channel-klassifiseringen bekrefte at dette ikke er jobbmail.
    const channels = window.CivicationEventChannels;
    if (channels && typeof channels.isJobMail === "function") {
      try { if (channels.isJobMail(m)) return true; } catch (_e) { /* trygt videre */ }
    }
    return false;
  }

  // Les felles kontekst ut av en henvendelses-melding. Tåler både mail-eventet
  // (fra innkommende, med id/mail_class) og en rå approach-modell.
  function readResponseMessageContext(message) {
    const m = obj(message);
    return {
      messageId: norm(m.id || m.mail_key),
      friendId: norm(m.friendId),
      friendName: norm(m.friendName) || "vennen",
      phase: normalizePhase(m.phase),
      locationId: norm(m.locationId) || null,
      // Ekte stedskobling (CivicationSocialPlaceResolver) når den finnes.
      sourcePlaceId: norm(m.sourcePlaceId) || null,
      brandId: norm(m.brandId) || null,
      socialPlaceType: norm(m.socialPlaceType) || null,
      placeLabel: norm(m.placeLabel) || null,
      threadId: norm(m.threadId) || resolvePrivateThreadForFriend(m.friendId),
      actionId: norm(m.actionId || m.action).toLowerCase() || "approach",
      channel: norm(m.channel || m.type || m.mail_type).toLowerCase(),
      mailClass: norm(m.mail_class).toLowerCase(),
      source: norm(m.source).toLowerCase(),
      status: norm(m.status).toLowerCase()
    };
  }

  // Validerer at meldingen er en sosial henvendelse som KAN besvares. Returnerer
  // { ok, reason }. Avviser jobbmail, feil kanal/mail_class og ikke-sosiale
  // handlinger trygt (ingen kast).
  function validateSocialEncounterMessage(message) {
    const m = obj(message);
    if (!message || typeof message !== "object" || Array.isArray(message) || Object.keys(m).length === 0) {
      return { ok: false, reason: "missing_message" };
    }
    // Jobbmail kan ALDRI behandles av den sosiale svarsløyfen.
    if (hasJobFields(m)) return { ok: false, reason: "job_mail_not_allowed" };
    const ctx = readResponseMessageContext(m);
    if (ctx.channel !== "private" && ctx.channel !== "personal") {
      return { ok: false, reason: "not_private_channel" };
    }
    if (ctx.mailClass && ctx.mailClass !== "private_message") {
      return { ok: false, reason: "not_private_message" };
    }
    const isSocialAction = SOCIAL_ACTIONS.includes(ctx.actionId);
    const isSocialSource = ctx.source === SOCIAL_ENCOUNTER_SOURCE;
    if (!isSocialAction && !isSocialSource) {
      return { ok: false, reason: "not_social_action" };
    }
    return { ok: true, reason: "" };
  }

  // Er meldingen en besvarbar sosial henvendelse? (boolsk bekvemmelighet).
  function isSocialEncounterMessage(message) {
    return validateSocialEncounterMessage(message).ok;
  }

  // Bygger en NY personlig melding (samtalestart) når spilleren svarer. Kun for
  // "reply". Returnerer null for ignore/decline. Privat kanal, aldri jobb.
  function createFollowupMessageFromSocialResponse(responseResult) {
    const rr = obj(responseResult);
    const rid = normalizeResponseId(rr.responseId);
    const cons = rid ? SOCIAL_RESPONSE_CONSEQUENCE[rid] : null;
    if (!cons || !cons.canFollowup) return null;
    const friendId = norm(rr.friendId);
    const first = firstName(rr.friendName);
    const followup = {
      type: PRIVATE_CHANNEL,
      channel: PRIVATE_CHANNEL,
      source: SOCIAL_RESPONSE_SOURCE,
      actionId: "reply",
      friendId: friendId,
      friendName: norm(rr.friendName),
      phase: normalizePhase(rr.phase),
      threadId: norm(rr.threadId) || resolvePrivateThreadForFriend(friendId),
      title: "Samtale med " + first,
      body: "Du svarer " + first + ". Samtalen er i gang.",
      status: "open"
    };
    if (norm(rr.locationId)) followup.locationId = norm(rr.locationId);
    if (norm(rr.sourcePlaceId)) followup.sourcePlaceId = norm(rr.sourcePlaceId);
    if (norm(rr.brandId)) followup.brandId = norm(rr.brandId);
    if (norm(rr.socialPlaceType)) followup.socialPlaceType = norm(rr.socialPlaceType);
    if (norm(rr.placeLabel)) followup.placeLabel = norm(rr.placeLabel);
    return followup;
  }

  // Ren byggefunksjon: bygger resultatet av et svar på en henvendelse uten
  // sideeffekter (ingen lagring, ingen registrering). Trygg ved ugyldig svar /
  // ikke-sosial melding. Resultatet er ALLTID privat, aldri jobb.
  function buildSocialEncounterResponseResult(message, responseId, context) {
    const ctxIn = obj(context);
    const rid = normalizeResponseId(responseId);
    if (!rid) {
      return { ok: false, reason: "invalid_response", responseId: norm(responseId), channel: PRIVATE_CHANNEL };
    }
    const valid = validateSocialEncounterMessage(message);
    if (!valid.ok) {
      return { ok: false, reason: valid.reason, responseId: rid, channel: PRIVATE_CHANNEL };
    }
    const mctx = readResponseMessageContext(message);
    const cons = SOCIAL_RESPONSE_CONSEQUENCE[rid];
    const messageId = norm(ctxIn.messageId) || mctx.messageId || (mctx.threadId + "_" + mctx.actionId);
    const baseLevel = firstNumber(
      ctxIn.relationshipLevel,
      ctxIn.friend && ctxIn.friend.relationshipLevel,
      message && message.relationshipLevel
    );
    const result = {
      ok: true,
      responseId: rid,
      responseLabel: getSocialResponseLabel(rid),
      status: cons.status,
      statusLabel: getSocialResponseStatusLabel(cons.status),
      relationshipDelta: cons.relationshipDelta,
      // Fulle relasjonsdimensjoner (datadrevet konsekvensmodell).
      trustDelta: cons.trustDelta,
      familiarityDelta: cons.familiarityDelta,
      availabilityModifier: cons.availabilityModifier,
      resultText: cons.text,
      canFollowup: cons.canFollowup,
      // Separasjon: alltid privat/personlig, aldri jobb.
      channel: PRIVATE_CHANNEL,
      mail_class: "private_message",
      source: SOCIAL_RESPONSE_SOURCE,
      // Sporbar kontekst.
      messageId: messageId,
      actionId: mctx.actionId || "approach",
      friendId: mctx.friendId,
      friendName: mctx.friendName,
      phase: mctx.phase,
      locationId: mctx.locationId,
      // Ekte stedskobling følger svaret videre til samtale + relasjon.
      sourcePlaceId: mctx.sourcePlaceId,
      brandId: mctx.brandId,
      socialPlaceType: mctx.socialPlaceType,
      placeLabel: mctx.placeLabel,
      threadId: mctx.threadId,
      baseRelationshipLevel: baseLevel
    };
    if (norm(ctxIn.at)) result.respondedAt = norm(ctxIn.at);
    result.followup = cons.canFollowup ? createFollowupMessageFromSocialResponse(result) : null;
    return result;
  }

  // ---- Lokal relasjonsmodell (testbar) ---------------------------------------
  let _relationshipStore = null;

  function loadRelationshipStore() {
    if (_relationshipStore) return _relationshipStore;
    _relationshipStore = {};
    try {
      const raw = window.localStorage && window.localStorage.getItem(RELATIONSHIP_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") _relationshipStore = parsed;
      }
    } catch (_e) {
      // localStorage utilgjengelig (privat modus/test) – hold alt i minne.
    }
    return _relationshipStore;
  }

  function persistRelationshipStore(store) {
    try {
      window.localStorage && window.localStorage.setItem(RELATIONSHIP_STORE_KEY, JSON.stringify(store));
    } catch (_e) {
      // Ignorer skrivefeil – minnet er fortsatt oppdatert.
    }
  }

  // Oppdaterer (eller oppretter) sosial relasjon for en venn ut fra et
  // svar-resultat. relationshipLevel seedes fra responseResult.baseRelationshipLevel
  // første gang vennen ses, og justeres deretter.
  //
  // Når relasjonsmotoren (CivicationRelationshipEngine) er lastet brukes den
  // rikere modellen (relationshipStage/trust/familiarity/availabilityModifier +
  // lastInteractionPhase/locationId), med clamps og dobbel-effekt-vakt. Uten
  // motoren faller vi trygt tilbake til den enkle nivå-/historikk-modellen slik
  // at bridgen aldri kaster og eldre tester fortsatt passerer.
  function applySocialRelationshipDelta(friendId, responseResult) {
    const rr = obj(responseResult);
    const fid = norm(friendId) || norm(rr.friendId);
    const store = loadRelationshipStore();
    let record = store[fid];

    const engine = window.CivicationRelationshipEngine;
    if (engine && typeof engine.updateRelationshipFromSocialResponse === "function") {
      let base = record && typeof record === "object" ? record : null;
      if (!base) {
        const seed = firstNumber(rr.baseRelationshipLevel);
        base = { friendId: fid, relationshipLevel: seed == null ? 0 : seed };
      }
      const messageCtx = {
        friendId: fid,
        id: norm(rr.messageId),
        phase: norm(rr.phase),
        locationId: norm(rr.locationId),
        actionId: norm(rr.actionId) || "approach"
      };
      const updated = engine.updateRelationshipFromSocialResponse(messageCtx, rr, base);
      // Bevar tidsmerket fra svaret (motoren er tidsuavhengig).
      updated.lastSocialResponseAt = norm(rr.respondedAt) ||
        (record && record.lastSocialResponseAt) || null;
      store[fid] = updated;
      persistRelationshipStore(store);
      return { ...updated, socialHistory: updated.socialHistory.slice() };
    }

    // ---- Fallback (motor ikke lastet): enkel nivå-/historikk-modell ----------
    const delta = Number(rr.relationshipDelta) || 0;
    if (!record || typeof record !== "object") {
      const seed = firstNumber(rr.baseRelationshipLevel);
      record = {
        friendId: fid,
        relationshipLevel: seed == null ? 0 : seed,
        lastSocialResponse: null,
        lastSocialResponseAt: null,
        socialHistory: []
      };
    }
    record.friendId = fid;
    record.relationshipLevel = Math.max(0, (Number(record.relationshipLevel) || 0) + delta);
    record.lastSocialResponse = normalizeResponseId(rr.responseId) || record.lastSocialResponse;
    record.lastSocialResponseAt = norm(rr.respondedAt) || record.lastSocialResponseAt || null;
    record.socialHistory = Array.isArray(record.socialHistory) ? record.socialHistory : [];
    record.socialHistory.push({
      messageId: norm(rr.messageId),
      actionId: norm(rr.actionId) || "approach",
      responseId: normalizeResponseId(rr.responseId),
      phase: normalizePhase(rr.phase),
      locationId: norm(rr.locationId) || null,
      relationshipDelta: delta
    });
    store[fid] = record;
    persistRelationshipStore(store);
    return { ...record, socialHistory: record.socialHistory.slice() };
  }

  function getSocialRelationship(friendId) {
    const fid = norm(friendId);
    const r = loadRelationshipStore()[fid];
    return r ? { ...r, socialHistory: Array.isArray(r.socialHistory) ? r.socialHistory.slice() : [] } : null;
  }

  // Skriver et helt relasjonsrecord tilbake til det samme lokale lageret.
  // Brukes av den sosiale samtalemotoren (CivicationSocialConversationEngine)
  // slik at samtalevalg lagrer relasjon i SAMME lager som svarsløyfen. Krever et
  // friendId; ellers ingen skriving (trygt). Returnerer en kopi.
  function saveSocialRelationship(record) {
    const rec = obj(record);
    const fid = norm(rec.friendId);
    if (!fid) return null;
    const store = loadRelationshipStore();
    store[fid] = rec;
    persistRelationshipStore(store);
    return { ...rec, socialHistory: Array.isArray(rec.socialHistory) ? rec.socialHistory.slice() : [] };
  }

  // Shared activity effects are replayable from the committed calendar
  // receipt. Never reward an invitation, a reply or a missed appointment.
  function reconcileSharedWalkRelationship(receiptId) {
    const calendar = window.CivicationCalendar;
    const receipt = calendar?.getClock?.()?.leisureHistory?.find?.(r => r.id === receiptId);
    if (!["shared_walk","shared_training","shared_art","shared_dining","shared_home_visit","shared_reading","shared_study","shared_cinema","shared_culture"].includes(receipt?.kind) || !receipt.friendId || !receipt.mailId
      || (!["shared_cinema","shared_culture"].includes(receipt.kind)&&receipt.endMinute - receipt.startMinute !== (receipt.kind==="shared_reading"?45:receipt.kind==="shared_study"?60:30))) return {ok:false,reason:"no_receipt"};
    if(["shared_cinema","shared_culture"].includes(receipt.kind)&&window.CivicationSpatialDayBridge?.validateSharedCultureReceipt?.(receipt)!==true)return {ok:false,reason:"invalid_culture_receipt"};
    if(receipt.kind==="shared_home_visit"&&window.CivicationSpatialDayBridge?.validateSaraVisitReceipt?.(receipt)!==true)
      return {ok:false,reason:"invalid_visit_receipt"};
    const engine = window.CivicationRelationshipEngine;
    if (!engine?.applyRelationshipDelta) return {ok:false,reason:"engine_unavailable"};
    const store = loadRelationshipStore();
    const prior = store[receipt.friendId];
    const messageId = "shared_walk:" + receipt.mailId;
    if (prior?.socialHistory?.some(h => h.messageId === messageId)) return {ok:true,alreadyApplied:true};
    const seed = receipt.relationshipSeed;
    if (!prior && (!Number.isInteger(seed) || seed < 0 || seed > 5)) return {ok:false,reason:"missing_seed"};
    const base = prior || {friendId:receipt.friendId,relationshipLevel:seed};
    const previousWalks = (Array.isArray(base.socialHistory) ? base.socialHistory : [])
      .filter(h => ["shared_walk","shared_training","shared_art","shared_dining","shared_home_visit","shared_reading","shared_study","shared_cinema","shared_culture"].includes(h.actionId)).length;
    // Familiarity grows with a completed meeting. Every third meeting
    // advances the relationship one stage; trust and availability stay unchanged.
    const levelDelta = (previousWalks+1)%3===0 ? 1 : 0;
    const next = {...base,...engine.applyRelationshipDelta(base,{
      relationshipDelta:levelDelta,trustDelta:0,familiarityDelta:1,availabilityModifier:"unchanged"
    }),lastInteractionPhase:receipt.phase,lastInteractionLocationId:receipt.placeId};
    next.socialHistory = [...next.socialHistory,{messageId,actionId:receipt.kind,
      phase:receipt.phase,locationId:receipt.placeId,dayIndex:receipt.dayIndex,
      relationshipDelta:next.relationshipLevel-(Number(base.relationshipLevel)||0),
      trustDelta:0,familiarityDelta:next.familiarity-(Number(base.familiarity)||0)}];
    const updated = {...store,[receipt.friendId]:next};
    // Store the effect and its deduplication marker in one write. Do not
    // update the in-memory cache if persistence fails; reconciliation can retry.
    try { window.localStorage.setItem(RELATIONSHIP_STORE_KEY,JSON.stringify(updated)); }
    catch { return {ok:false,reason:"storage"}; }
    _relationshipStore = updated;
    return {ok:true,relationship:next};
  }

  // Brukervendt relasjonssammendrag via relasjonsmotoren. Returnerer null når
  // motoren ikke er lastet eller relasjonen mangler – trygt for kallsteder.
  function buildRelationshipSummary(relationship) {
    if (!relationship || typeof relationship !== "object") return null;
    const engine = window.CivicationRelationshipEngine;
    if (engine && typeof engine.buildRelationshipSummary === "function") {
      return engine.buildRelationshipSummary(relationship);
    }
    return null;
  }

  // Bekvemmelighet for UI: hent relasjonssammendrag for en venn direkte fra det
  // lokale lageret (eller null når ingen relasjon / ingen motor).
  function getRelationshipSummaryForFriend(friendId) {
    return buildRelationshipSummary(getSocialRelationship(friendId));
  }

  function clearSocialRelationshipsForTesting() {
    _relationshipStore = {};
    try {
      window.localStorage && window.localStorage.removeItem(RELATIONSHIP_STORE_KEY);
    } catch (_e) {
      // Ignorer – minnet er allerede nullstilt.
    }
    return {};
  }

  // ---- Behandlede henvendelser (hindrer dobbel respons) ----------------------
  let _responseStore = null;

  function loadResponseStore() {
    if (_responseStore) return _responseStore;
    _responseStore = {};
    try {
      const raw = window.localStorage && window.localStorage.getItem(RESPONSE_STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") _responseStore = parsed;
      }
    } catch (_e) {
      // hold i minne ved utilgjengelig localStorage.
    }
    return _responseStore;
  }

  function persistResponseStore(store) {
    try {
      window.localStorage && window.localStorage.setItem(RESPONSE_STORE_KEY, JSON.stringify(store));
    } catch (_e) {
      // Ignorer skrivefeil.
    }
  }

  function getSocialResponseRecord(messageId) {
    const mid = norm(messageId);
    if (!mid) return null;
    return loadResponseStore()[mid] || null;
  }

  function recordSocialResponse(messageId, result) {
    const mid = norm(messageId);
    if (!mid) return null;
    const store = loadResponseStore();
    store[mid] = {
      messageId: mid,
      responseId: result.responseId,
      status: result.status,
      friendId: result.friendId,
      relationshipDelta: result.relationshipDelta,
      phase: result.phase,
      locationId: result.locationId
    };
    persistResponseStore(store);
    return store[mid];
  }

  function clearSocialResponsesForTesting() {
    _responseStore = {};
    try {
      window.localStorage && window.localStorage.removeItem(RESPONSE_STORE_KEY);
    } catch (_e) {
      // Ignorer.
    }
    return {};
  }

  // Hoved-inngang: håndterer spillerens svar på en sosial henvendelse. Tar
  // (messageId, responseId, context). context.message (eller .event) skal være
  // henvendelses-meldingen. Validerer, hindrer dobbel respons, oppdaterer
  // relasjon, og lager/registrerer en followup ved "Svar". Kaster aldri.
  function handleSocialEncounterResponse(messageId, responseId, context) {
    const ctx = obj(context);
    const message = ctx.message || ctx.event || ctx.mail || null;
    const rid = normalizeResponseId(responseId);
    if (!rid) {
      return { ok: false, reason: "invalid_response", responseId: norm(responseId), channel: PRIVATE_CHANNEL };
    }
    const valid = validateSocialEncounterMessage(message);
    if (!valid.ok) {
      return { ok: false, reason: valid.reason, responseId: rid, channel: PRIVATE_CHANNEL };
    }
    const mctx = readResponseMessageContext(message);
    const mid = norm(messageId) || mctx.messageId || (mctx.threadId + "_" + mctx.actionId);

    // Dobbel-respons-vakt: samme melding kan ikke besvares to ganger uten at
    // kallstedet eksplisitt setter context.force = true.
    const prior = getSocialResponseRecord(mid);
    if (prior && (!ctx.force || mctx.friendId.startsWith("hg-sim:"))) {
      return {
        ok: false,
        reason: "already_responded",
        responseId: prior.responseId,
        status: prior.status,
        statusLabel: getSocialResponseStatusLabel(prior.status),
        messageId: mid,
        channel: PRIVATE_CHANNEL,
        existing: prior
      };
    }

    const result = buildSocialEncounterResponseResult(message, rid, { ...ctx, messageId: mid });
    if (!result.ok) return result;

    // Relasjonskonsekvens.
    result.relationship = applySocialRelationshipDelta(result.friendId, result);
    // Brukervendt relasjonssammendrag (for followup-melding / profilkort) når
    // relasjonsmotoren er lastet. Trygt fravær uten motoren.
    result.relationshipSummary = buildRelationshipSummary(result.relationship);

    // Marker meldingen som behandlet (hindrer dobbel respons senere).
    recordSocialResponse(mid, result);

    // Ved "Svar" registreres en followup som personlig melding (privat kanal).
    if (result.followup) {
      try {
        const reg = registerPrivateMessage(result.followup);
        result.followupRegistered = !!(reg && reg.registered);
        result.followupEvent = (reg && reg.event) || null;
      } catch (_e) {
        result.followupRegistered = false;
        result.followupEvent = null;
      }
    }

    // Positiv respons («Svar») skal bli en faktisk samtaletråd, ikke bare
    // relasjonspoeng. Når samtalemotoren er lastet åpner/oppretter vi en liten
    // sosial samtaletråd i Personlige meldinger. Followup-meldingen over bevares;
    // her kobler vi den til samtalens conversationId. Trygt fravær uten motoren.
    if (result.followup && window.CivicationSocialConversationEngine &&
        typeof window.CivicationSocialConversationEngine.createSocialConversationFromResponse === "function") {
      try {
        const conv = window.CivicationSocialConversationEngine
          .createSocialConversationFromResponse(result, { message: message });
        if (conv) {
          result.conversation = conv;
          result.conversationId = conv.conversationId;
          if (result.followupEvent) result.followupEvent.conversationId = conv.conversationId;
        }
      } catch (_e) {
        // Samtaletråd er en utvidelse – aldri en hard avhengighet for svaret.
      }
    }

    return result;
  }

  // Stabil adapter/view-model for Personlige meldinger: gir meldingssystemet alt
  // det trenger for å vise valgene (Svar/Ignorer/Avvis) og – etter svar –
  // resultatet (Besvart/Ignorert/Avvist) uten ny logikk. Ren funksjon.
  function buildSocialEncounterResponseView(message, context) {
    const ctx = obj(context);
    const valid = validateSocialEncounterMessage(message);
    const mctx = readResponseMessageContext(message);
    const messageId = norm(ctx.messageId) || mctx.messageId || (mctx.threadId + "_" + mctx.actionId);
    const record = getSocialResponseRecord(messageId);
    const responded = !!record;
    const options = RESPONSE_OPTIONS.map((id) => ({ id: id, label: getSocialResponseLabel(id) }));
    const status = responded ? record.status : (mctx.status || "pending_response");
    return {
      isSocialEncounter: valid.ok,
      reason: valid.reason || "",
      messageId: messageId,
      friendId: mctx.friendId,
      friendName: mctx.friendName,
      phase: mctx.phase,
      locationId: mctx.locationId,
      threadId: mctx.threadId,
      // Separasjon synlig i selve view-modellen.
      channel: PRIVATE_CHANNEL,
      mail_class: "private_message",
      responded: responded,
      status: status,
      statusLabel: getSocialResponseStatusLabel(status),
      responseId: responded ? record.responseId : null,
      // Valg vises kun før svar; etter svar viser vi resultatet i stedet.
      options: (valid.ok && !responded) ? options : [],
      canRespond: valid.ok && !responded
    };
  }

  window.CivicationFriendMessages = {
    SOURCE: SOURCE,
    SOCIAL_ENCOUNTER_SOURCE: SOCIAL_ENCOUNTER_SOURCE,
    SOCIAL_RESPONSE_SOURCE: SOCIAL_RESPONSE_SOURCE,
    RESPONSE_OPTIONS: RESPONSE_OPTIONS.slice(),
    SOCIAL_ACTIONS: SOCIAL_ACTIONS.slice(),
    SOCIAL_RESPONSE_LABEL: { ...SOCIAL_RESPONSE_LABEL },
    SOCIAL_RESPONSE_CONSEQUENCE: { ...SOCIAL_RESPONSE_CONSEQUENCE },
    SOCIAL_RESPONSE_STATUS_LABEL: { ...SOCIAL_RESPONSE_STATUS_LABEL },
    PRIVATE_CHANNEL: PRIVATE_CHANNEL,
    resolvePrivateThreadForFriend: resolvePrivateThreadForFriend,
    hasSimulationApproach,
    simulationApproachMailId,
    createPrivateMessageFromFriendAction: createPrivateMessageFromFriendAction,
    createInviteMessageFromFriendAction: createInviteMessageFromFriendAction,
    createWalkInvitationFromAction,
    registerWalkInvitation,
    refreshFriendInitiatives,
    expireFriendInitiatives,
    respondToFriendInitiative,
    simulateWalkInvitationResponse,
    createApproachMessageFromEncounter: createApproachMessageFromEncounter,
    buildEncounterResponseModel: buildEncounterResponseModel,
    toMailEvent: toMailEvent,
    registerPrivateMessage: registerPrivateMessage,
    dispatchPrivateMessageOpen: dispatchPrivateMessageOpen,
    handleCivicationFriendMessageAction: handleCivicationFriendMessageAction,
    // sosial svarsløyfe (Svar / Ignorer / Avvis) – datadrevet, testbar
    normalizeResponseId: normalizeResponseId,
    getSocialResponseLabel: getSocialResponseLabel,
    getSocialResponseStatusLabel: getSocialResponseStatusLabel,
    getSocialResponseResultText: getSocialResponseResultText,
    isSocialEncounterMessage: isSocialEncounterMessage,
    validateSocialEncounterMessage: validateSocialEncounterMessage,
    buildSocialEncounterResponseResult: buildSocialEncounterResponseResult,
    createFollowupMessageFromSocialResponse: createFollowupMessageFromSocialResponse,
    handleSocialEncounterResponse: handleSocialEncounterResponse,
    buildSocialEncounterResponseView: buildSocialEncounterResponseView,
    // lokal relasjonsmodell
    applySocialRelationshipDelta: applySocialRelationshipDelta,
    getSocialRelationship: getSocialRelationship,
    saveSocialRelationship: saveSocialRelationship,
    buildRelationshipSummary: buildRelationshipSummary,
    getRelationshipSummaryForFriend: getRelationshipSummaryForFriend,
    reconcileSharedWalkRelationship,
    getSocialResponseRecord: getSocialResponseRecord,
    clearSocialRelationshipsForTesting: clearSocialRelationshipsForTesting,
    clearSocialResponsesForTesting: clearSocialResponsesForTesting
  };
})();
