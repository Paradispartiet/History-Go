const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const place = id => JSON.parse(read(`data/places/kunst/oslo/places_kunst/${id}.json`));

function scenario(job = { career_id:"kunst", role_key:"kunst_publikum_og_formidling", title:"Vertskap", salary_tier:1 }, document) {
  let active = job, started = 0, action = { slot:"go_to_work" };
  let date = "calendar-day:18", completedDay = null;
  const clock = { dayIndex:19, currentMinutes:480, phase:"morning" };
  let state = {};
  const opened = [], listeners = new Map();
  const window = {
    document, Event, addEventListener(type, cb){listeners.set(type,cb);},
    dispatchEvent(event){listeners.get(event.type)?.(event);},
    CivicationCalendar:{ getClock:()=>({...clock}), getPhase:()=>clock.phase,
      getCurrentPhaseEndMinute:()=>540, getPhaseEndMinute:phase=>phase==="morning"?540:600, getMapTravelDayEndMinute:()=>1380,
      advanceByMinutes(n){clock.currentMinutes+=n;return {...clock};}, setClock(p){Object.assign(clock,p);},
      setPhase(p){clock.phase=p;clock.currentMinutes=Math.max(clock.currentMinutes,540);} },
    CivicationState:{getActivePosition:()=>active,setActivePosition:v=>{active=v;}},
    CivicationNextActionSelector:{getCurrent:()=>action},
    CivicationWorkdayRuntime:{startWorkday(){started++;date=`calendar-day:${clock.dayIndex}`;},
      isWorkdayCompletedToday:()=>completedDay===clock.dayIndex,
      getRuntime:()=>({active:completedDay!==clock.dayIndex,started_date:date})},
    CivicationDayProgression:{inspect:()=>({canAdvance:false}),advancePhaseIfReady(){throw Error("commute must not consume its own mail");}},
    CivicationSpatialDayBridge:{openPlannedPlace(ctx){opened.push(ctx);return true;}},
    localStorage:{getItem:key=>state[key]??null,setItem:(key,value)=>{state[key]=value;}}
  };
  const context = vm.createContext({ window, Event, console, setTimeout:()=>0 });
  for (const file of ["core/CivicationTravelState.js","systems/civicationDayFlow.js"]) {
    vm.runInContext(read("js/Civication/"+file),context,{filename:file});
  }
  return { w:window, clock, opened, started:()=>started, act:()=>active, setAction:v=>{action=v;},
    completeToday:()=>{ completedDay=clock.dayIndex; },
    loadBridge(document){
      let source=read("js/Civication/systems/civicationSpatialDayBridge.js");
      if(document){
        context.document=document;
        window.addEventListener=()=>{};
        document.addEventListener=()=>{};
        source=source.replace("const api = {","const api = { decorateSocialWalks,");
      }
      vm.runInContext(source,context);
      return window.CivicationSpatialDayBridge;
    },
    flow:window.CivicationDayFlow, travel:window.CivicationTravelState };
}

test("explicit museum assignment preserves the job and never starts the shift or moves the clock",()=>{
  const s=scenario();
  assert.equal(s.flow.selectMappedWorkplace("bakke"),false);
  assert.equal(s.flow.selectMappedWorkplace("munch_museet"),true);
  assert.equal(s.act().salary_tier,1);
  assert.equal(s.act().place_id,"munch_museet");
  assert.equal(s.flow.selectMappedWorkplace("nasjonalmuseet"),false);
  assert.equal(s.flow.openWorkCommute(),true);
  assert.equal(s.opened[0].place_id,"munch_museet");
  assert.equal(s.clock.currentMinutes,480);
  assert.equal(s.started(),0);
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required");
});

test("MUNCH commute reaches 09:00 while the required morning mail remains pending",()=>{
  const s=scenario(), dest=place("munch_museet");
  s.flow.selectMappedWorkplace(dest.id);
  const quote=s.travel.previewMapTravel(dest);
  assert.equal(quote.durationMinutes,60);
  assert.equal(quote.arrivalMinute,540);
  assert.equal(quote.crossesPhase,false);
  assert.equal(s.travel.takeMapTravel(dest,quote).ok,true);
  assert.equal(s.clock.phase,"morning");
  assert.equal(s.started(),0);
  assert.equal(s.travel.getState().travelLog.length,1);
  assert.equal(s.flow.goToWork().ok,true);
  assert.equal(s.clock.currentMinutes,540);
  assert.equal(s.clock.phase,"forenoon");
  assert.equal(s.flow.goToWork().reason,"workday_already_started");
  assert.equal(s.started(),1);
});

