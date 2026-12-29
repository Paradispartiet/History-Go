// Opens the canonical History Go participant inbox. No local demo, identity,
// status transition or Civication calendar write is owned by this entry.
(function (root) {
  "use strict";
  const button = root.document?.getElementById("btnCiviPlayerMeet");
  const status = root.document?.getElementById("civiPlayerMeetStatus");
  if (!button || !status) return;
  let focusReturn = button;
  let ownsFocus = false;

  button.addEventListener("click", async () => {
    const backend = root.HG_SocialMeetBackend;
    const panel = root.HG_SocialMeetUI;
    if (backend?.backendMode?.() !== "fastapi" || typeof backend?.listInvites !== "function") {
      status.textContent = "Spillermøter er ikke koblet til en aktiv server her. Du kan fortsette å spille alene.";
      return;
    }
    if (typeof panel?.open !== "function") {
      status.textContent = "Møteoversikten kunne ikke åpnes. Prøv å laste siden på nytt.";
      return;
    }
    try {
      button.disabled = true;
      status.textContent = "";
      ownsFocus = true;
      focusReturn = button;
      await panel.open({ filter: "history", sourceSurface: "civicationMinDag" });
    } catch {
      ownsFocus = false;
      status.textContent = "Møteoversikten kunne ikke åpnes akkurat nå.";
    } finally {
      button.disabled = false;
    }
  });

  // The shared sheet owns its close action. Restore the place in Min dag
  // afterward instead of changing page, location or game clock.
  root.document.addEventListener("click", (event) => {
    const target = /** @type {Element | null} */ (event.target);
    if (!ownsFocus || !target?.closest?.("#hgSocialMeetSheet [data-hg-social-meet-close]")) return;
    ownsFocus = false;
    root.setTimeout(() => focusReturn.focus(), 0);
  }, true);

  const el = id => root.document.getElementById(id);
  const game = /** @type {HTMLDetailsElement | null} */ (el("civiGameMeet"));
  const find = /** @type {HTMLButtonElement | null} */ (el("btnCiviGameMeetFind"));
  const inbox = el("btnCiviGameMeetInbox");
  const form = /** @type {HTMLFormElement | null} */ (el("civiGameMeetForm"));
  const gameStatus = el("civiGameMeetStatus"), agenda = el("civiGameMeetAgenda");
  const todayReminder = el("civiGameMeetToday");
  const departureChoice = el("civiGameMeetDepartureChoice");
  const departureNote = el("civiGameMeetDepartureNote");
  const departureStatus = el("civiGameMeetDepartureStatus");
  const walkNow = /** @type {HTMLButtonElement|null} */ (el("btnCiviGameMeetWalk"));
  const advanceWithoutWalk = /** @type {HTMLButtonElement|null} */ (el("btnCiviGameMeetAdvance"));
  let advancingWithoutWalk = false;
  const players = /** @type {HTMLSelectElement | null} */ (el("civiGameMeetPlayer"));
  const dates = /** @type {HTMLSelectElement | null} */ (el("civiGameMeetDate"));
  const time = /** @type {HTMLInputElement | null} */ (el("civiGameMeetTime"));
  if (!game || !find || !inbox || !form || !gameStatus || !agenda || !players || !dates || !time) return;

  const PARK = "st_hanshaugen_park", PLACE = "St. Hanshaugen park";
  const SURFACE = "civicationMinDag", TITLE = "Civication · "+PLACE;
  const REASON = "Avtale på spillklokka, ikke et fysisk møte.";
  const SLOT = /^st_hanshaugen_park:(\d{4}-\d{2}-\d{2}):([0-9]{4})$/;
  const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const meetingBackend = () => root.HG_SocialMeetBackend?.backendMode?.()==="fastapi" ? root.HG_SocialMeetBackend : null;
  const label = n => String(Math.floor(n/60)).padStart(2,"0")+"."+String(n%60).padStart(2,"0");
  const startOfDay = () => Number(root.CivicationCalendar?.getClock?.()?.dayIndex);
  const gameDate = day => root.CivicationCalendar?.getGameDate?.(day);
  const dateOptions = () => {
    const day=startOfDay();
    return Number.isSafeInteger(day) && day>=1
      ? Array.from({length:7},(_,i)=>({date:gameDate(day+i+1),day:day+i+1})).filter(option=>option.date)
      : [];
  };

  // Read only. No merging of calendars, simulated mail, live location, rewards
  // or automatic travel. The server invitation remains the only agreement.
  let visibleMeetings=new Map();
  // Gives nearby leisure cards a forecast only. No meeting identity or other
  // player's position enters the travel, calendar or activity systems.
  function todayMeetingWalks(){
    const clock=root.CivicationCalendar?.getClock?.();
    const today=gameDate(clock?.dayIndex), now=clock?.currentMinutes;
    if(!meetingBackend() || !today || !Number.isInteger(now)) return null;
    const starts=[...visibleMeetings.values()]
      .filter(item=>item.date===today && item.minute>=now)
      .map(item=>item.minute)
      .sort((a,b)=>a-b);
    // The current game-slot contract offers only the canonical park.
    const walk=starts.length ? root.CivicationTravelState?.estimateMapTravelMinutes?.(PARK) : null;
    if(!Number.isInteger(walk) || walk<0) return null;
    return {now, walk, starts};
  }

  function leisureArrivalWarning(endMinute, fromPlaceId = ""){
    const today=todayMeetingWalks();
    if(!today || !Number.isInteger(endMinute) || endMinute<=today.now || endMinute>=1440) return null;
    // A home trip changes the origin of the onward walk. Reachability
    // before that choice still uses the player's actual current location.
    const onward = fromPlaceId
      ? root.CivicationTravelState?.estimateWalkBetweenPlaces?.(fromPlaceId, PARK) : today.walk;
    if(!Number.isInteger(onward) || onward<0) return null;
    const arrivalMinute=endMinute+onward;
    // Only warn when this choice makes a reachable agreement impossible.
    const startMinute=today.starts.find(minute=>minute>=today.now+today.walk && minute<arrivalMinute);
    return startMinute===undefined ? null : {arrivalMinute,startMinute};
  }

  function departureBeforePhase(endMinute){
    const today=todayMeetingWalks();
    const boundary=root.CivicationCalendar?.getCurrentPhaseEndMinute?.();
    if(!today || today.walk<=0 || !Number.isInteger(boundary) || !Number.isInteger(endMinute)
        || endMinute<today.now || endMinute>=boundary) return null;
    const arrivalMinute=endMinute+today.walk;
    // An earlier, unreachable agreement must not hide a later departure.
    const startMinute=today.starts.find(minute=>minute>=arrivalMinute && minute<boundary+today.walk);
    return startMinute===undefined ? null : {arrivalMinute,startMinute};
  }

  function currentDepartureChoice(){
    const now = root.CivicationCalendar?.getClock?.()?.currentMinutes;
    const estimate = departureBeforePhase(now);
    const progress = root.CivicationDayProgression;
    if (!estimate || !progress?.inspect?.()?.canAdvance || typeof progress.advancePhaseIfReady !== "function") return null;
    const park = root.CivicationHistoryGoPlaceLayer?.getCatalogPlace?.(PARK);
    const preview = park && root.CivicationTravelState?.previewMapTravel?.(park);
    // Another trip or pending choice can block this route independently of its ETA.
    return preview?.ok && preview.arrivalMinute === estimate.arrivalMinute ? estimate : null;
  }

  (/** @type {any} */ (root)).CivicationPlayerMeetForecast={
    leisureArrivalWarning, departureBeforePhase, availableDeparture:currentDepartureChoice
  };

  function drawDepartureChoice(choice){
    if (!departureChoice || !departureNote) return;
    departureChoice.hidden = !choice;
    if (!choice) {
      if (departureStatus) departureStatus.textContent = "";
      return;
    }
    const note = "Du kan gå til avtalen kl. " + label(choice.startMinute) +
      " nå. Hopper du til neste del av dagen, rekker du ikke avtalen til fots.";
    if (departureNote.textContent !== note) departureNote.textContent = note;
  }

  function openPark(){
    // The server's arrangement is never a local activity ID.
    return root.CivicationSpatialDayBridge?.openPlannedPlace?.({place_id:PARK,label:PLACE,purpose:"meeting"});
  }

  walkNow?.addEventListener("click", () => {
    if (!currentDepartureChoice() || advancingWithoutWalk) return;
    if (!openPark() && departureStatus) departureStatus.textContent = "Kartet er ikke klart. Prøv igjen om litt.";
  });

  advanceWithoutWalk?.addEventListener("click", async () => {
    if (!currentDepartureChoice() || advancingWithoutWalk) return;
    advancingWithoutWalk = true;
    if (advanceWithoutWalk) advanceWithoutWalk.disabled = true;
    if (walkNow) walkNow.disabled = true;
    if (departureStatus) departureStatus.textContent = "";
    let failed = false;
    try {
      const result = await root.CivicationDayProgression?.advancePhaseIfReady?.();
      failed = !result?.advanced;
    } catch { failed = true; }
    finally {
      advancingWithoutWalk = false;
      if (advanceWithoutWalk) advanceWithoutWalk.disabled = false;
      if (walkNow) walkNow.disabled = false;
      drawAgenda();
      if (failed && departureStatus && !departureChoice?.hidden) {
        departureStatus.textContent = "Dagen kunne ikke gå videre akkurat nå.";
      }
      if (departureChoice?.hidden && !root.document.body.classList.contains("civi-mapmode")
          && (root.document.activeElement === root.document.body || departureChoice.contains(root.document.activeElement))) {
        game.querySelector("summary")?.focus({preventScroll:true});
      }
    }
  });

  function drawAgenda(){
    const active = root.document.activeElement;
    const immediateDeparture = currentDepartureChoice();
    drawDepartureChoice(immediateDeparture);
    const focusedMeet = active instanceof root.HTMLButtonElement ? active.dataset.civiGameMeetMap : null;
    let nextFocus = null;
    agenda.hidden=true;
    agenda.replaceChildren();
    const setReminder = text => {
      if(todayReminder && todayReminder.textContent!==text) todayReminder.textContent=text;
    };
    const day=startOfDay(), today=gameDate(day);
    const minuteNow=root.CivicationCalendar?.getClock?.()?.currentMinutes;
    if(!meetingBackend() || !Number.isSafeInteger(day) || !today || !Number.isInteger(minuteNow)) {
      setReminder("");
      return;
    }
    const upcoming=[...visibleMeetings].sort(([,a],[,b])=>a.date.localeCompare(b.date)||a.minute-b.minute);
    const nextToday=upcoming.find(([,item])=>item.date===today && item.minute>=minuteNow)?.[1];
    const layer = root.CivicationHistoryGoPlaceLayer;
    const travel = root.CivicationTravelState;
    const walking=nextToday ? travel?.estimateMapTravelMinutes?.(PARK) : null;
    const park=Number.isInteger(walking) && walking>0 ? layer?.getCatalogPlace?.(PARK) : null;
    const pendingChoice=park && travel?.previewMapTravel?.(park)?.reason==="phase_tasks";
    const departureCopy = minute => {
      if(walking===0) return "Du er på møtestedet";
      if(!Number.isInteger(walking) || walking<0) return "";
      const leaveBy=minute-walking;
      if(minuteNow>leaveBy) return "For sent å gå nå (anslag)";
      const roomToLeave = immediateDeparture?.startMinute === minute;
      return "Dra senest "+label(leaveBy)+" til fots (anslag)"+
        (pendingChoice ? " · Ta valget i Min dag før du går" : roomToLeave ? " · Du kan gå nå" : "");
    };
    if(nextToday){
      const departure=departureCopy(nextToday.minute);
      setReminder(" · I dag kl. "+label(nextToday.minute)+(departure ? " · "+departure : ""));
    } else setReminder("");
    if(nextToday && !Number.isInteger(walking) && layer?.getPlaces?.()===null) layer.ensureLoaded?.();
    if(!game.open) return;
    const datesByDay=new Map([{date:today,day},...dateOptions()].map(x=>[x.date,x.day]));
    for(const [id,item] of upcoming){
      if(!datesByDay.has(item.date)) continue;
      const li=root.document.createElement("li");
      li.textContent="Spilldag "+datesByDay.get(item.date)+" · "+label(item.minute)+" · "+PLACE+" · "+item.name;
      if(item.date===today && item.minute<minuteNow){
        // The invitation confirms the plan, not whether anyone met.
        li.textContent+=" · Tidspunktet har passert";
      } else if(item.date===today){
        const departure=departureCopy(item.minute);
        if(departure) li.textContent+=" · "+departure;
        li.append(" ");
        const map = root.document.createElement("button");
        map.type="button";
        map.className="civi-btn";
        map.textContent="Vis møtested på kartet";
        map.setAttribute("aria-controls","civiMapWorld");
        map.dataset.civiGameMeetMap=id;
        li.append(map);
        if(focusedMeet===id) nextFocus=map;
      }
      agenda.append(li);
    }
    agenda.hidden=!agenda.children.length;
    if(focusedMeet&&!root.document.body.classList.contains("civi-mapmode")){
      (nextFocus||inbox).focus({preventScroll:true});
    }
  }
  agenda.addEventListener("click",event=>{
    const target=/** @type {Element|null} */ (event.target);
    const map=target?.closest?.("button[data-civi-game-meet-map]");
    if (!(map instanceof root.HTMLButtonElement)) return;
    const item=visibleMeetings.get(map.dataset.civiGameMeetMap||"");
    const clock=root.CivicationCalendar?.getClock?.();
    if(!item || !meetingBackend() || item.date!==gameDate(clock?.dayIndex)
        || !Number.isInteger(clock?.currentMinutes) || item.minute<clock.currentMinutes) return;
    // Open the canonical park card only. A server agreement is not a local
    // appointment ID and must not enable waiting, attendance or rewards.
    const opened=openPark();
    if(!opened) gameStatus.textContent="Kartet er ikke klart. Prøv igjen om litt.";
  });
  let refreshId=0;
  async function refreshAgenda(){
    const request=++refreshId;
    visibleMeetings=new Map();
    drawAgenda();
    const backend=meetingBackend();
    try {
      if (!backend?.listInvites || !Number.isSafeInteger(startOfDay())) return;
      let cursor=0;
      const confirmed=new Map();
      for(let page=0;page<5;page++){
        const result=await backend.listInvites({state:"accepted",limit:100,cursor});
        if(request!==refreshId || backend!==meetingBackend()) return;
        if(!result?.ok || !Array.isArray(result.invites)) return;
        for(const invite of result.invites){
          if(invite.status!=="accepted" || invite.context?.contextType!=="civication" || !UUID.test(invite.inviteId)) continue;
          const slot=SLOT.exec(invite.context.contextId), minute=Number(slot?.[2]);
          if(!slot || minute<900 || minute>989) continue;
          confirmed.set(invite.inviteId,{date:slot[1],minute,name:invite.targetDisplayName||"Annen spiller"});
        }
        if(!result.hasMore) break;
        if(result.cursor<=cursor) return;
        cursor=result.cursor;
      }
      visibleMeetings=confirmed;
      drawAgenda();
    } catch { /* Availability of the meeting server never blocks the game. */ }
    finally {
      if(request===refreshId) root.dispatchEvent(new root.Event("civi:playerMeetAgendaUpdated"));
    }
  }
  game.addEventListener("toggle",()=>{
    drawAgenda();
    if(game.open) void refreshAgenda();
  });
  root.addEventListener("civi:dayCalendarReady",()=>void refreshAgenda());
  root.addEventListener("aha:auth-ready",()=>void refreshAgenda());
  root.addEventListener("hg:spotmeetingChanged",()=>void refreshAgenda());
  for(const name of ["updateProfile","civi:dayReady","civi:dayPhaseChanged","civi:placeCatalogLoaded","civi:inboxChanged","civi:lifestoryChanged","civi:travelStateUpdated"]) {
    root.addEventListener(name,drawAgenda);
  }
  root.document.addEventListener("visibilitychange",()=>{if(!root.document.hidden)void refreshAgenda();});
  inbox.addEventListener("click",async()=>{
    if(!meetingBackend() || !root.HG_SocialMeetUI?.open){
      gameStatus.textContent="Spillavtaler er ikke tilgjengelige uten møteserver.";
      return;
    }
    ownsFocus=true;focusReturn=inbox;
    try { await root.HG_SocialMeetUI.open({filter:"civication",sourceSurface:SURFACE}); }
    catch { ownsFocus=false;gameStatus.textContent="Kunne ikke åpne spillavtalene."; }
    void refreshAgenda();
  });

  let candidates=new Set();
  find.addEventListener("click",async()=>{
    const backend=meetingBackend(), days=dateOptions();
    form.hidden=true;candidates=new Set();
    players.replaceChildren();dates.replaceChildren();
    if(!backend?.discoverCandidates || !days.length){
      gameStatus.textContent="Logg inn og åpne Min dag for å finne spillere.";
      return;
    }
    find.disabled=true;
    gameStatus.textContent="Ser etter spillere som har valgt å være synlige …";
    try {
      const result=await backend.discoverCandidates({contextType:"place",contextId:PARK,title:PLACE,sourceSurface:SURFACE},
        {mode:"match",limit:8});
      if(!result?.ok || backend!==meetingBackend()){
        gameStatus.textContent="Kunne ikke finne spillere. Sjekk innlogging og at møteprofilen er publisert.";
        return;
      }
      players.add(new Option("Velg en profil",""));
      for(const person of result.suggestions || []){
        if(person.backend!=="fastapi" || !UUID.test(person.profileId) || candidates.has(person.profileId)) continue;
        candidates.add(person.profileId);
        players.add(new Option(person.displayName,person.profileId));
      }
      if(!candidates.size){gameStatus.textContent="Ingen tilgjengelige profiler for denne turen akkurat nå.";return;}
      for(const choice of days) dates.add(new Option("Spilldag "+choice.day+" · "+choice.date,choice.date));
      form.hidden=false;
      gameStatus.textContent="Ingen invitasjon sendes før du velger spiller og trykker Send.";
      players.focus();
    } catch { gameStatus.textContent="Kunne ikke finne spillere akkurat nå."; }
    finally { find.disabled=false; }
  });
  let sending=false;
  form.addEventListener("submit",async event=>{
    event.preventDefault();
    if(sending) return;
    const backend=meetingBackend(), date=dates.value;
    const clock=/^([01]\d|2[0-3]):([0-5]\d)$/.exec(time.value);
    const minute=clock?Number(clock[1])*60+Number(clock[2]):NaN;
    if(!backend?.createInvite || !candidates.has(players.value) || !dateOptions().some(x=>x.date===date)
      || !Number.isInteger(minute) || minute<900 || minute>989){
      gameStatus.textContent="Velg en spiller, en kommende spilldag og et tidspunkt mellom 15.00 og 16.29.";
      return;
    }
    const send=/** @type {HTMLButtonElement | null} */ (form.querySelector("button[type=submit]"));
    sending=true;find.disabled=true;if(send)send.disabled=true;
    try {
      const result=await backend.createInvite({contextType:"civication",contextId:PARK+":"+date+":"+String(minute).padStart(4,"0"),
        title:TITLE,reason:REASON,sourceSurface:SURFACE},players.value,"route_one_day");
      if(!result?.ok || result.invite?.context?.contextType!=="civication" || result.invite.status!=="pending"){
        gameStatus.textContent="Invitasjonen ble ikke bekreftet av serveren. Sjekk møteinnboksen før du prøver igjen.";
        return;
      }
      form.hidden=true;
      gameStatus.textContent="Invitasjonen er sendt. Den blir en avtale først når den andre spilleren takker ja.";
      inbox.focus();
    } catch { gameStatus.textContent="Invitasjonen ble ikke bekreftet. Sjekk møteinnboksen før du prøver igjen."; }
    finally { sending=false;find.disabled=false;if(send)send.disabled=false; }
  });
})(window);
