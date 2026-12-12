"use strict";
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {test} = require("node:test");
const {JSDOM} = require("jsdom");

test("restored mail exposes its real choices only after the answer engine starts", async () => {
  const dom = new JSDOM('<section id="civiInboxSection"><div class="civi-section-body"></div></section>', {
    url:"https://example.invalid/Civication.html",runScripts:"outside-only"
  });
  const w = dom.window;
  try {
    const mail = {id:"work-after-reload",source:"day_phase",slot:"primary_work_mail",status:"delivered",
      phase:"forenoon",subject:"En åpnet arbeidsmelding",isAnswerable:true,choices:[{id:"A",label:"Svar nå"}]};
    const calls = [];
    w.CivicationNextActionSelector = { getCurrent: () => mail };
    const load = file => w.eval(readFileSync(file,"utf8"));
    load("js/Civication/systems/civicationMailEngine.js");
    // Only the event lookup and acknowledgement are fixtures. Exercise the same answer readiness
    // contract in the actual MailEngine and the same delegated inbox frontend as the app.
    w.CivicationMailEngine.getMail = () => ({id:mail.id,event:{id:mail.id}});
    w.CivicationMailEngine.getInbox = () => [w.CivicationMailEngine.getMail()];
    load("js/Civication/ui/CivicationNextActionUI.js");
    const body = () => w.document.getElementById("civiNextActionModalBody");
    const button = () => body().querySelector("[data-civi-next-action-answer]");
    w.CivicationNextActionUI.render();
    assert.match(body().textContent,/En åpnet arbeidsmelding/);
    assert.match(body().querySelector("[role=status]")?.textContent || "",/Gjør klar svaret/);
    assert.equal(button(),null);
    assert.equal((await w.CivicationNextActionUI.answerCurrent(mail.id,"A")).reason,"answer_initializing");
    assert.deepEqual(calls,[]);

    w.HG_CiviEngine = {answer: async (...args) => {
      calls.push(args);
      return {ok:true,dailyRuntimeAnswered:true};
    }};
    w.dispatchEvent(new w.Event("civi:dayReady"));
    assert.equal(body().querySelector("[role=status]"),null);
    assert.equal(button().getAttribute("data-mail-id"),mail.id);
    assert.equal((await w.CivicationNextActionUI.answerCurrent(mail.id,"A")).ok,true);
    assert.deepEqual(calls,[[mail.id,"A"]]);

    // Life Story choices keep using their own owner rather than waiting on a work engine.
    delete w.HG_CiviEngine;
    w.CivicationMailEngine.getMail = () => ({id:mail.id,event:{id:mail.id,source_type:"lifestory_wave_a"}});
    w.CivicationWaveAInboxBridge = {answer() { return {ok:true,dailyRuntimeAnswered:true}; }};
    assert.equal(w.CivicationMailEngine.isAnswerEngineReady(mail.id),true);
    w.CivicationNextActionUI.render();
    assert.ok(button());
  } finally { dom.window.close(); }
});