test("Min dag opens the current museum assignment without requiring the private morning scene", () => {
  const { JSDOM } = require("jsdom");
  const dom = new JSDOM('<h2 id="civiDayHeading">Min dag</h2><button id="private-choice">Mitt private valg</button>');
  const doc = dom.window.document;
  try {
    const s = scenario(undefined, doc), dest = place("munch_museet");
    const task = () => doc.querySelector("#civiMuseumCurrentTask");
    const refresh = () => s.w.dispatchEvent(new Event("civi:inboxChanged"));
    let opened = 0;
    s.w.CivicationNextActionUI = {open() { opened++; }};
    assert.equal(s.flow.selectMappedWorkplace(dest.id), true);
    assert.equal(s.travel.takeMapTravel(dest, s.travel.previewMapTravel(dest)).ok, true);
    assert.equal(s.flow.goToWork().ok, true);
    assert.equal(task(), null, "shift start itself is not a pending work case");
    s.setAction({id:"work-19", slot:"primary_work_mail", subject:"To grupper, én dør", isQueued:true});
    refresh();
    assert.match(task().textContent, /På jobb nå: To grupper, én dør/);
    assert.ok(doc.getElementById("private-choice"), "does not hide or choose the private scene");
    const button = task().querySelector("button");
    button.click();
    assert.equal(opened, 1);
    assert.equal(s.clock.currentMinutes, 540);
    assert.equal(s.started(), 1);
    s.setAction({id:"work-followup", source:"day_phase", phase:"forenoon", slot:"operational_mail",
      subject:"Følg opp spørsmålet fra gruppa", isAnswerable:true});
    refresh();
    assert.match(task().textContent, /Følg opp spørsmålet fra gruppa/);
    assert.equal(task().querySelector("button").textContent, "Fortsett arbeidsdagen");
    button.click();
    assert.equal(opened, 1, "the earlier primary shortcut cannot open the new case");
    task().querySelector("button").click();
    assert.equal(opened, 2);
    s.w.CivicationDailyMailBuilder = { getCurrentPhaseBundle: () => ({ pendingItems: [{id:"work-followup"}] }) };
    s.setAction({id:"work-followup", source:"inbox", slot:"operational_mail", isAnswerable:true,
      subject:"Følg opp spørsmålet fra gruppa"});
    refresh();
    assert.ok(task(), "the inbox projection of today's work row stays reachable");
    s.setAction({id:"private", source:"inbox", slot:"private_message", isAnswerable:true});
    button.click();
    assert.equal(opened, 2, "a stale shortcut cannot open a different action");
    refresh();
    assert.equal(task(), null);
    s.setAction({id:"work-20", slot:"primary_work_mail", isQueued:true});
    s.clock.dayIndex += 1;
    refresh();
    assert.equal(task(), null, "cannot reuse the previous day's active shift");
  } finally { dom.window.close(); }
});

test("only the selected workplace and a real current commute get the extended boundary",()=>{
  const s=scenario(), m=place("munch_museet"), n=place("nasjonalmuseet");
  s.flow.selectMappedWorkplace(m.id);
  s.setAction({slot:"other_task"});
  assert.equal(s.travel.previewMapTravel(m).reason,"phase_tasks");
  s.setAction({slot:"go_to_work",isStoryCheckpoint:true});
  assert.equal(s.travel.previewMapTravel(m).reason,"phase_tasks");
  s.setAction({slot:"go_to_work"});
  s.clock.currentMinutes=520;
  assert.equal(s.travel.previewMapTravel(n).reason,"phase_tasks");
  const later = s.travel.previewMapTravel(m);
  assert.equal(later.arrivalMinute,580);
  assert.equal(s.travel.takeMapTravel(m,later).ok,true);
  assert.equal(s.flow.goToWork().ok,true);
  assert.equal(s.clock.currentMinutes,580,"late arrival is not moved back to 09:00");
});

test("Min dag restores the home option when the saved queue becomes readable", () => {
  const { JSDOM } = require("jsdom");
  const dom = new JSDOM('<h2 id="civiDayHeading">Min dag</h2>');
  try {
    const doc = dom.window.document;
    const s = scenario(undefined, doc);
    const dest = JSON.parse(read("data/places/by/oslo/places/deichman_bjorvika.json"));
    s.clock.phase = "dinner";
    s.clock.currentMinutes = 1056;
    s.w.CivicationCalendar.getCurrentPhaseEndMinute = () => 1140;
    s.travel.setState({currentLocation:{
      placeId:dest.id, placeName:dest.name, dayIndex:s.clock.dayIndex,
      calendarMinute:1026, status:"arrived", mapCoordinates:{lat:dest.lat,lon:dest.lon}
    }});
    const card = () => doc.getElementById("civiHomeWalk");
    const refresh = type => s.w.dispatchEvent(new Event(type));
    refresh("civi:booted");
    assert.equal(card(), null, "no home option before the day queue is readable");
    let conflict = { title:"avtalen med Sara" };
    s.w.CivicationDailyMailBuilder = { inspect:()=>({ runtime:{ items:[] } }) };
    s.w.CivicationSpatialDayBridge.canTakeAfterShiftPause = () => true;
    s.w.CivicationSpatialDayBridge.homeWalkConflict = () => conflict;
    refresh("civi:dayQueueRestored");
    assert.match(card().textContent, /avtalen med Sara/);
    assert.equal(card().querySelector("button"), null, "restoration must keep the existing appointment guard");
    conflict = null;
    refresh("civi:dayQueueRestored");
    assert.match(card().textContent, /55 min til fots.*18\.31/);
    assert.equal(card().querySelector("button").textContent, "Gå hjem til Sagene");
    assert.equal(s.clock.currentMinutes, 1056);
    assert.equal(s.travel.getCurrentLocation().placeId, dest.id);
    assert.equal(s.travel.getState().travelLog.length, 0);
  } finally { dom.window.close(); }
});

