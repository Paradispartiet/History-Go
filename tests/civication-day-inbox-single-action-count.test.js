#!/usr/bin/env node
// The same pending daily event has one decision, even when both runtimes
// expose it simultaneously. Unrelated private mail must remain visible.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/Civication/systems/day/dayProgressionController.js"), "utf8");
const selector = fs.readFileSync(path.join(__dirname, "../js/Civication/systems/civicationNextActionSelector.js"), "utf8");
function load(rows, mails, dayIndex = 1, queueDay = dayIndex, fallback = false) {
  const window = {
    CivicationCalendar: {
      DAY_PHASES: ["morning", "workday", "day_end"],
      getPhase: () => "morning",
      getPhaseLabel: () => "Morgen",
      getClock: () => ({ dayIndex })
    },
    CivicationDailyMailBuilder: { inspect: () => ({ runtime: { items: rows, calendar_day: queueDay } }) },
    CivicationMailEngine: { getInbox: () => mails },
    CivicationLifestoryUI: { usesJoblessPrivateFallback: () => fallback },
    CivicationState: { getState: () => ({ consumed: {} }) },
    CivicationEventChannels: { getMessageChannel: ev => ev.mail_class === "daily_workday" ? "job" : "private" }
  };
  vm.runInNewContext(source, { window, console });
  vm.runInNewContext(selector, { window, console });
  return window;
}
const inspect = (rows, mails) => load(rows, mails).CivicationDayProgression.inspect();
const ev = { id: "morning-task", subject: "Dagens melding",
  mail_class: "daily_private", phase_tag: "morning",
  choices: [{ id: "send", label: "Svar" }] };
const row = { id: ev.id, status: "delivered", phase: "morning", event: ev };
const copy = { status: "pending", event: ev };
const single = inspect([row], [copy]);
assert.equal(single.openItemsInPhase, 1, "one decision is one open action");
assert.equal(single.openInboxItems, 0, "the mail projection is not a second action");
assert.equal(single.openItemSubjects.length, 1, "the day's subject is not duplicated");
assert.equal(single.canAdvance, false, "the actual pending runtime row still blocks progression");
const other = { status: "pending", event: {
  id: "second-case", subject: "En egen privat sak",
  mail_class: "daily_private", choices: [{ id: "reply" }]
} };
const withOther = inspect([row], [copy, other]);
assert.equal(withOther.openItemsInPhase, 2);
assert.equal(withOther.openInboxItems, 1);
assert.equal(withOther.openItemSubjects.length, 2);
const answered = inspect([{ ...row, status: "answered", answered_at: "2026-10-20" }], [copy]);
assert.equal(answered.openItemsInPhase, 0, "a stale inbox copy does not resurrect an answer");
assert.equal(answered.canAdvance, true);

const yesterday = { status: "pending", event: { ...ev, source_type: "daily_private_phase",
  id: "private_morning_learning__private_2026-12-11_morning__calendar_day_30" } };
const today = { status: "pending", event: { ...yesterday.event,
  id: yesterday.event.id.replace(/30$/, "31") } };
const during = load([], [yesterday, today], 31);
assert.equal(during.CivicationDayProgression.inspect().openInboxItems, 1);
assert.equal(during.CivicationNextActionSelector.getCurrent()?.id, today.event.id);
const after = load([], [yesterday], 31);
assert.equal(after.CivicationDayProgression.inspect().canAdvance, true);
assert.equal(after.CivicationNextActionSelector.getCurrent(), null);
assert.equal(yesterday.status,"pending","do not rewrite an older save or claim the player answered");
const personal = { ...yesterday, event: { ...yesterday.event, source_type: "authored_personal_note" } };
assert.equal(load([], [personal], 31).CivicationNextActionSelector.getCurrent()?.id, personal.event.id,
  "unrelated personal correspondence is not time-limited by this rule");
const restoring = load([], [yesterday], 31, 30, true).CivicationDayProgression.inspect();
assert.equal(restoring.canAdvance, false, "an old queue does not complete the new private day");
assert.equal(restoring.reason, "restoring_private_day");
assert.equal(load([], [], 31, 31, true).CivicationDayProgression.inspect().canAdvance, true,
  "an empty current queue may advance normally");
assert.equal(load([], [], 31, 30).CivicationDayProgression.inspect().canAdvance, true,
  "other day rhythms do not acquire the private fallback gate");
console.log("Civication day/inbox action count regression passed");
