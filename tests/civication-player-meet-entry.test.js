const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const entry = "js/Civication/ui/CivicationPlayerMeetEntry.js";
const scripts = ["js/social/HGSocialMeetAdapter.js", "js/social/HGSocialMeetUI.js", entry];
const id = "8397eaf5-690f-4df6-884d-57ec2c9ec8a4";

function scenario(mode) {
  // Use the actual Civication entry and Møtes UI. Stub only the network client,
  // never sign into or contact a real player in an automated test.
  const html = read("Civication.html");
  for (const file of scripts) assert.ok(html.includes(file));
  const dom = new JSDOM(html, { url:"http://localhost/Civication.html", runScripts:"outside-only", pretendToBeVisual:true });
  const w = dom.window;
  let state = "pending";
  const calls = [];
  const day = { dayIndex:3, currentMinutes:570, placeId:"at_home" };
  w.CivicationCalendar = { getClock:()=>day, setClock(){ throw Error("No game-clock writes"); } };
  w.CivicationMailEngine = { sendMail(){ throw Error("Not private game mail"); } };
  w.HG_Spotmeeting = { getSpotmeetingInbox(){ throw Error("Demo is never a player"); } };
  const row = () => ({ id, state, counterpart_display_name:"Ada (testkonto)",
    context_type:"place", context_id:"st_hanshaugen_park", context_title:"St. Hanshaugen", version:1 });
  if (mode !== "disabled") w.HG_SOCIAL_MEET_BACKEND = "fastapi";
  w.HG_SocialMeetFastApiClient = {
    health:()=>({ ok:true, enabled:true }),
    async listInbox(query) {
      calls.push(["list",query.limit]);
      if (mode === "unauthenticated") return { ok:false, reason:"not_authenticated" };
      return { ok:true, data:{ invites:[row()] }};
    },
    async transitionInvite(invite, action) {
      calls.push([action,invite]); state = "accepted";
      return { ok:true, data:row() };
    }
  };
  for (const file of scripts) vm.runInContext(read(file), dom.getInternalVMContext(), {filename:file});
  return {
    dom, calls, day,
    document:w.document,
    tick:()=>new Promise(resolve=>w.setTimeout(resolve,0))
  };
}

test("Min dag opens the existing signed-in inbox, with no local game effects", async () => {
  const app = scenario("configured");
  try {
    const button = app.document.getElementById("btnCiviPlayerMeet");
    assert.deepEqual(app.calls, []);
    button.click();
    await app.tick();
    const sheet = app.document.getElementById("hgSocialMeetSheet");
    assert.equal(sheet.hidden, false);
    assert.match(sheet.textContent,/Ada \(testkonto\)/);
    assert.deepEqual(app.calls,[["list",100]]);
    sheet.querySelector('[data-hg-social-meet-action="accept"]').click();
    await app.tick();
    assert.equal(app.calls.filter(([action,ref])=>action==="accept"&&ref===id).length,1);
    assert.match(sheet.textContent,/Privat chat/);
    sheet.querySelector('[data-hg-social-meet-close]').click();
    await app.tick();
    assert.equal(sheet.hidden,true);
    assert.equal(app.document.activeElement,button);
    assert.deepEqual(app.day,{ dayIndex:3,currentMinutes:570,placeId:"at_home" });
  } finally { app.dom.window.close(); }
});

test("Min dag does not present demo or disabled server state as another player", async () => {
  const app = scenario("disabled");
  try {
    app.document.getElementById("btnCiviPlayerMeet").click();
    await app.tick();
    assert.equal(app.document.getElementById("hgSocialMeetSheet"), null);
    assert.match(app.document.getElementById("civiPlayerMeetStatus").textContent,/ikke koblet/);
    assert.deepEqual(app.calls,[]);
  } finally { app.dom.window.close(); }
});

test("Without authentication, Møtes shows the login requirement instead of game profiles", async () => {
  const app = scenario("unauthenticated");
  try {
    app.document.getElementById("btnCiviPlayerMeet").click();
    await app.tick();
    const sheet=app.document.getElementById("hgSocialMeetSheet");
    assert.match(sheet.textContent,/Logg inn med AHA/);
    assert.doesNotMatch(sheet.textContent,/Ada/);
  } finally { app.dom.window.close(); }
});