test("after an explicit return home, only reaching the correct museum unlocks the next shift",()=>{
  const s=scenario(), m=place("munch_museet"), n=place("nasjonalmuseet");
  s.flow.selectMappedWorkplace(n.id);
  assert.equal(s.travel.takeMapTravel(n,s.travel.previewMapTravel(n)).ok,true);
  assert.equal(s.flow.shiftStartLabel(),"Vent til kl. 09.00 og start vakta");
  const home=s.travel.getMapHome();
  s.clock.phase="lunch"; s.clock.currentMinutes=735;
  const boundary=s.w.CivicationCalendar.getCurrentPhaseEndMinute;
  s.w.CivicationCalendar.getCurrentPhaseEndMinute=()=>900;
  assert.equal(s.travel.takeMapTravel(home,s.travel.previewMapTravel(home)).ok,true);
  s.w.CivicationCalendar.getCurrentPhaseEndMinute=boundary;
  s.clock.dayIndex+=1; s.clock.phase="morning"; s.clock.currentMinutes=480;
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required");
  const nextMorning=s.travel.previewMapTravel(n);
  assert.equal(nextMorning.fromId,home.id,"the morning starts where the previous walk ended");
  assert.equal(nextMorning.durationMinutes,54);
  assert.equal(s.travel.getState().travelLog.length,2,"a new day does not log a third arrival");
  s.travel.setState({currentLocation:{placeId:m.id, placeName:"MUNCH", dayIndex:s.clock.dayIndex, calendarMinute:480,status:"arrived",mapCoordinates:{lat:m.lat,lon:m.lon}}});
  assert.equal(s.travel.previewMapTravel(n).fromName,"MUNCH","a true same-day arrival replaces the morning origin");
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required");
  assert.equal(s.started(),0);
});

test("generic and existing real employer jobs remain unchanged",()=>{
  const generic=scenario();
  assert.equal(generic.flow.goToWork().ok,true);
  const employer=scenario({career_id:"kunst",role_key:"kunst_publikum_og_formidling",employer_context:{place_id:"other"}});
  assert.equal(employer.flow.selectMappedWorkplace("munch_museet"),false);
  assert.equal(employer.flow.goToWork().ok,true);
});

test("after a finished shift offer a nearby walk from the actual museum without charging time",()=>{
  for (const [museum, nearby] of [["munch_museet","deichman_bjorvika"],["nasjonalmuseet","radhusplassen"]]) {
    const s=scenario(), dest=JSON.parse(read(`data/places/by/oslo/places/${nearby}.json`));
    s.w.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>id===nearby?dest:null};
    s.w.CivicationCalendar.getCurrentPhaseEndMinute=()=>1320;
    s.flow.selectMappedWorkplace(museum);
    const work=place(museum);
    assert.equal(s.travel.takeMapTravel(work,s.travel.previewMapTravel(work)).ok,true);
    s.flow.goToWork();
    s.clock.phase="evening";s.clock.currentMinutes=1140;
    assert.equal(s.flow.afterShift(),null,"an unfinished shift cannot offer a walk");
    s.completeToday();
    const quote=s.travel.previewMapTravel(dest);
    const plan=s.flow.afterShift();
    assert.equal(plan.destination.id,nearby);
    assert.equal(plan.minutes,quote.durationMinutes);
    assert.equal(quote.fromId,museum);
    assert.equal(s.flow.openAfterShift(),true);
    assert.deepEqual(JSON.parse(JSON.stringify(s.opened[0])),{place_id:nearby,label:dest.name,purpose:"leisure"});
    assert.equal(s.clock.currentMinutes,1140,"opening a card does not advance time");
    assert.equal(s.travel.getState().travelLog.length,1);
    assert.equal(s.travel.takeMapTravel(dest,quote).ok,true);
    assert.equal(s.clock.currentMinutes,1140+quote.durationMinutes);
    assert.equal(s.flow.afterShift(),null,"once you leave the museum the suggestion is no longer relevant");
  }
});

test("an old arrival, unassigned job, pre-private phase or paused trip cannot suggest a walk",()=>{
  const s=scenario(), dest=JSON.parse(read("data/places/by/oslo/places/deichman_bjorvika.json"));
  s.w.CivicationHistoryGoPlaceLayer={getCatalogPlace:()=>dest};
  s.completeToday();
  s.clock.phase="evening";
  assert.equal(s.flow.afterShift(),null);
  s.clock.phase="morning";s.clock.dayIndex+=1;s.clock.currentMinutes=480;
  s.flow.selectMappedWorkplace("munch_museet");
  s.completeToday();
  s.travel.setState({currentLocation:{placeId:"munch_museet",dayIndex:19,calendarMinute:540,status:"arrived"}});
  s.clock.phase="evening";s.clock.currentMinutes=1140;
  assert.equal(s.flow.openAfterShift(),false);
  s.travel.setState({currentLocation:{placeId:"munch_museet",dayIndex:20,calendarMinute:540,status:"arrived",mapCoordinates:{lat:59.905,lon:10.756}}});
  s.clock.phase="workday";
  assert.equal(s.flow.afterShift(),null);
  s.clock.phase="evening";
  s.travel.getActiveMapTrip=()=>({leg:{}});
  assert.equal(s.flow.openAfterShift(),false);
  assert.equal(s.opened.length,0);
});