test("a standalone jobless reply leaves time for the rest of the morning", async () => {
  for (const { source, sourceType, privateFallback, expectedAdvances } of [
    {source:"inbox",sourceType:"life",privateFallback:true,expectedAdvances:0},
    {source:"inbox",sourceType:"life",privateFallback:false,expectedAdvances:1},
    {source:"day_phase",sourceType:"daily_private_phase",privateFallback:true,expectedAdvances:1}
  ]) {
    const dom = new JSDOM('<section id="civiInboxSection"><div class="civi-section-body"></div></section>', {
      url:"https://example.invalid/Civication.html",runScripts:"outside-only"
    });
    const w = dom.window;
    try {
      let mail = {id:"morning-mail",source,phase:"morning",status:"pending",isAnswerable:true,
        subject:"Forespørsel",choices:[{id:"C",label:"Takk nei"}]};
      let advances = 0;
      const replies = [];
      w.CivicationLifestoryUI = { usesJoblessPrivateFallback: () => privateFallback };
      w.CivicationNextActionSelector = { getCurrent: () => mail };
      w.CivicationMailEngine = {
        getMail: id => ({id,event:{id,source_type:sourceType}}),
        isAnswerEngineReady: () => true,
        answerMail: async (id,choice) => {replies.push([id,choice]);mail = null;return {ok:true};}
      };
      w.CivicationDayProgression = {
        inspect: () => ({phase:"morning",canAdvance:true}),
        advancePhaseIfReady: async () => {advances++;return {advanced:false};}
      };
      w.eval(readFileSync("js/Civication/ui/CivicationNextActionUI.js","utf8"));
      const result = await w.CivicationNextActionUI.answerCurrent("morning-mail","C");
      assert.equal(result.ok,true,String(result.reason || "") + ": " + String(result.error?.stack || ""));
      assert.deepEqual(replies,[["morning-mail","C"]]);
      assert.equal(advances,expectedAdvances);
    } finally { dom.window.close(); }
  }
});

test("answered private museum lunch leaves time to move before the next phase", async () => {
  for (const fixture of [
    { source: "day_phase", slot: "private_lunch", phase: "lunch", type: "daily_private_phase",
      employer: "museum_commute_pilot", completed: true, status: "answered", expected: 0 },
    { employer: "other", expected: 1 },
    { completed: false, expected: 1 },
    { slot: "task_gate", expected: 1 },
    { type: "planned", expected: 1 },
    { source: "inbox", expected: 0 },
    { oldDay: true, expected: 1 },
    { status: "delivered", expected: 1 }
  ]) {
    const {
      source = "day_phase", slot = "private_lunch", phase = "lunch",
      type = "daily_private_phase", employer = "museum_commute_pilot",
      completed = true, status = "answered", oldDay = false, expected
    } = fixture;
    const dom = new JSDOM('<section id="civiInboxSection"><div class="civi-section-body"></div></section>', {
      url: "https://example.invalid/Civication.html", runScripts: "outside-only"
    });
    const w = dom.window;
    try {
      const id = "private-lunch-test";
      let current = {id,source,slot,phase,status:"delivered",isAnswerable:true,
        subject:"Lunsj",choices:[{id:"A",label:"Ta en pause"}]};
      let advances = 0;
      const seen = [];
      w.CivicationCalendar = {getPhase: () => phase, getClock: () => ({phase, dayIndex: 32})};
      w.CivicationState = {getActivePosition: () => ({employer_context: {source:employer}}),
        getState: () => ({mail_day_runtime_v1: {version:1, calendar_day: oldDay ? 31 : 32,
          items: [{status, slot, phase, event: {id, source_type:type}}]}})};
      w.CivicationWorkdayRuntime = {isWorkdayCompletedToday: () => completed};
      w.CivicationNextActionSelector = {getCurrent: () => current};
      w.eval(readFileSync("js/Civication/systems/civicationDailyMailBuilder.js","utf8"));
      w.CivicationMailEngine = {
        getMail: () => ({event: {id, source_type:type}}),
        isAnswerEngineReady: () => true,
        answerMail: async (mailId,choice) => {seen.push([mailId,choice]);current=null;return {ok:true};}
      };
      w.CivicationDayProgression = {inspect: () => ({phase,canAdvance:true}),
        advancePhaseIfReady: async () => {advances++;return {advanced:false};}};
      w.eval(readFileSync("js/Civication/ui/CivicationNextActionUI.js","utf8"));
      const result = await w.CivicationNextActionUI.answerCurrent(id,"A");
      assert.equal(result.ok,true,String(result.error?.stack || ""));
      assert.deepEqual(seen,[[id,"A"]]);
      assert.equal(advances,expected,JSON.stringify(fixture));
      await w.CivicationNextActionUI.advanceUntilNextRealAction(false);
      assert.equal(advances,expected+1,"explicit phase advance still goes through the shared controller");
    } finally {dom.window.close();}
  }
});