test("Spillavtaler use opt-in profiles, server state and their own date", async () => {
  const html = read("Civication.html");
  const dom = new JSDOM(html,{url:"http://localhost/Civication.html",runScripts:"outside-only",pretendToBeVisual:true});
  const w=dom.window, d=w.document, el=id=>d.getElementById(id);
  const wait=()=>new Promise(resolve=>w.setTimeout(resolve,15));
  const profile="8bbd33d3-d93f-423a-a4f3-550ee304ac2f";
  const clock={dayIndex:3,currentMinutes:570};
  let walking=null, requestedParkCatalog=0;
  let pendingChoice=false;
  let advancedWithoutTravel=0;
  let quoteBlocked=false;
  const opened=[];
  const game=w.document.getElementById("civiGameMeet");
  const event="hg:spotmeetingChanged";
  let row=null, sent=0, matches=0, acceptKey=null, version=null, auth=true;
  const physical={inviteId:"6a0032c2-e751-41e9-b168-db97d0581da4",state:"accepted",
    context:{contextType:"place",contextId:"st_hanshaugen_park",title:"Virkelig treff"},actorCanAct:{canCancel:true}};
  w.HG_SOCIAL_MEET_BACKEND="fastapi";
  w.CivicationTravelState={estimateMapTravelMinutes(place){
    assert.equal(place,"st_hanshaugen_park");
    return walking;
  }, previewMapTravel(place){
    assert.equal(place.id,"st_hanshaugen_park");
    return {ok:!pendingChoice&&!quoteBlocked,arrivalMinute:clock.currentMinutes+walking,
      reason:pendingChoice?"phase_tasks":quoteBlocked?"other_trip":null};
  }};
  w.CivicationHistoryGoPlaceLayer={getPlaces:()=>walking===null?null:[],
    getCatalogPlace:id=>walking===null?null:{id},ensureLoaded(){requestedParkCatalog++;}};
  w.CivicationSpatialDayBridge={openPlannedPlace(...args){opened.push(args);return true;}};
  w.CivicationDayProgression = {
    inspect:()=>({canAdvance:!pendingChoice}),
    async advancePhaseIfReady(){
      advancedWithoutTravel++;
      await wait();
      clock.currentMinutes=960;
      return {advanced:true};
    }
  };
  w.CivicationCalendar={
    getClock:()=>clock,
    getCurrentPhaseEndMinute:()=>960,
    getGameDate:day=>new Date(Date.UTC(2026,11,5+day)).toISOString().slice(0,10),
    setClock(){throw Error("Invite did not change time");}
  };
  w.HG_SocialMeetFastApiClient={
    health:()=>({ok:true,enabled:true}),
    async listInbox(q){
      if(!auth)return {ok:false,reason:"not_authenticated"};
      return {ok:true,data:{invites:[physical,row,row].filter(x=>x&&(!q.state||q.state===x.state))}};
    },
    async discoverCandidates(p){
      assert.equal(p.mode,"match");
      assert.equal(p.context.contextType,"place");
      matches++;
      return {ok:true,data:{candidates:[{profile:{profileId:profile,displayName:"Ada"}}]}};
    },
    async createInvite(p){
      sent++;
      assert.equal(p.recipientProfileId,profile);
      assert.equal(p.context.contextType,"civication");
      assert.equal(p.context.contextId,"st_hanshaugen_park:2026-12-09:0980");
      assert.doesNotMatch(JSON.stringify(p),/latitude|longitude|liveLocation|userPosition/);
      row={inviteId:id,state:"pending",counterpartDisplayName:"Ada",context:p.context,
        version:4,actorCanAct:{canAccept:false,canCancel:true}};
      return {ok:true,data:row};
    },
    async transitionInvite(key,action,v){
      acceptKey=key;version=v;
      row={...row,state:action==="accept"?"accepted":"cancelled",version:v+1,
        actorCanAct:{canCancel:action==="accept"}};
      return {ok:true,data:row};
    }
  };
  try {
    for(const file of scripts) vm.runInContext(read(file),dom.getInternalVMContext(),{filename:file});
    game.open=true;
    el("btnCiviGameMeetFind").click();
    await wait();
    assert.equal(matches,1);
    assert.equal(sent,0);
    assert.equal(el("civiGameMeetForm").hidden,false);
    el("civiGameMeetPlayer").value=profile;
    el("civiGameMeetForm").requestSubmit();
    await wait();
    assert.equal(sent,1);
    assert.match(el("civiGameMeetStatus").textContent,/først når/);
    assert.equal(el("civiGameMeetAgenda").children.length,0);
    el("btnCiviGameMeetInbox").click();
    await wait();
    let sheet=el("hgSocialMeetSheet");
    assert.doesNotMatch(sheet.textContent,/Virkelig treff/);
    assert.equal(sheet.querySelector('[data-hg-social-meet-action="accept"]'),null,"sender cannot accept");
    // Same server-backed row as seen by the recipient's session.
    row.actorCanAct={canAccept:true,canDecline:true};
    await w.HG_SocialMeetUI.open({filter:"civication"});
    sheet.querySelector('[data-hg-social-meet-action="accept"]').click();
    await wait();
    assert.equal(acceptKey,id);
    assert.equal(version,4);
    assert.doesNotMatch(sheet.textContent,/Privat chat|Marker gjennomført/);
    assert.equal(el("civiGameMeetAgenda").children.length,1,"one server ID, one agenda row");
    assert.match(el("civiGameMeetAgenda").textContent,/Spilldag 4 · 16.20/);
    const mapButton=()=>el("civiGameMeetAgenda").querySelector("[data-civi-game-meet-map]");
    const reminder=()=>el("civiGameMeetToday").textContent;
    assert.equal(reminder(),"","tomorrow's agreement does not show as today's");
    assert.equal(mapButton(),null,"tomorrow's agreement cannot open today's route");
    clock.dayIndex=4;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.doesNotMatch(el("civiGameMeetAgenda").textContent,/Dra senest/);
    assert.equal(requestedParkCatalog,1,"departure estimate can load before opening the map");
    mapButton().focus();
    walking=22;
    w.dispatchEvent(new w.Event("civi:placeCatalogLoaded"));
    assert.match(el("civiGameMeetAgenda").textContent,/Dra senest 15.58/);
    assert.equal(d.activeElement,mapButton(),"loading the catalog preserves focus");
    const advisory=end=>JSON.parse(JSON.stringify(w.CivicationPlayerMeetForecast.leisureArrivalWarning(end)));
    assert.equal(advisory(958),null,"leaving exactly on the deadline is fine");
    assert.deepEqual(advisory(959),{arrivalMinute:981,startMinute:980});
    w.CivicationTravelState.estimateWalkBetweenPlaces=(from,to)=>{
      assert.equal(from,"civi_home_sagene");assert.equal(to,"st_hanshaugen_park");return 30;
    };
    const warning=w.CivicationPlayerMeetForecast.leisureArrivalWarning;
    assert.equal(warning(950,"civi_home_sagene"),null,"the exact deadline from home still fits");
    assert.deepEqual({...warning(951,"civi_home_sagene")},{arrivalMinute:981,startMinute:980});
    assert.equal(advisory(951),null,"an activity that stays put still uses current walking time");
    assert.equal(advisory(570),null,"a nonfuture leisure end is not a forecast");
    game.open=false;
    await wait();
    assert.match(reminder(),/I dag kl. 16.20 · Dra senest 15.58/);
    assert.equal(mapButton(),null,"a collapsed reminder does not create another map button");
    game.open=true;
    await wait();
    clock.currentMinutes=958;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.match(el("civiGameMeetAgenda").textContent,/Dra senest 15.58/);
    pendingChoice=true;
    w.dispatchEvent(new w.Event("civi:dayReady"));
    assert.match(reminder(),/Dra senest 15.58.*Ta valget i Min dag før du går/);
    assert.match(el("civiGameMeetAgenda").textContent,/Ta valget i Min dag før du går/);
    pendingChoice=false;
    w.dispatchEvent(new w.Event("civi:lifestoryChanged"));
    assert.doesNotMatch(reminder(),/Ta valget/);
    assert.match(reminder(),/Du kan gå nå/);
    const choiceSection=el("civiGameMeetDepartureChoice"), skip=el("btnCiviGameMeetAdvance"),
      walkNow=el("btnCiviGameMeetWalk");
    assert.equal(choiceSection.hidden,false);
    assert.match(el("civiGameMeetDepartureNote").textContent,/rekker du ikke avtalen/);
    quoteBlocked=true;
    w.dispatchEvent(new w.Event("civi:travelStateUpdated"));
    assert.equal(choiceSection.hidden,true,"a different active trip makes this route unavailable");
    skip.click();
    assert.equal(advancedWithoutTravel,0,"a stale action cannot advance");
    quoteBlocked=false;
    w.dispatchEvent(new w.Event("civi:travelStateUpdated"));
    walkNow.click();
    assert.equal(opened.length,1);
    assert.equal(clock.currentMinutes,958,"opening the map is free");
    opened.length=0;
    skip.focus();
    skip.click();
    skip.dispatchEvent(new w.Event("click"));
    await new Promise(resolve=>w.setTimeout(resolve,40));
    assert.equal(advancedWithoutTravel,1,"only one canonical phase advance");
    assert.equal(choiceSection.hidden,true);
    assert.equal(opened.length,0,"skipping does not start a trip");
    assert.equal(clock.currentMinutes,960);
    assert.equal(w.document.activeElement,game.querySelector("summary"));
    assert.match(reminder(),/For sent å gå nå/);
    clock.currentMinutes=958;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    const depart = w.CivicationPlayerMeetForecast.departureBeforePhase;
    assert.deepEqual({...depart(958)},{arrivalMinute:980,startMinute:980},"exact deadline is still reachable");
    assert.equal(depart(957),null,"cannot depart in the past");
    assert.equal(depart(959),null,"too late after a longer choice");
    assert.deepEqual({...w.CivicationPlayerMeetForecast.leisureArrivalWarning(959)},
      {arrivalMinute:981,startMinute:980});
    pendingChoice=true;
    w.dispatchEvent(new w.Event("civi:inboxChanged"));
    assert.match(reminder(),/Ta valget/);
    clock.currentMinutes=959;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.match(el("civiGameMeetAgenda").textContent,/For sent å gå nå/);
    assert.match(reminder(),/For sent å gå nå/);
    assert.doesNotMatch(reminder(),/Ta valget/);
    assert.equal(depart(959),null,"a missed departure must not hold the day");
    mapButton().click();
    assert.equal(opened.length,1);
    assert.equal(opened[0].length,1,"map navigation cannot receive an invitation ID as a local activity");
    assert.deepEqual({...opened[0][0]},{place_id:"st_hanshaugen_park",label:"St. Hanshaugen park",purpose:"meeting"});
    assert.deepEqual(clock,{dayIndex:4,currentMinutes:959});
    walking=0;
    w.dispatchEvent(new w.Event("updateProfile"));
    assert.match(el("civiGameMeetAgenda").textContent,/Du er på møtestedet/);
    clock.currentMinutes=981;
    mapButton().click();
    assert.equal(opened.length,1,"stale button cannot reopen an expired meeting");
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.equal(mapButton(),null);
    assert.equal(reminder(),"","past appointments stop reminding");
    clock.currentMinutes=570;
    clock.dayIndex=3;
    w.dispatchEvent(new w.Event("updateProfile"));
    el("btnCiviPlayerMeet").click();
    await wait();
    assert.match(sheet.textContent,/Virkelig treff/);
    assert.doesNotMatch(sheet.textContent,/Civication · Kun i spillet/);
    el("btnCiviGameMeetInbox").click();
    await wait();
    sheet.querySelector('[data-hg-social-meet-action="cancel"]').click();
    await wait();
    assert.equal(el("civiGameMeetAgenda").children.length,0);
    game.open=false;
    await wait();
    clock.dayIndex=4;
    row.state="accepted";
    w.dispatchEvent(new w.Event("civi:dayCalendarReady"));
    await wait();
    assert.match(reminder(),/I dag kl. 16.20 · Du er på møtestedet/,"initial fetch can populate a closed disclosure");
    auth=false;
    w.dispatchEvent(new w.CustomEvent("aha:auth-ready",{detail:{signed_in:false}}));
    await wait();
    assert.equal(reminder(),"","signed-out sessions cannot see the last player's reminder");
    assert.equal(advisory(981),null,"unreadable agreements must not produce advice");
    clock.dayIndex=3;
    w.dispatchEvent(new w.CustomEvent(event));
    await wait();
    assert.equal(el("civiGameMeetAgenda").children.length,0);
    assert.deepEqual(clock,{dayIndex:3,currentMinutes:570});
  } finally { dom.window.close(); }
});