test("after-work card reuses the leisure ledger once and keeps the dinner phase",()=>{
  for (const [museum, nearby, kind, duration] of [
    ["munch_museet","deichman_bjorvika","library_read",30],
    ["nasjonalmuseet","radhusplassen","outdoor",15]
  ]) {
    const s=scenario(), work=place(museum), dest=JSON.parse(read(`data/places/by/oslo/places/${nearby}.json`));
    s.w.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>id===nearby?dest:null,getPlaces:()=>[dest]};
    s.w.CivicationCityMap={get:id=>id==="deichman_bjorvika"?{buildingTypeId:"building_library_urban",mapFunction:"learning_and_reflection_place"}:null};
    s.w.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
    const bridge=s.loadBridge();
    s.flow.selectMappedWorkplace(museum);
    assert.equal(s.travel.takeMapTravel(work,s.travel.previewMapTravel(work)).ok,true);
    s.flow.goToWork();
    s.clock.phase="dinner";s.clock.currentMinutes=1020;s.w.CivicationCalendar.getCurrentPhaseEndMinute=()=>1140;
    s.setAction({slot:"private_dinner"});
    assert.equal(bridge.afterShiftActivityHtml(nearby),"");
    s.completeToday();
    assert.equal(bridge.afterShiftActivityHtml(nearby),"","must walk to the place first");
    assert.equal(s.travel.takeMapTravel(dest,s.travel.previewMapTravel(dest)).ok,true);
    const start=s.clock.currentMinutes;
    assert.equal(s.flow.afterShiftActivity(nearby),kind);
    assert.equal(bridge.outdoorActivityQuote(nearby,kind==="outdoor"?"library_read":"library_project"),null);
    assert.match(bridge.afterShiftActivityHtml(nearby),/data-civi-outdoor-place/);
    s.w.CivicationPlayerMeetForecast={leisureArrivalWarning(end){
      assert.equal(end,s.clock.currentMinutes+duration);
      return {arrivalMinute:1097,startMinute:1080};
    }};
    const html=bridge.afterShiftActivityHtml(nearby);
    assert.match(html,/data-civi-outdoor-place/,"the warning cannot block voluntary time");
    assert.match(html,/ankomst ca. kl. 18.17, etter spillavtalen kl. 18.00/);
    assert.equal(s.clock.currentMinutes,start,"reading the card must not spend game time");
    const q=bridge.outdoorActivityQuote(nearby,kind);
    assert.equal(q.duration,duration);
    s.setAction({isTaskGate:true});
    assert.equal(bridge.completeOutdoorActivity(q).ok,false,"an intervening mandatory task takes precedence");
    s.setAction({slot:"private_dinner"});
    s.clock.cultureEventProgress={dayIndex:19};
    assert.equal(bridge.completeOutdoorActivity(q).ok,false,"a show in progress takes precedence");
    delete s.clock.cultureEventProgress;
    assert.equal(bridge.completeOutdoorActivity(q).ok,true);
    assert.equal(bridge.completeOutdoorActivity(q).ok,false);
    assert.match(bridge.afterShiftActivityHtml(nearby),/gjennomført i dag/);
    assert.equal(s.clock.currentMinutes,start+duration);
    assert.equal(s.clock.phase,"dinner");
    assert.equal(bridge.getLeisureHistory().length,1);
    const receipt=bridge.getLeisureHistory()[0];
    assert.equal(receipt.costNok,0);
    assert.equal(receipt.kind,kind);
    assert.equal(receipt.placeId,nearby);
    s.clock.dayIndex++;
    assert.equal(bridge.afterShiftActivityHtml(nearby),"");
    assert.equal(bridge.getLeisureHistory().length,1);
  }
});

function afterShiftSchedule() {
  const s=scenario(), work=place("munch_museet"), nearby="deichman_bjorvika";
  const dest=JSON.parse(read(`data/places/by/oslo/places/${nearby}.json`));
  const theatre={id:"oslo_nye_teater_hovedscenen",name:"Oslo Nye"};
  const catalog=[dest,theatre];
  s.w.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>catalog.find(p=>p.id===id),getPlaces:()=>catalog};
  s.w.CivicationCityMap={get:id=>id===nearby?{buildingTypeId:"building_library_urban",mapFunction:"learning_and_reflection_place"}:null};
  s.w.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
  s.w.CivicationCalendar.getGameDate=day=>day===19?"2026-12-09":null;
  const bridge=s.loadBridge();
  s.flow.selectMappedWorkplace(work.id);
  assert.equal(s.travel.takeMapTravel(work,s.travel.previewMapTravel(work)).ok,true);
  s.flow.goToWork();
  s.clock.phase="dinner";s.clock.currentMinutes=1020;s.w.CivicationCalendar.getCurrentPhaseEndMinute=()=>1140;
  s.setAction({slot:"private_dinner"});s.completeToday();
  assert.equal(s.travel.takeMapTravel(dest,s.travel.previewMapTravel(dest)).ok,true);
  const estimates=new Map([[nearby,0],[theatre.id,24]]);
  s.travel.estimateMapTravelMinutes=id=>estimates.get(id)??null;
  return { ...s, bridge, nearby, estimates, theatre, eventId:"oslonye_snofall_20261209" };
}

test("reloading at the library requests the catalog for optional afternoon activities",()=>{
  const s=afterShiftSchedule();
  s.clock.phase="afternoon";
  s.setAction({slot:"private_afternoon"});
  const catalog=s.w.CivicationHistoryGoPlaceLayer;
  const places=catalog.getPlaces();
  let loaded=null, requested=false;
  catalog.getPlaces=()=>loaded;
  catalog.ensureLoaded=()=>{requested=true;};
  s.w.DataHub={loadPlacesBase:async()=>places};
  assert.equal(s.bridge.nearbyLeisurePlaces().length,0);
  assert.equal(requested,true);
  loaded=places;
  const pause=s.bridge.outdoorActivityQuote(s.nearby,"outdoor");
  assert.equal(pause.duration,15);
  assert.equal(s.bridge.getLeisureHistory().length,0);
});

