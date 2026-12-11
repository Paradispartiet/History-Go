#!/usr/bin/env node
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");
const read = rel => fs.readFileSync(path.resolve(__dirname, "..", rel), "utf8");

require("node:test").test("the friend directory uses the existing fictional roster and never prepares a draft on open", async () => {
  const dom = new JSDOM('<button id="btnCiviMap">Kart</button><div id="civiMapWorld"></div>', {
    runScripts: "outside-only", pretendToBeVisual:true
  });
  const w=dom.window, doc=w.document, by=s=>doc.querySelector(s);
  const friends=JSON.parse(read("data/Civication/map/friends.json")).friends;
  const member=friends.find(f=>f.id==="friend_demo_02");
  const rows=[{friend:member,presence:{phase:"leisure"}},{friend:{id:"hg-sim:test",name:"Testhistorisk person"},presence:{phase:"leisure"}},
    {friend:{id:"figure:test",name:"Annen testperson",actor_type:"history_go_simulation_pilot"},presence:{phase:"leisure"}}];
  let reply, actions=0;
  const swap = () => {const loading = new Promise(resolve => {reply=()=>resolve({friends:rows,locations:[],snapshotPhase:"leisure"});});w.CivicationFriendsEngine.getCityModel=()=>loading;};
  w.requestAnimationFrame=()=>0;
  w.eval(read("js/Civication/systems/civicationFriendsEngine.js"));
  w.CivicationFriendsEngine.handleFriendAction=()=>{actions++; return null;};
  swap();
  by("#btnCiviMap").addEventListener("click",()=>doc.body.classList.toggle("civi-mapmode"));
  try {
    w.eval(read("js/Civication/ui/CivicationCityLayer.js"));
    const c=w.CivicationCityLayer;
    assert.equal(c.openFriendDirectory(),true);
    assert.match(by("[data-civi-friend-directory]").textContent,/Henter spillvenner/);
    by(".civi-city-detail-close").click();reply();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(by(".civi-city-detail").hidden,true,"a late result must not reopen a closed directory");
    swap();
    assert.equal(c.openFriendDirectory(),true);
    reply();await new Promise(resolve => setImmediate(resolve));
    assert.equal(by("[data-civi-friend-directory-title]"),doc.activeElement);
    assert.match(by("[data-civi-friend-directory]").textContent,/fiktiv spillfigur|ingen melding/i);
    assert.equal(doc.querySelectorAll("[data-civi-friend-directory-id]").length,1);
    const button=by("[data-civi-friend-directory-id]");
    assert.equal(button.dataset.civiFriendDirectoryId,member.id);
    button.click();
    assert.match(by(".civi-city-detail-body h3").textContent,/Jonas Eide/);
    assert.equal(by('[data-civi-friend-action="message"]').textContent,"Klargjør meldingsutkast");
    assert.equal(actions,0,"the player did not ask to prepare any draft");
  } finally { w.close(); }
});

require("node:test").test("a touch on a friend card cannot also open the place underneath it", () => {
  const dom = new JSDOM('<div class="civi-city-detail"><button id="friend">Spillvenn</button></div><div id="map">Kart</div>');
  try {
    const d=dom.window.document;
    for (const file of ["CivicationCanvasMap.js", "CivicationThreeMap.js"]) {
      const code=read("js/Civication/ui/"+file);
      const start=code.indexOf("function ignoreTarget(");
      const end=code.indexOf("function onPointerDown",start);
      assert.ok(start>=0 && end>start,"the real pointer-down guard exists");
      const guard=vm.runInNewContext("("+code.slice(start,end).trim()+")");
      assert.equal(guard(d.getElementById("friend")),true,file+" must not hit-test below the directory");
      assert.equal(guard(d.getElementById("map")),false,file+" keeps normal map taps");
    }
  } finally { dom.window.close(); }
});