test("Min dag keeps elapsed agreements readable today without reminding, routing or recording attendance", async () => {
  const dom=new JSDOM(read("Civication.html"),{url:"http://localhost/Civication.html",runScripts:"outside-only",pretendToBeVisual:true});
  const w=dom.window, d=w.document, el=id=>d.getElementById(id);
  const wait=()=>new Promise(resolve=>w.setTimeout(resolve,15));
  const clock={dayIndex:4,currentMinutes:976}, date="2026-12-09";
  const laterId="6a0032c2-e751-41e9-b168-db97d0581da4";
  const accepted=(inviteId,minute,name)=>({inviteId,status:"accepted",targetDisplayName:name,
    context:{contextType:"civication",contextId:"st_hanshaugen_park:"+date+":"+minute}});
  let rows=[accepted(laterId,"0989","Testprofil B"),accepted(id,"0980","Testprofil A")];
  let previews=0, writes=0;
  w.CivicationCalendar={getClock:()=>clock,getCurrentPhaseEndMinute:()=>982,
    getGameDate:day=>new Date(Date.UTC(2026,11,5+day)).toISOString().slice(0,10)};
  w.CivicationTravelState={estimateMapTravelMinutes:()=>8,previewMapTravel:()=>({ok:true,arrivalMinute:clock.currentMinutes+8})};
  w.CivicationHistoryGoPlaceLayer={getCatalogPlace:()=>({id:"st_hanshaugen_park"})};
  w.CivicationDayProgression={inspect:()=>({canAdvance:true}),advancePhaseIfReady(){writes++;}};
  w.CivicationSpatialDayBridge={openPlannedPlace(){previews++;return true;}};
  w.HG_SocialMeetBackend={backendMode:()=>"fastapi",listInvites:async()=>({ok:true,invites:rows}),
    transitionInvite(){writes++;throw Error("Min dag does not change agreements");}};
  try {
    vm.runInContext(read(entry),dom.getInternalVMContext(),{filename:entry});
    const game=el("civiGameMeet"), agenda=el("civiGameMeetAgenda"), reminder=el("civiGameMeetToday");
    game.open=true;
    w.dispatchEvent(new w.Event("hg:spotmeetingChanged"));
    await wait();
    const [first,second]=agenda.children;
    assert.match(first.textContent,/16.20.*Testprofil A/);
    assert.match(second.textContent,/16.29.*Testprofil B/);
    assert.match(first.textContent,/For sent å gå nå/);
    assert.match(second.textContent,/Dra senest 16.21.*Du kan gå nå/);
    assert.match(el("civiGameMeetDepartureNote").textContent,/avtalen kl. 16.29/);
    const forecast=w.CivicationPlayerMeetForecast;
    assert.equal(forecast.leisureArrivalWarning(981),null,"an activity does not cause an already missed departure");
    assert.deepEqual({...forecast.leisureArrivalWarning(982)},{arrivalMinute:990,startMinute:989});
    clock.currentMinutes=980;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.doesNotMatch(agenda.children[0].textContent,/passert/,"the exact scheduled minute is still current");
    agenda.children[0].querySelector("button").focus();
    clock.currentMinutes=981;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.match(reminder.textContent,/16.29/);
    assert.equal(agenda.children.length,2,"the earlier agreement remains visible today");
    assert.match(agenda.children[0].textContent,/16.20.*Testprofil A.*Tidspunktet har passert/);
    assert.doesNotMatch(agenda.children[0].textContent,/Dra senest|For sent å gå|Gjennomført|Oppmøte registrert/);
    assert.equal(agenda.children[0].querySelector("button"),null);
    assert.equal(d.activeElement,el("btnCiviGameMeetInbox"),"expired map control returns focus to the inbox");
    agenda.children[1].querySelector("button").click();
    assert.equal(previews,1);
    clock.currentMinutes=982;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.equal(forecast.leisureArrivalWarning(985),null,"no stale penalty after both departures are missed");
    assert.equal(el("civiGameMeetDepartureChoice").hidden,true);
    clock.currentMinutes=990;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.equal(reminder.textContent,"");
    assert.equal(agenda.querySelectorAll("button").length,0);
    assert.equal(agenda.children.length,2);
    rows=rows.slice(0,1);
    w.dispatchEvent(new w.Event("hg:spotmeetingChanged"));
    await wait();
    assert.equal(agenda.children.length,1,"server cancellation still removes the agreement");
    clock.dayIndex=5;
    clock.currentMinutes=480;
    w.dispatchEvent(new w.Event("civi:dayPhaseChanged"));
    assert.equal(agenda.children.length,0,"yesterday is not copied into the new day");
    assert.equal(writes,0);
  } finally { dom.window.close(); }
});