test("reading fits at the exact departure deadline, but not a minute later",()=>{
  for (const late of [0,1]) {
    const s=afterShiftSchedule();
    assert.equal(s.clock.currentMinutes,1026);
    // Preview is saved before the culture plan is added, at the same time and place.
    s.clock.currentMinutes+=late;
    const q=s.bridge.outdoorActivityQuote(s.nearby,"library_read");
    assert.equal(s.bridge.setCulturePlan(s.eventId,true).ok,true);
    if (late) {
      assert.match(s.bridge.afterShiftActivityHtml(s.nearby),/Ikke tid til 30 min før Snøfall\. Dra senest kl\. 17\.36/);
      assert.doesNotMatch(s.bridge.afterShiftActivityHtml(s.nearby),/data-civi-outdoor-place/);
      assert.equal(s.bridge.completeOutdoorActivity(q).ok,false,"stale click must recheck the plan");
      assert.equal(s.clock.currentMinutes,1027);
      assert.equal(s.bridge.getLeisureHistory().length,0);
      assert.equal(s.bridge.setCulturePlan(s.eventId,false).ok,true);
      assert.match(s.bridge.afterShiftActivityHtml(s.nearby),/data-civi-outdoor-place/);
    } else {
      assert.equal(s.bridge.completeOutdoorActivity(q).ok,true);
      assert.equal(s.clock.currentMinutes,1056);
      assert.equal(s.clock.currentMinutes+s.estimates.get(s.theatre.id),1080);
      assert.equal(s.bridge.getLeisureHistory().length,1);
      assert.deepEqual(Array.from(s.clock.culturePlanIds),[s.eventId]);
    }
  }
});

test("an already paid ticket is protected without a shortlist entry",()=>{
  const s=afterShiftSchedule(), event=s.bridge.cultureEventQuote(s.eventId);
  const receipt={id:`19:culture-ticket:${event.id}`,eventId:event.id,eventTitle:event.title,dayIndex:19,
    gameDateISO:event.date,eventDateISO:event.date,currency:"NOK",status:"paid",amountMinor:event.priceMinor,
    sourceUrl:event.sourceUrl,priceSourceUrl:event.priceSourceUrl};
  s.w.CivicationState.getWallet=()=>({nok_v1:{cultureTicketPurchases:[receipt]}});
  s.estimates.set(s.theatre.id,25);
  assert.equal(s.bridge.cultureEventQuote(event.id).ticketStatus,"paid");
  assert.match(s.bridge.afterShiftActivityHtml(s.nearby),/Snøfall.*17\.35/);
  assert.equal(s.bridge.outdoorActivityQuote(s.nearby,"library_read"),null);
  assert.equal(s.clock.currentMinutes,1026);
  assert.deepEqual(s.w.CivicationState.getWallet().nok_v1.cultureTicketPurchases,[receipt]);
  s.estimates.delete(s.theatre.id);
  assert.match(s.bridge.afterShiftActivityHtml(s.nearby),/Se gangtid i Min dag/);
});

test("a conflicting reading at the meeting place shows the start time",()=>{
  const s=afterShiftSchedule();
  const meeting={id:"reading",kind:"library_shared_read",placeId:s.nearby,placeName:"Deichman Bjørvika",
    friendName:"Sara",status:"accepted",dayIndex:19,phase:"dinner",startMinute:1040,endMinute:1085};
  s.w.CivicationMailEngine={getAcceptedWalkAppointments:()=>[meeting]};
  assert.match(s.bridge.afterShiftActivityHtml(s.nearby),/allerede på møtestedet.*17\.20/);
  assert.equal(s.bridge.outdoorActivityQuote(s.nearby,"library_read"),null);
});

test("a later accepted invitation can demand the earliest departure; cancellation frees the slot",()=>{
  const s=afterShiftSchedule();
  const walk={id:"a",kind:"park_walk",placeId:"park_a",placeName:"Park A",friendName:"Venn A",status:"accepted",
    dayIndex:19,phase:"dinner",startMinute:1060,endMinute:1090};
  const later={...walk,id:"b",placeId:"park_b",placeName:"Park B",friendName:"Venn B",startMinute:1085,endMinute:1115};
  let invites=[walk,later];
  s.w.CivicationMailEngine={getAcceptedWalkAppointments:()=>invites};
  s.estimates.set("park_a",4);
  s.estimates.set("park_b",31);
  assert.match(s.bridge.afterShiftActivityHtml(s.nearby),/avtalen med Venn B.*17\.34/);
  invites=[walk,{...later,status:"cancelled"}];
  const quote=s.bridge.outdoorActivityQuote(s.nearby,"library_read");
  assert.ok(quote);
  assert.equal(s.bridge.completeOutdoorActivity(quote).ok,true);
  assert.equal(s.clock.currentMinutes+s.estimates.get("park_a"),walk.startMinute);
});

