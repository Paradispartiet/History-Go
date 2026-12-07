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
