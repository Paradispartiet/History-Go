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