test("Min dag forecasts both journeys from the museum without recording a trip",()=>{
  const s=scenario(), museum=place("munch_museet");
  const library=JSON.parse(read("data/places/by/oslo/places/deichman_bjorvika.json"));
  const cinema=JSON.parse(read("data/places/film_tv/oslo/cinemateket_oslo.json"));
  const catalog=[museum,library,cinema], eventId="cinemateket_nrk_jul_20261208";
  s.w.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>catalog.find(p=>p.id===id),getPlaces:()=>catalog};
  s.w.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
  s.w.CivicationCalendar.getGameDate=day=>day===19?"2026-12-08":null;
  let phaseEnd=540;
  s.w.CivicationCalendar.getCurrentPhaseEndMinute=()=>phaseEnd;
  const bridge=s.loadBridge();
  s.flow.selectMappedWorkplace(museum.id);
  assert.equal(s.travel.takeMapTravel(museum,s.travel.previewMapTravel(museum)).ok,true);
  s.flow.goToWork();
  s.clock.phase="dinner";s.clock.currentMinutes=1020;phaseEnd=1140;
  s.setAction({slot:"private_dinner"});
  assert.equal(bridge.setCulturePlan(eventId,true).ok,true);
  assert.equal(bridge.afterShiftRoutePlan(),null,"no routes during a shift");
  s.completeToday();
  const before=JSON.stringify(s.travel.getState());
  assert.equal(bridge.setCulturePlan(eventId,false).ok,true);
  const free=bridge.afterShiftRoutePlan();
  assert.equal(free.appointment,null);
  assert.equal(free.activity.title,"Leseøkt");
  assert.equal(free.activity.minutes,30);
  assert.equal(free.finishMinute,1056);
  phaseEnd=1056;
  assert.equal(bridge.afterShiftRoutePlan(),null,"do not offer reading through a phase boundary");
  phaseEnd=1140;
  assert.equal(bridge.setCulturePlan(eventId,true).ok,true);
  const routes=bridge.afterShiftRoutePlan();
  assert.equal(routes.appointment.placeId,cinema.id);
  assert.equal(routes.detour.firstMinutes,6);
  assert.equal(routes.detour.onwardMinutes,7);
  assert.equal(routes.activity.minutes,30);
  assert.equal(routes.detour.arrivalMinute,1063);
  assert.equal(routes.detour.ok,true);
  assert.equal(routes.direct.ok,true);
  assert.equal(routes.direct.arrivalMinute,s.travel.previewMapTravel(cinema).arrivalMinute);
  assert.ok(routes.direct.arrivalMinute<routes.detour.arrivalMinute);
  assert.equal(JSON.stringify(s.travel.getState()),before);
  assert.equal(s.clock.currentMinutes,1020);
  const dinner={id:"dinner",phase:"dinner",source_type:"daily_private_phase",
    choices:[{duration_minutes:30},{duration_minutes:20}]};
  s.w.CivicationDailyMailBuilder.inspect=()=>({runtime:{items:[{id:dinner.id,status:"delivered",event:dinner}]}});
  s.w.CivicationDayProgression.getOpenItemsForPhase=()=>[{id:dinner.id}];
  assert.equal(bridge.afterShiftRoutePlan().prep.minutes,20);
  assert.equal(bridge.afterShiftRoutePlan().detour.ok,false,"43 minutes plus minimum 20 minutes misses the film");
  assert.equal(bridge.afterShiftRoutePlan().direct.ok,true);
  s.w.CivicationDailyMailBuilder.inspect=()=>({runtime:{items:[]}});
  s.w.CivicationDayProgression.getOpenItemsForPhase=()=>[];
  s.clock.currentMinutes=1037;
  assert.equal(bridge.afterShiftRoutePlan().detour.arrivalMinute,1080);
  assert.equal(bridge.afterShiftRoutePlan().detour.ok,true);
  s.clock.currentMinutes++;
  assert.equal(bridge.afterShiftRoutePlan().detour.ok,false);
  assert.equal(bridge.afterShiftRoutePlan().direct.ok,true);
  assert.equal(s.flow.openAfterShift(),false,"a stale detour click must not open an infeasible route");
  s.clock.currentMinutes=1020;
  phaseEnd=1056;
  assert.equal(bridge.afterShiftRoutePlan().detour.ok,false,"the reading would end at the phase boundary");
  phaseEnd=1140;
  bridge.openPlannedPlace=ctx=>{s.opened.push(ctx);return true;};
  assert.equal(s.flow.openAfterShift(),true);
  assert.equal(s.travel.takeMapTravel(library,s.travel.previewMapTravel(library)).ok,true);
  assert.equal(s.travel.estimateMapTravelMinutes(cinema.id),routes.detour.onwardMinutes);
  assert.equal(bridge.afterShiftRoutePlan(),null,"the museum comparison ends once the player leaves");
});

test("a confirmed shared reading gets a walking deadline without moving the player", () => {
  const s=afterShiftSchedule();
  const plan={id:"reading",kind:"library_shared_read",placeId:s.theatre.id,placeName:"Bibliotek B",
    friendName:"Sara",status:"accepted",dayIndex:19,phase:"dinner",startMinute:1060,endMinute:1105};
  s.w.CivicationMailEngine={getAcceptedWalkAppointments:()=>[plan]};
  const appointment=()=>s.bridge.acceptedSocialWalks()[0];
  const quote=()=>s.bridge.socialDepartureQuote(appointment());
  const state=JSON.stringify(s.travel.getState());
  assert.equal(quote().walking,24);
  assert.equal(quote().latestDeparture,1036);
  s.clock.currentMinutes=1036;
  assert.equal(quote().latestDeparture,s.clock.currentMinutes,"exact departure still works");
  s.clock.currentMinutes=1037;
  assert.ok(quote().latestDeparture<s.clock.currentMinutes,"the deadline is already past");
  s.estimates.delete(plan.placeId);
  assert.equal(quote(),null,"a missing walking estimate cannot yield a made-up deadline");
  s.estimates.set(plan.placeId,24);
  s.travel.getActiveMapTrip=()=>({leg:{}});
  assert.equal(quote(),null,"do not start another route while travelling");
  s.travel.getActiveMapTrip=()=>null;
  s.clock.currentMinutes=1061;
  assert.equal(quote(),null,"a missed meeting no longer has a departure deadline");
  s.clock.currentMinutes=1026;
  assert.equal(s.bridge.socialDepartureQuote({...appointment(),status:"proposed"}),null);
  assert.equal(s.bridge.socialDepartureQuote({...appointment(),completed:true}),null);
  assert.equal(s.bridge.socialDepartureQuote({...appointment(),dayIndex:20}),null);
  assert.equal(JSON.stringify(s.travel.getState()),state,"estimates never book or move the player");
});

