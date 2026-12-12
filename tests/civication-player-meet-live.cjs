// Driven by the disposable PostgreSQL test. Uses the real HTTP client/UI;
// the only supplied browser dependency is the local test account's JWT.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");
const read = name => fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const config = JSON.parse(fs.readFileSync(0,"utf8"));
const base = new URL(config.base);
const park = JSON.parse(read("data/places/by/oslo/places/st_hanshaugen_park.json"));
assert.equal(base.hostname,"127.0.0.1");

function player(token, dayIndex) {
  const dom=new JSDOM(read("Civication.html"),{
    url:base.origin+"/Civication.html",runScripts:"outside-only",pretendToBeVisual:true
  });
  const w=dom.window,d=w.document;
  const day={dayIndex,currentMinutes:900,phase:"afternoon"};
  w.fetch=(url,opts)=>{
    assert.equal(new URL(url).origin,base.origin,"no requests leave loopback");
    return fetch(url,opts);
  };
  w.HG_SOCIAL_MEET_API={enabled:true,baseUrl:base.origin};
  w.HG_SOCIAL_MEET_BACKEND="fastapi";
  w.HG_SocialMeetSupabaseClient={getClient:()=>({ok:true,client:{auth:{
    getSession:async()=>({data:{session:{access_token:token}}})
  }}})};
  w.CivicationCalendar={
    getClock:()=>day,
    getGameDate:n=>new Date(Date.UTC(2026,11,n)).toISOString().slice(0,10),
    getCurrentPhaseEndMinute:()=>1020,
    advanceByMinutes:minutes=>{day.currentMinutes+=minutes;return {...day};},
    setClock:()=>assert.fail("the trip should not need to roll back the game clock")
  };
  w.CivicationHistoryGoPlaceLayer={getCatalogPlace:id=>id===park.id?park:null};
  let opened=null;
  w.CivicationSpatialDayBridge={openPlannedPlace(request){
    assert.deepEqual({...request},{place_id:park.id,label:park.name,purpose:"meeting"});
    opened=park;
    return true;
  }};
  for(const script of ["dist/web/hgSocialMeetFastApiClient.js","js/social/HGSocialMeetAdapter.js",
    "js/social/HGSocialMeetUI.js","js/Civication/core/CivicationTravelState.js","js/Civication/ui/CivicationPlayerMeetEntry.js"]){
    vm.runInContext(read(script),dom.getInternalVMContext(),{filename:script});
  }
  const el=id=>d.getElementById(id);
  const sheet=()=>el("hgSocialMeetSheet");
  const status=()=>el("civiGameMeetStatus").textContent;
  const agenda=()=>el("civiGameMeetAgenda");
  // The visual map is outside JSDOM; confirm its quote through the real travel
  // state only after the agreement's own map button opened the park.
  const walk=()=>{
    assert.equal(opened,park,"the agreement first opens its own map destination");
    const travel=w.CivicationTravelState;
    return travel.takeMapTravel(opened,travel.previewMapTravel(opened));
  };
  const snapshot=()=>JSON.parse(JSON.stringify({clock:day,travel:w.CivicationTravelState.getState()}));
  return {dom,w,d,day,el,sheet,status,agenda,walk,snapshot};
}

async function until(fn, reason) {
  const deadline=Date.now()+6000;
  while(Date.now()<deadline){
    const value=fn();
    if(value) return value;
    await new Promise(resolve=>setTimeout(resolve,30));
  }
  assert.fail(reason());
}
const action=(p,name)=>p.sheet()?.querySelector(`[data-hg-social-meet-action="${name}"]`);
const text=p=>p.sheet()?.textContent || "";

async function main(){
  const a=player(config.a,8), b=player(config.b,9);
  try {
    const aBefore=a.snapshot(), bBefore=b.snapshot();
    a.el("civiGameMeet").open=true;
    b.el("civiGameMeet").open=true;
    a.el("btnCiviGameMeetFind").click();
    await until(()=>!a.el("civiGameMeetForm").hidden,a.status);
    const picker=a.el("civiGameMeetPlayer");
    assert.equal(picker.options.length,2);
    picker.value=config.recipientProfile;
    a.el("civiGameMeetDate").value="2026-12-09";
    a.el("civiGameMeetTime").value="16:20";
    a.el("civiGameMeetForm").requestSubmit();
    await until(()=>a.status().includes("Invitasjonen er sendt"),a.status);
    a.el("btnCiviGameMeetInbox").click();
    await until(()=>text(a).includes("Venter på svar"),()=>text(a));
    assert.equal(action(a,"accept"),null);
    assert.equal(a.agenda().children.length,0);

    b.el("btnCiviGameMeetInbox").click();
    (await until(()=>action(b,"accept"),()=>text(b))).click();
    await until(()=>b.agenda().children.length===1,()=>text(b));
    assert.match(b.agenda().textContent,/Spilldag 9 · 16.20/);
    assert.match(b.agenda().textContent,/Dra senest 15.58/);
    b.agenda().querySelector("[data-civi-game-meet-map]").click();
    assert.deepEqual(b.snapshot(),bBefore,"opening the map does not move the player");
    const trip=b.walk();
    assert.equal(trip.ok,true);
    assert.equal(trip.durationMinutes,22);
    assert.equal(b.day.currentMinutes,922);
    assert.match(b.agenda().textContent,/Du er på møtestedet/);
    const arrived=b.snapshot();
    assert.equal(arrived.travel.currentLocation.placeId,park.id);
    assert.equal(arrived.travel.travelLog.length,1);
    assert.doesNotMatch(text(b),/Privat chat|Marker gjennomført/);

    a.el("btnCiviGameMeetInbox").click();
    await until(()=>a.agenda().children.length===1,()=>text(a));
    assert.match(a.agenda().textContent,/Spilldag 9 · 16.20/);
    assert.doesNotMatch(a.agenda().textContent,/Dra senest/);
    a.el("btnCiviPlayerMeet").click();
    await until(()=>text(a).includes("Ingen møteforslag"),()=>text(a));
    assert.doesNotMatch(text(a),/St. Hanshaugen park/);
    a.el("btnCiviGameMeetInbox").click();
    (await until(()=>action(a,"cancel"),()=>text(a))).click();
    await until(()=>text(a).includes("Avbrutt"),()=>text(a));
    b.el("btnCiviGameMeetInbox").click();
    await until(()=>text(b).includes("Avbrutt"),()=>text(b));
    assert.equal(a.agenda().children.length,0);
    assert.equal(b.agenda().children.length,0);
    assert.deepEqual(a.snapshot(),aBefore,"cancelling from yesterday does not move the sender");
    assert.deepEqual(b.snapshot(),arrived,"cancelling does not undo the other player's walk");
    b.el("btnCiviGameMeetInbox").click();
    await until(()=>text(b).includes("Avbrutt"),()=>text(b));
    assert.deepEqual(b.snapshot(),arrived,"reading the cancelled invitation cannot repeat travel");
  } finally {
    a.dom.window.close();b.dom.window.close();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
