"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../js/ui/popup-utils.js"), "utf8");
const start = source.indexOf("window.showRewardPerson = function(person)");
const end = source.indexOf("\n};", start);
assert.ok(start >= 0 && end > start, "the History Go reward must use its existing popup");
let markup = "", close, clicked;
const currentPopup = { querySelector() { return {
  addEventListener(name, callback) { assert.equal(name,"click"); clicked = callback; }
}; } };
const reopened = [];
const window = { showPersonPopup(person) { reopened.push(person.id); } };
vm.runInNewContext(source.slice(start, end + 3), {
  window,
  currentPopup,
  document: { querySelector: () => null },
  getLastQuizCategoryId: () => null,
  makePopup(html, style, onClose) {
    assert.equal(style, "reward-popup");
    markup = html;
    close = onClose;
  },
  launchConfetti() {},
  requestAnimationFrame() {},
  tUI: (_key, fallback) => fallback,
});

window.showRewardPerson({ id: "edvard_munch" });
assert.match(markup, /data-civication-person-next[\s\S]*simulert Munch[\s\S]*href="Civication\.html"/);
assert.match(markup, /data-close-popup>Fortsett/);
assert.equal(reopened.length, 0, "reward does not navigate or open further popups on its own");
close();
assert.deepEqual(reopened, ["edvard_munch"]);
for (const id of ["gustav_vigeland", "other_person"]) {
  window.showRewardPerson({ id });
  assert.doesNotMatch(markup, /data-civication-person-next/);
  assert.match(markup, /data-close-popup>Fortsett/);
}
let returned = 0, prevented = 0;
window.HGCivicationMode = {
  hasOwnedMapReturn: () => true,
  returnFromOwnedMap() { returned++; return returned === 1; }
};
window.showRewardPerson({id:"edvard_munch"});
assert.match(markup, /href="Civication\.html">Tilbake til Civication/);
const event = {button:0,preventDefault(){prevented++;}};
clicked({...event,ctrlKey:true});
assert.equal(returned,0);
clicked(event);
assert.equal(returned,1);
assert.equal(prevented,1);
clicked(event);
assert.equal(returned,2);
assert.equal(prevented,1,"an expired ticket leaves the normal link available");
console.log("Munch reward keeps its normal continue action and gives one optional link to Civication.");