test("an accepted future park walk shows a map preview and no same-day actions",t=>{
  const s=scenario();
  const walk={id:"jonas-park",dayIndex:20,kind:"park_walk",status:"accepted",placeName:"St. Hanshaugen park",
    friendName:"Jonas Eide",startMinute:960,placeId:"st_hanshaugen_park"};
  s.w.CivicationMailEngine={getStarterWalkInvitations:()=>[walk]};
  const { JSDOM }=require("jsdom");
  const dom=new JSDOM('<main id="civiDayPlaces"></main>');
  t.after(()=>dom.window.close());
  const doc=dom.window.document,bridge=s.loadBridge(doc);
  assert.equal(bridge.decorateSocialWalks(),true);
  const row=doc.querySelector("#civiSpatialSocialWalks li");
  assert.match(row.textContent,/Spilldag 20 · kl. 16.00 · St. Hanshaugen park/);
  assert.deepEqual([...row.querySelectorAll("button")].map(b=>b.dataset.civiWalkAction),["map"]);
  assert.equal(row.querySelector("button").dataset.civiWalkId,walk.id);
  walk.status="declined";
  bridge.decorateSocialWalks();
  assert.equal(doc.querySelector("#civiSpatialSocialWalks"),null);
});

test("shared reading warns about an independent player arrival without blocking or changing either plan",t=>{
  const s=scenario(), placeId="deichman_bjorvika";
  const dest=JSON.parse(read(`data/places/by/oslo/places/${placeId}.json`));
  Object.assign(s.clock,{phase:"lunch",currentMinutes:840});
  s.w.CivicationCalendar.getCurrentPhaseEndMinute=()=>900;
  s.setAction({slot:"private_lunch"});
  s.w.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>id===placeId?dest:null,getPlaces:()=>[dest]};
  s.w.CivicationCityMap={get:id=>id===placeId?{buildingTypeId:"building_library_urban",mapFunction:"learning_and_reflection_place"}:null};
  s.w.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
  const reading={id:"local-reading",dayIndex:19,kind:"library_shared_read",status:"accepted",phase:"lunch",
    startMinute:850,endMinute:895,placeId,placeName:"Deichman Bjørvika",friendName:"Sara"};
  s.w.CivicationMailEngine={getAcceptedWalkAppointments:()=>[reading]};
  s.w.CivicationTravelState.getCurrentLocation=()=>({status:"arrived",dayIndex:19,placeId,calendarMinute:841});
  s.w.CivicationTravelState.estimateMapTravelMinutes=id=>id===placeId?0:null;
  let gameMeeting=900;
  s.w.CivicationPlayerMeetForecast={leisureArrivalWarning(end){
    assert.equal(end,895);
    return end+36>gameMeeting?{arrivalMinute:end+36,startMinute:gameMeeting}:null;
  }};
  const { JSDOM } = require("jsdom");
  const dom = new JSDOM('<main id="civiDayPlaces"></main><button id="outside">Et annet valg</button>');
  t.after(()=>dom.window.close());
  const doc=dom.window.document;
  const panel=doc.getElementById("civiDayPlaces");
  const complete=()=>panel.querySelector('[data-civi-walk-action="complete"]');
  const bridge=s.loadBridge(doc);
  s.clock.currentMinutes=850;
  assert.equal(bridge.decorateSocialWalks(),true);
  const html=panel.firstElementChild.innerHTML;
  assert.match(html,/Med felles lesing blir anslått ankomst kl. 15.31, etter spillavtalen kl. 15.00/);
  assert.match(html,/data-civi-walk-action="complete" aria-describedby="civiSharedReadingMeetWarning-0"/);
  assert.equal(s.clock.currentMinutes,850);
  assert.equal(reading.status,"accepted");
  complete().focus();
  assert.equal(doc.activeElement,complete());
  gameMeeting=931;
  assert.equal(bridge.decorateSocialWalks(),true);
  assert.doesNotMatch(panel.firstElementChild.innerHTML,/data-civi-player-meet-social-warning/);
  assert.match(panel.firstElementChild.innerHTML,/data-civi-walk-action="complete"/);
  assert.equal(doc.activeElement,complete(),"an agenda refresh keeps focus on the same reading action");
  assert.equal(complete().hasAttribute("aria-describedby"),false);
  const outside=doc.getElementById("outside");
  outside.focus();
  gameMeeting=900;
  assert.equal(bridge.decorateSocialWalks(),true);
  assert.equal(doc.activeElement,outside,"a refresh does not steal focus from another control");

});

const cleaning = {career_id:"naeringsliv",role_key:"renholder",title:"Renholder",
  threshold:8,brand_id:null,employer_context:null};
const lilleborg = () => JSON.parse(read("data/places/naeringsliv/oslo/places_naeringsliv/lilleborg_fabrikker.json"));
const myralokka = () => JSON.parse(read("data/places/natur/oslo/places_oslo_natur_akerselvarute/myralokka.json"));

