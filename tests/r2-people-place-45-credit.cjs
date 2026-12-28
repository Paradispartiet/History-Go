const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createHarness({ hasQuiz = true } = {}) {
  const source = fs.readFileSync(
    path.join(ROOT, "js", "ui", "person-popup-v2.js"),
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



const ROOT=process.argv[2];
const manifest=JSON.parse(fs.readFileSync(process.argv[3],"utf8"));
const read=p=>fs.readFileSync(path.join(ROOT,p),"utf8");
const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
function find(x,id,imagePath) {
 if(!x || typeof x!=="object")return null;
 if(x.id===id && x.image===imagePath)return x;
 for(const v of Object.values(x)){const r=find(v,id,imagePath);if(r)return r};return null;
}
function placeRenderer(p,globals={}){
 const window={setInterval(){return 0;},clearInterval(){}};
 const ctx={window,URL,document:{readyState:"loading",addEventListener(){}},...globals};const source=read(p);
 assert.ok(source.includes("})(window);"));vm.runInNewContext(source.replace("})(window);","global.__testRenderSources=renderSources;})(window);"),ctx);return window.__testRenderSources;
}
const popup=placeRenderer("js/ui/place-popup-tabs.js"),nodes={fagverkPlaceSourcesSection:{hidden:true},fagverkPlaceSources:{innerHTML:""}};
const fagverk=placeRenderer("js/fagverk-sted.js",{document:{readyState:"loading",addEventListener(){},getElementById(id){return nodes[id];}}});
let people=0,photos=0;
for(const row of manifest.rows){
 if(row.kind==="person"){
  for(const p of [row.source_file,row.runtime,row.global_runtime]){
   const person=find(JSON.parse(read(p)),row.id,row.path);assert(person,row.id+" "+p);
   const {window,captured}=createHarness({hasQuiz:false});window.showPersonPopup(person);
   for(const k of ["credit","sourcePage","license","licenseUrl"])assert(captured.html.includes(esc(row.meta[k])),row.id+" "+k);
   people++;
  }
 }else{
  const q=[JSON.parse(read(row.source_file)),JSON.parse(read(row.runtime)).place];
  for(const place of q){
   const html=popup(place,[]);fagverk({curated:false},place);
   for(const output of [html,nodes.fagverkPlaceSources.innerHTML]){
    const tag=row.field==="image"?"Stedsbilde":"Stående bilde";
    const segment=(output.match(/<li class="hg-active-photo-credit">.*?<\/li>/gs)||[]).find(x=>x.includes(tag));
    const m=row.meta;assert(segment,row.id+" "+row.field);
    const e=s=>String(s).replaceAll("&","&amp;").replaceAll("'","&#039;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
    for(const k of ["credit","transformation"])assert(segment.includes(e(m[k])),row.id+" "+k);
    assert(segment.includes(e(new URL(m.sourcePage).href)),row.id+" source");assert(segment.includes("https://creativecommons.org/licenses/by-sa/"+m.license.split(" ").at(-1)+"/"),row.id+" license");
    photos++;
   }
  }
 }
}
assert.equal(people,24);assert.equal(photos,148);console.log("Actual renderer slot checks",people,"people +",photos,"place photo credits: PASS");
