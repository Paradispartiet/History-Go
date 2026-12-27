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


const ROOT=path.resolve(__dirname,"..");
const manifest=JSON.parse(fs.readFileSync(path.join(ROOT,"docs/R2_COMBINED_121_ORIGINALS_20261227.json"),"utf8"));
const load=p=>fs.readFileSync(path.join(ROOT,p),"utf8");
const esc=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
function find(x,id,imagePath) {
  if (!x || typeof x!=="object") return null;
  if (x.id===id && x.image===imagePath) return x;
  for (const value of Object.values(x)) { const r=find(value,id,imagePath); if (r) return r; }
  return null;
}
const people=[...manifest.groups.people_commons,...manifest.groups.people_editorial];
assert.equal(people.length,91);
for(const row of people) {
  const person=find(JSON.parse(load(row.runtime)),row.id,row.path);
  assert(person,row.id);
  const {window,captured}=createHarness({hasQuiz:false});
  window.showPersonPopup(person);
  const h=captured.html,m=row.meta;
  for(const field of ["credit","sourcePage","license","licenseUrl"]) assert(h.includes(esc(m[field])),row.id+": "+field);
  if(m.modification)assert(h.includes(esc(m.modification)),row.id+": modification");
  if(m.source==="history_go_editorial_illustration")assert(/illustrasjon/i.test(h),row.id+": illustrated portrait label");
}
const marker='  if (document.readyState === "loading")';
let code=load("js/ui/place-rounds-visual-collections.js");
assert(code.includes(marker),"Visual collection test access point changed");
code=code.replace(marker,"  global.__audit={collectionItems,selectedIds,defFor,renderRows}; return;\n"+marker);
assert.equal(manifest.groups.collections_commons.length,23);
for(const row of manifest.groups.collections_commons){
  const runtime=JSON.parse(load(row.runtime)),w={PLACES:[runtime.place],PEOPLE:runtime.people||[],BRANDS:runtime.brands||[],addEventListener(){}};
  vm.runInNewContext(code,{window:w,document:{},console,URL});
  const a=w.__audit;assert(a.selectedIds(runtime.place).includes(row.collection),row.id+" selected collection");
  const item=a.collectionItems(runtime.place,row.collection).find(x=>x.id===row.id&&x.image===row.path);
  assert(item,row.id+" selected item");
  const h=a.renderRows([item],a.defFor(runtime.place,row.collection),true),m=row.meta,visible=h.replace(/<[^>]+>/g," ");
  assert(visible.toLowerCase().includes(esc(m.creator).toLowerCase()),row.id+" creator");
  assert(visible.includes(esc(m.credit.replace(/^(?:foto|illustrasjon):\s*/i,""))),row.id+" credit");
  assert(h.includes('href="'+esc(m.sourcePage)+'"'),row.id+" source");
  assert(visible.includes(esc(m.license)),row.id+" license");
  if(m.license!=="Public domain"){
    assert(h.includes('href="'+esc(m.licenseUrl)+'"'),row.id+" license link");
    assert(visible.includes(esc(m.transformation))||(/without crop|without cropping/i.test(m.transformation)&&visible.includes("Tilpasset WebP uten beskjæring")),row.id+" modification");
  }
}
const {JSDOM}=require("jsdom");
const bundle=load("dist/web/place-unified-surface.js");
async function waitFor(f){for(let i=0;i<150;i++){const r=f();if(r)return r;await new Promise(r=>setTimeout(r,10));}throw Error("Timed out waiting for Kilder credit");}
(async()=>{
  assert.equal(manifest.groups.place_project_art.length,7);
  for(const r of manifest.groups.place_project_art){
    const dom=new JSDOM('<!doctype html><html><head></head><body><div id="placeCard" class="is-open"><section data-hg-place-sheet-shell="1" data-place-id="'+r.placeId+'"></section></div></body></html>',{url:"https://history-go.test/",runScripts:"outside-only",pretendToBeVisual:true});
    const w=dom.window;
    try{
      const data=JSON.parse(load(r.runtime));w.PLACES=[data.place];w.LEKSIKON_BY_PLACE={[r.placeId]:[]};w.HG_I18N={getLang:()=>"nb"};w.eval(bundle);
      w.HGPlaceSheetSections.sources.adopt(r.placeId);const card=await waitFor(()=>w.document.querySelector('[data-image-credit="'+r.field+'"]'));
      const m=r.meta,txt=card.textContent;
      assert(txt.includes(m.credit),r.placeId+": artwork credit");
      assert(txt.includes(m.license),r.placeId+": artwork license");
      assert(!m.sourcePage||[...card.querySelectorAll('a')].some(a=>a.getAttribute('href')===m.sourcePage),r.placeId+": artwork source");
      assert(/illustrasjon|illustration|generert/i.test(txt),r.placeId+": illustration disclosure");
    }finally{dom.window.close();}
  }
  console.log("Actual renderers: 91/91 person portraits, 23/23 active collection credits, 7/7 project art Kilder");
})().catch(e=>{console.error(e);process.exitCode=1});
