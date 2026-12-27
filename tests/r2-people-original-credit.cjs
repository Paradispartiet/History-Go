const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createHarness({ hasQuiz = true } = {}) {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "js", "ui", "person-popup-v2.js"),
    "utf8"
  );

  const captured = { html: "", extraClass: "", quizTarget: "" };
  const mediaClasses = new Set(["is-missing"]);
  const imageListeners = {};
  const image = {
    hidden: true,
    src: "",
    addEventListener(name, fn) { imageListeners[name] = fn; },
    removeAttribute(name) { if (name === "src") this.src = ""; }
  };
  const media = {
    classList: {
      add(...names) { names.forEach(name => mediaClasses.add(name)); },
      remove(...names) { names.forEach(name => mediaClasses.delete(name)); }
    }
  };
  const quizButton = {
    hidden: true,
    isConnected: true,
    removed: false,
    remove() { this.removed = true; }
  };
  const popup = {
    querySelector(selector) {
      if (selector === "[data-person-hero-media]") return media;
      if (selector === "[data-person-hero-image]") return image;
      if (selector === "[data-person-quiz]") return quizButton;
      return null;
    }
  };

  const document = {
    querySelector(selector) {
      return selector === ".hg-popup.person-popup-v2" ? popup : null;
    }
  };

  const window = {
    showPersonPopup() {},
    makePopup(html, extraClass) {
      captured.html = html;
      captured.extraClass = extraClass;
    },
    enhanceQuizButton(button, targetId) {
      assert.equal(button, quizButton);
      captured.quizTarget = targetId;
    },
    getPlacesForPerson() {
      return [{
        id: "stensparken",
        name: "Stensparken",
        category: "by",
        locatorType: "park",
        desc: "En høydepark i Oslo."
      }];
    },
    getRelationsForPerson() { return []; },
    filterCuratedRels(value) { return value; },
    getObservationsForTarget() { return []; },
    hasCompletedQuiz() { return false; },
    HGStories: { getByPerson() { return []; } },
    HGReads: { recordPerson() {}, recordStory() {} },
    QuizEngine: {
      async getTargetSummary() { return { hasAny: hasQuiz }; }
    },
    setInterval(fn) { fn(); return 1; },
    clearInterval() {}
  };

  vm.runInNewContext(source, { window, document, Intl, URL, console });
  return { window, captured, quizButton, mediaClasses, image };
}


// Read the exact reviewed People manifest and render the existing production
// person popup from each current canonical source record. Never alter data.
const ROOT=path.join(__dirname,"..");
const rows=JSON.parse(fs.readFileSync(path.join(ROOT,"docs/R2_PEOPLE_COMMONS_ORIGINALS_20261227.json"),"utf8")).rows;
function find(x,id,imagePath) {
  if (!x || typeof x!=="object") return null;
  if (x.id===id && x.image===imagePath) return x;
  for (const value of Object.values(x)) { const r=find(value,id,imagePath); if (r) return r; }
  return null;
}
function esc(s){return String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");}
assert.equal(rows.length,81);
for (const row of rows) {
  const person=find(JSON.parse(fs.readFileSync(path.join(ROOT,row.source_file),"utf8")),row.id,row.path);
  assert(person,row.id);
  const {window,captured}=createHarness({hasQuiz:false});
  window.showPersonPopup(person);
  const m=row.meta,h=captured.html;
  for(const field of ["credit","sourcePage","license","licenseUrl"]) assert(h.includes(esc(m[field])),row.id+": "+field);
  if(!row.source_sha1_exact && !m.license.includes("Public domain")) assert(h.includes(esc(m.modification)),row.id+": modification");
}
console.log("Actual person popup renders credit, source, license and required modification for all 81 portraits");