test("Renholder can choose a simulated workplace without changing the employment terms", () => {
  const s=scenario({...cleaning});
  assert.equal(s.flow.mappedWorkplace(),null);
  assert.equal(s.flow.selectMappedWorkplace("munch_museet"),false);
  assert.equal(s.flow.selectMappedWorkplace("lilleborg_fabrikker"),true);
  assert.equal(s.act().threshold,8);
  assert.equal(s.act().title,"Renholder");
  assert.equal(s.act().brand_id,null);
  assert.equal(s.act().employer_context.source,"renholder_commute_pilot");
  assert.equal(s.flow.openWorkCommute(),true);
  assert.equal(s.opened[0].place_id,"lilleborg_fabrikker");
  assert.equal(s.clock.currentMinutes,480,"selecting or opening the workplace does not move time");
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required");
  assert.equal(s.travel.getState().travelLog.length,0);
  const destination=lilleborg(), quote=s.travel.previewMapTravel(destination);
  assert.equal(quote.fromName,"Sagene");
  assert.equal(quote.durationMinutes,14);
  assert.equal(quote.arrivalMinute,494);
  assert.equal(s.travel.takeMapTravel(destination,quote).ok,true);
  assert.equal(s.flow.shiftStartLabel(),"Vent til kl. 09.00 og start vakta");
  assert.equal(s.flow.goToWork().ok,true);
  assert.equal(s.clock.currentMinutes,540);
  assert.equal(s.flow.goToWork().reason,"workday_already_started");
  assert.equal(s.started(),1);
  s.clock.phase="morning";s.clock.dayIndex++;s.clock.currentMinutes=480;
  assert.equal(s.travel.getCurrentLocation().placeId,s.travel.getMapHome().id);
  assert.equal(s.flow.goToWork().reason,"workplace_arrival_required",
    "an arrival yesterday cannot open today's shift");
  assert.equal(s.started(),1);
  assert.equal(s.travel.getState().travelLog.length,1,"the new day is not a logged journey");
  const nextQuote=s.travel.previewMapTravel(destination);
  assert.equal(nextQuote.fromId,s.travel.getMapHome().id);
  assert.equal(nextQuote.durationMinutes,14);
  assert.equal(nextQuote.arrivalMinute,494);
  assert.equal(s.travel.takeMapTravel(destination,nextQuote).ok,true);
  assert.equal(s.travel.getState().travelLog.at(-1).previousLocation.placeId,s.travel.getMapHome().id);
  assert.equal(s.flow.goToWork().ok,true);
  assert.equal(s.clock.currentMinutes,540);
  assert.equal(s.started(),2);
  assert.equal(s.travel.getState().travelLog.length,2,"one journey per chosen commute");
});

test("old and explicitly assigned cleaning jobs are not silently redirected", () => {
  for(const job of [cleaning,{...cleaning,place_id:"different"},
      {...cleaning,brand_id:"different"},{...cleaning,employer_id:"different"},
      {...cleaning,employer_context:{placeId:"different"}}]) {
    const s=scenario(job);
    if(job!==cleaning) assert.equal(s.flow.selectMappedWorkplace("lilleborg_fabrikker"),false);
    assert.equal(s.flow.mappedWorkplace(),null);
    assert.equal(s.flow.goToWork().ok,true);
    assert.equal(s.act(),job);
  }
});

test("a finished Lilleborg shift unlocks a nearby free outdoor pause, not a second shift", () => {
  const s=scenario(cleaning), work=lilleborg(), park=myralokka();
  const catalog=[work,park];
  s.w.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>catalog.find(p=>p.id===id),getPlaces:()=>catalog};
  s.w.CivicationDailyMailBuilder={inspect:()=>({runtime:{items:[]}})};
  const bridge=s.loadBridge();
  s.flow.selectMappedWorkplace(work.id);
  assert.equal(s.travel.takeMapTravel(work,s.travel.previewMapTravel(work)).ok,true);
  assert.equal(s.flow.goToWork().ok,true);
  assert.equal(s.flow.afterShift(),null);
  s.completeToday();s.clock.phase="dinner";s.clock.currentMinutes=1020;
  s.w.CivicationCalendar.getCurrentPhaseEndMinute=()=>1140;
  assert.equal(s.flow.afterShift().destination.id,park.id);
  s.setAction({slot:"lunch_task",isTaskGate:true});
  assert.equal(s.flow.afterShift(),null,"do not recommend the park until a required task is handled");
  assert.equal(s.flow.openAfterShift(),false);
  s.setAction({slot:"private_lunch"});
  bridge.openPlannedPlace=ctx=>{ s.opened.push(ctx); return true; };
  assert.ok(s.flow.afterShift().minutes>0&&s.flow.afterShift().minutes<15);
  assert.equal(s.flow.openAfterShift(),true);
  assert.equal(s.travel.getState().travelLog.length,1);
  const walk=s.travel.previewMapTravel(park);
  assert.equal(s.travel.takeMapTravel(park,walk).ok,true);
  const activity=bridge.outdoorActivityQuote(park.id,"outdoor");
  assert.ok(activity);
  assert.equal(bridge.completeOutdoorActivity(activity).ok,true);
  assert.equal(bridge.completeOutdoorActivity(activity).ok,false);
  assert.equal(bridge.getLeisureHistory().length,1);
  assert.equal(bridge.getLeisureHistory()[0].costNok,0);
  assert.equal(s.clock.currentMinutes,walk.arrivalMinute+15);
  assert.equal(s.started(),1);
});
