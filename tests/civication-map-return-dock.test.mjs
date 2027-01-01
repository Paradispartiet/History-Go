import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {JSDOM, VirtualConsole} from "jsdom";
const KEY="hg_civi_map_return_v1";
const missionKey="hg_civication_mode_v1";
const read=p=>fs.readFileSync(p,"utf8");
const ticket={entry_token:"test-trip",place_id:"lesekiosk_8_radhusgata_28",place_name:"Lesekiosk 8 – Rådhusgata 28",clock_minute:979,started_ts:Date.now(),return_href:"Civication.html?civicationLite=1"};
const place=JSON.parse(read("data/runtime/place-open/lesekiosk_8_radhusgata_28.json")).place;
const layer=read("js/Civication/ui/CivicationHistoryGoPlaceLayer.js");
const toast=read("js/ui/toast.js");
const make=(url,html='<body class="hg-app hg-loaded"></body>')=>new JSDOM(html,{url,runScripts:"outside-only",pretendToBeVisual:true,virtualConsole:new VirtualConsole()});
test("ordinary map visit exposes existing dock and paused clock only in originating tab",async()=>{
 const dom=make("https://history-go.test/index.html#/place/"+ticket.place_id,'<body class="hg-app hg-loaded"><div id="hgOnboardingModal" aria-hidden="false"></div></body>');const w=dom.window;
 try{
  w.localStorage.setItem("hg_onboarding_shown_v1","1");
  w.__HG_APP_READY__=true;
  w.sessionStorage.setItem(KEY,JSON.stringify(ticket));
  w.eval(toast);
  const dock=w.HGCivicationMode.render();
  assert.match(dock.textContent,/Fra Civication-kartet · Spilltid 16:19/);
  assert.match(dock.textContent,/Lesekiosk 8/);
  assert.ok(dock.querySelector("[data-return-map]"));
  assert.equal(w.localStorage.getItem(KEY),null);
  assert.equal(w.localStorage.getItem(missionKey),null);
  assert.notEqual(JSON.parse(w.sessionStorage.getItem(KEY)).clock_notice_shown,true,"queued behind welcome is not shown");
  const pending=w.HGToastRuntime.getPendingCount();
  w.HGCivicationMode.render();
  assert.equal(w.HGToastRuntime.getPendingCount(),pending,"repeat render cannot duplicate clock toast");
  w.document.querySelector("#hgOnboardingModal").setAttribute("aria-hidden","true");
  w.dispatchEvent(new w.Event("hg:onboardingClosed"));
  await new Promise(resolve=>setTimeout(resolve,400));
  assert.equal(JSON.parse(w.sessionStorage.getItem(KEY)).clock_notice_shown,true,"acknowledged only when existing toast is displayed");
  assert.match(w.document.querySelector("#toast").textContent,/Spillklokka i Civication står på 16:19/);
  dock.querySelector("[data-return-map]").click();
  assert.equal(JSON.parse(w.sessionStorage.getItem(KEY)).returning,true);
  assert.equal(w.HGCivicationMode.render(),null,"return action cannot be offered twice");
 }finally{dom.window.close()}
 const foreign=make("https://history-go.test/index.html#/place/"+ticket.place_id);
 try{foreign.window.eval(toast);assert.equal(foreign.window.HGCivicationMode.render(),null,"independent tab does not inherit a route ticket");}finally{foreign.window.close()}
});
test("expired tickets do not render and existing mission remains distinct from a map detour",()=>{
 const dom=make("https://history-go.test/index.html#/place/"+ticket.place_id);const w=dom.window;
 try{
  w.eval(toast);
  w.sessionStorage.setItem(KEY,JSON.stringify({...ticket,started_ts:Date.now()-1800001}));
  assert.equal(w.HGCivicationMode.render(),null);
  w.sessionStorage.setItem(KEY,JSON.stringify(ticket));
  w.localStorage.setItem(missionKey,JSON.stringify({active:true,title:"Les i byen",target_type:"knowledge",completion_mode:"explore_category",category_id:"historie"}));
  const original=w.localStorage.getItem(missionKey);
  const dock=w.HGCivicationMode.render();
  assert.match(dock.textContent,/Les i byen/);
  assert.ok(dock.querySelector("[data-return]"));
  assert.ok(dock.querySelector("[data-return-map]"));
  assert.equal(w.localStorage.getItem(missionKey),original);
 }finally{dom.window.close()}
});
test("actual map layer writes only same-tab route context from existing place menu",()=>{
 const dom=make("https://history-go.test/Civication.html?civicationLite=1",'<body class="civi-app"><div id="civiMapWorld"></div></body>');const w=dom.window;
 try{
  w.CivicationCalendar={getClock:()=>({currentMinutes:979})};
  w.eval(layer);
  w.CivicationHistoryGoPlaceLayer.openPlaceMenu(place);
  w.document.querySelector('[data-place-action="visit"]').click();
  const value=JSON.parse(w.sessionStorage.getItem(KEY));
  assert.equal(value.place_id,place.id);
  assert.equal(value.place_name,place.name);
  assert.equal(value.clock_minute,979);
  assert.equal(value.return_href,"Civication.html?civicationLite=1");
  assert.equal(w.history.state.civicationMapReturnEntry,value.entry_token);
  assert.equal(w.localStorage.getItem(KEY),null);
  assert.equal(w.localStorage.getItem("visited_places"),null);
  assert.equal(w.localStorage.getItem(missionKey),null);
 }finally{dom.window.close()}
});
test("rich map restores the same menu via canonical catalog even without an SVG layer",async()=>{
 const dom=make("https://history-go.test/Civication.html?civiReturnPlace="+ticket.place_id,'<body class="civi-app"><div id="civiMapWorld"></div></body>');const w=dom.window;
 try{
  w.CIVICATION_CANVAS_MAP_ENABLED=true;
  let loads=0;
  w.DataHub={loadPlacesBase:async()=>{loads++;return [place];}};
  w.CivicationSystemMap={scheduleRender(){}};
  w.sessionStorage.setItem(KEY,JSON.stringify({...ticket,returning:true}));
  w.eval(layer);
  w.dispatchEvent(new w.Event("civi:booted"));
  await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal(loads,1);
  assert.equal(w.document.querySelector(".civi-hg-place-menu:not([hidden]) h2").textContent,place.name);
  assert.ok(w.document.body.classList.contains("civi-mapmode"));
  assert.equal(w.sessionStorage.getItem(KEY),null);
  assert.equal(new URL(w.location.href).searchParams.has("civiReturnPlace"),false);
  assert.equal(w.localStorage.getItem("visited_places"),null);
 }finally{dom.window.close()}
});
test("moving into quiz removes only detour clock toast and reserves existing modal space",()=>{
 const dom=make("https://history-go.test/index.html#/place/"+ticket.place_id,'<body class="hg-app hg-loaded"><div id="hgOnboardingModal" aria-hidden="false"></div></body>');const w=dom.window;
 try{
  w.__HG_APP_READY__=true;
  w.localStorage.setItem("hg_onboarding_shown_v1","1");
  w.sessionStorage.setItem(KEY,JSON.stringify(ticket));
  w.eval(toast);
  w.showToast("Unrelated notification");
  w.HGCivicationMode.render();
  assert.equal(w.HGToastRuntime.getPendingCount(),2);
  w.history.replaceState(null,"","#/quiz/kong_sverre");
  const dock=w.HGCivicationMode.render();
  assert.equal(w.HGToastRuntime.getPendingCount(),1,"remove only paused-clock reminder");
  assert.ok(dock.querySelector("[data-return-map]"));
  assert.match(dock.style.bottom,/--hg-map-return-bottom/);
  assert.notEqual(JSON.parse(w.sessionStorage.getItem(KEY)).clock_notice_shown,true,"dismissed without display is not acknowledged");
  const css=read("css/quiz.css");
  assert.match(css,/data-map-return="true"[\s\S]*--hg-map-return-quiz-space/);
 }finally{dom.window.close()}
});
