import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";

const bundle = fs.readFileSync("js/ui/place-card-quizcards-patch.js", "utf8");

test("place-card quizkort lastes fra stedets by-manifest", async () => {
  const dom = new JSDOM(`<!doctype html><body>
    <button id="pcFrontCardFlip" aria-label="Quizkort mangler"></button>
    <div id="pcQuizCardContent" hidden></div>
    <img id="pcQuizCardImage" alt="">
  </body>`, {
    url: "https://history-go.test/",
    runScripts: "outside-only"
  });
  const { window } = dom;
  const requestedPaths = [];

  window.TEST_MODE = true;
  window.visited = {};
  window.HG_I18N = { t: (_key, fallback) => fallback };
  window.openPlaceCard = async () => true;
  window.DataHub = {
    loadQuizCardsCollection: async path => {
      requestedPaths.push(path);
      if (path === "by/manifest.json") {
        return { collections: ["topp10_by_kort_batch5.json"] };
      }
      if (path === "by/topp10_by_kort_batch5.json") {
        return {
          cards: [{
            categoryId: "by",
            targetId: "olaf_ryes_plass",
            title: "Olaf Ryes plass",
            questions: [{ number: 1, question: "Hva slags byrom?", answer: "En plass" }]
          }]
        };
      }
      return null;
    }
  };

  window.eval(bundle);
  await window.openPlaceCard({ id: "olaf_ryes_plass", name: "Olaf Ryes plass" });

  assert.deepEqual(
    requestedPaths.slice(0, 5).sort(),
    ["by/manifest.json", "historie/manifest.json", "kunst/manifest.json", "litteratur/manifest.json", "scenekunst/manifest.json"]
  );
  assert.ok(requestedPaths.includes("by/topp10_by_kort_batch5.json"));
  assert.equal(window.document.getElementById("pcFrontCardFlip").getAttribute("aria-label"), "Vis quizkort");
  assert.equal(window.document.getElementById("pcQuizCardContent").hidden, false);
  assert.match(window.document.getElementById("pcQuizCardContent").textContent, /Byquiz/);
  assert.match(window.document.getElementById("pcQuizCardContent").textContent, /Olaf Ryes plass/);

  dom.window.close();
});


test("Dramatikkens hus bruker scenekunst-manifestet og rendrer riktig QuizCard", async () => {
  const dom = new JSDOM(`<!doctype html><body>
    <button id="pcFrontCardFlip" aria-label="Quizkort mangler"></button>
    <div id="pcQuizCardContent" hidden></div>
    <img id="pcQuizCardImage" alt="">
  </body>`, {
    url: "https://history-go.test/",
    runScripts: "outside-only"
  });
  const { window } = dom;
  const requestedPaths = [];
  const cardCollection = JSON.parse(fs.readFileSync("data/quizcards/scenekunst/dramatikkens_hus_quizkort_v1.json", "utf8"));

  window.TEST_MODE = true;
  window.visited = {};
  window.HG_I18N = { t: (_key, fallback) => fallback };
  window.openPlaceCard = async () => true;
  window.DataHub = {
    loadQuizCardsCollection: async path => {
      requestedPaths.push(path);
      if (path === "scenekunst/manifest.json") {
        return { collections: ["dramatikkens_hus_quizkort_v1.json"] };
      }
      if (path === "scenekunst/dramatikkens_hus_quizkort_v1.json") {
        return cardCollection;
      }
      return null;
    }
  };

  window.eval(bundle);
  await window.openPlaceCard({ id: "dramatikkens_hus", name: "Dramatikkens hus", category: "scenekunst" });

  assert.ok(requestedPaths.includes("scenekunst/manifest.json"));
  assert.ok(requestedPaths.includes("scenekunst/dramatikkens_hus_quizkort_v1.json"));
  assert.equal(window.document.getElementById("pcFrontCardFlip").getAttribute("aria-label"), "Vis quizkort");
  assert.equal(window.document.getElementById("pcQuizCardContent").hidden, false);
  assert.match(window.document.getElementById("pcQuizCardContent").textContent, /Scenekunstquiz/);
  assert.match(window.document.getElementById("pcQuizCardContent").textContent, /Dramatikkens hus/);
  assert.match(window.document.getElementById("pcQuizCardContent").textContent, /liveness/i);

  dom.window.close();
});

test("canonical PlaceCard-loaderen inkluderer scenekunst og keyboard-flip", () => {
  const source = fs.readFileSync("js/ui/place-card.js", "utf8");
  assert.match(source, /data\/quizcards\/scenekunst\/manifest\.json/);
  assert.match(source, /data\/quizcards\/kunst\/manifest\.json/);
  assert.match(source, /scenekunst\/dramatikkens_hus_quizkort_v1\.json/);
  assert.match(source, /categoryId === "scenekunst"/);
  assert.match(source, /event\.key === "Enter" \|\| event\.key === " "/);
  assert.match(source, /classList\.toggle\("is-flipped"\)/);
});

test("Villa Romsli loads QuizCard through the art-category manifest", async () => {
  const dom = new JSDOM(`<!doctype html><body>
    <button id="pcFrontCardFlip" aria-label="Quizkort mangler"></button>
    <div id="pcQuizCardContent" hidden></div>
    <img id="pcQuizCardImage" alt="">
  </body>`, { url: "https://history-go.test/", runScripts: "outside-only" });
  const { window } = dom;
  const requested = [];
  const realCard = JSON.parse(fs.readFileSync("data/quizcards/kunst/villa_romsli_quizcard_v1.json","utf8"));
  window.TEST_MODE = true;
  window.visited = {};
  window.HG_I18N = { t: (_key, fallback) => fallback };
  window.openPlaceCard = async () => true;
  window.DataHub = {
    loadQuizCardsCollection: async path => {
      requested.push(path);
      if (path === "kunst/manifest.json") return { collections: ["villa_romsli_quizcard_v1.json"] };
      if (path === "kunst/villa_romsli_quizcard_v1.json") return realCard;
      return null;
    }
  };
  window.eval(bundle);
  await window.openPlaceCard({ id:"villa_romsli", name:"Villa Romsli", category:"kunst" });
  assert.ok(requested.includes("kunst/manifest.json"));
  assert.ok(requested.includes("kunst/villa_romsli_quizcard_v1.json"));
  assert.equal(window.document.getElementById("pcQuizCardContent").hidden,false);
  assert.equal(window.document.querySelectorAll("#pcQuizCardContent .pc-rendered-quiz-card li").length,10);
  dom.window.close();
});


test("Religion and Utdanning are loaded via the category manifests, independently of other failures", async () => {
  const real = JSON.parse(fs.readFileSync("data/quizcards/religion/topp10_religion_oslo_minimum_v1_batch1.json", "utf8"));
  const manifest = JSON.parse(fs.readFileSync("data/quizcards/religion/manifest.json", "utf8"));
  const education = JSON.parse(fs.readFileSync("data/quizcards/utdanning/manifest.json", "utf8"));
  assert.deepEqual(education.collections, [], "No education candidate may be activated yet");
  for (const [category, id, collectionName, collection, categoryManifest] of [
    ["religion", "akershus_slottskirke", "topp10_religion_oslo_minimum_v1_batch1.json", real, manifest],
    ["utdanning", "fixture_school", "fixture.json", {cards:[{categoryId:"utdanning",targetId:"fixture_school",title:"Fixture school",questions:[{number:1,question:"Fixture?",answer:"Yes"}]}]}, {collections:["fixture.json"]}]
  ]) {
    const dom = new JSDOM('<!doctype html><body><button id="pcFrontCardFlip"></button><div id="pcQuizCardContent" hidden></div><img id="pcQuizCardImage" alt=""></body>', {url:"https://history-go.test/",runScripts:"outside-only"});
    try {
      const {window}=dom, requests=[];
      window.TEST_MODE=true;window.visited={};window.HG_I18N={t:(_k,fallback)=>fallback};window.openPlaceCard=async()=>true;
      window.DataHub={loadQuizCardsCollection:async p=>{requests.push(p);if(p==="sport/manifest.json")throw Error("fixture network failure");if(p===category+"/manifest.json")return categoryManifest;if(p===category+"/"+collectionName)return collection;return null;}};
      window.eval(bundle);
      await window.openPlaceCard({id,category,name:id});
      assert.ok(requests.includes(category+"/manifest.json"));
      assert.ok(requests.includes(category+"/"+collectionName));
      const content=window.document.getElementById("pcQuizCardContent");
      assert.equal(content.hidden,false);
      assert.equal(content.querySelectorAll(".pc-rendered-quiz-list li").length,category==="religion"?10:1);
      assert.ok(window.document.getElementById("pcFrontCardFlip").classList.contains("has-quiz-card"));
    } finally {dom.window.close()}
  }
});
test("legacy loader lists both manifests and tolerates one unavailable manifest",async()=>{
  const source=fs.readFileSync("js/ui/place-card.js","utf8");
  // Run exactly the shipped manifest resolver without bootstrapping unrelated UI.
  const start=source.indexOf("const PLACE_CARD_QUIZ_CARD_MANIFEST_PATHS =");
  const end=source.indexOf("function loadPlaceCardQuizCollections()",start);
  assert.ok(start>=0&&end>start);
  const dom=new JSDOM("<!doctype html>",{runScripts:"outside-only"});
  try{
    const {window}=dom;
    window.fetch=async p=>{
      if(p.includes("/sport/"))throw Error("fixture failure");
      if(p.includes("/religion/"))return {ok:true,json:async()=>({collections:["religion-fixture.json"]})};
      if(p.includes("/utdanning/"))return {ok:true,json:async()=>({collections:["education-fixture.json"]})};
      return {ok:true,json:async()=>({collections:[]})};
    };
    const paths=await window.eval(source.slice(start,end)+"\nloadPlaceCardQuizCollectionPaths();");
    assert.deepEqual(Array.from(paths).sort(),["religion/religion-fixture.json","utdanning/education-fixture.json"]);
  }finally{dom.window.close()}
});

test("rendered quiz ownership survives same-place progressive image refresh, but not a different place", async () => {
  const source = fs.readFileSync("js/ui/place-card.js", "utf8");
  const start = source.indexOf("function setPlaceCardQuizImage(");
  const end = source.indexOf("// Data-renderet quizkort", start);
  assert.ok(start >= 0 && end > start);
  const dom = new JSDOM('<!doctype html><body><div id="placeCard" data-current-place-id="fixture_school"><button id="pcFrontCardFlip"></button><div id="pcQuizCardContent" hidden></div><img id="pcQuizCardImage" alt=""></div></body>', {url:"https://history-go.test/",runScripts:"outside-only"});
  try {
    const {window}=dom;
    window.TEST_MODE=true;window.visited={};window.HG_I18N={t:(_k,fallback)=>fallback};
    window.openPlaceCard=async()=>true;
    window.DataHub={loadQuizCardsCollection:async p=>p==="utdanning/manifest.json"?{collections:["fixture.json"]}:p==="utdanning/fixture.json"?{cards:[{categoryId:"utdanning",targetId:"fixture_school",title:"Fixture school",questions:[{number:1,question:"Fixture?",answer:"Yes"}]}]}:null};
    window.resolveQuizCardImage=()=>"";window.tUI=(_key,fallback)=>fallback;
    window.eval(source.slice(start,end));
    window.eval(bundle);
    const card=window.document.getElementById("pcFrontCardFlip"),content=window.document.getElementById("pcQuizCardContent"),img=window.document.getElementById("pcQuizCardImage");
    const place={id:"fixture_school",category:"utdanning",name:"Fixture school"};
    await window.openPlaceCard(place);
    assert.equal(content.dataset.placeId,place.id);
    card.dataset.currentPlaceId=place.id;
    card.classList.add("is-flipped");
    window.setPlaceCardQuizImage(card,img,place);
    assert.ok(card.classList.contains("is-flipped"));
    assert.ok(card.classList.contains("has-quiz-card"));
    assert.equal(card.getAttribute("aria-label"),"Vis frontbilde");
    await window.openPlaceCard(place);
    assert.equal(card.getAttribute("aria-label"),"Vis frontbilde");
    window.setPlaceCardQuizImage(card,img,{id:"different_place"});
    assert.equal(card.classList.contains("is-flipped"),false);
    assert.equal(card.classList.contains("has-quiz-card"),false);
  } finally {dom.window.close()}
});

test("late legacy lookup miss cannot erase a current rendered QuizCard; stale owner is rejected", async () => {
  const source = fs.readFileSync("js/ui/place-card.js", "utf8");
  const start = source.indexOf("async function setPlaceCardQuizBack(");
  const end = source.indexOf("window.openPlaceCard = async function", start);
  assert.ok(start >= 0 && end > start);
  const dom = new JSDOM('<!doctype html><div id="pcFrontCardFlip" data-current-place-id="current" class="has-quiz-card is-flipped"></div><div id="pcQuizCardContent" data-place-id="current"><div class="pc-rendered-quiz-card">Current quiz</div></div><img id="pcQuizCardImage">', {runScripts:"outside-only"});
  try {
    const {window} = dom;
    const card = window.document.getElementById("pcFrontCardFlip");
    const content = window.document.getElementById("pcQuizCardContent");
    const img = window.document.getElementById("pcQuizCardImage");
    let finishLookup;
    window.resolvePlaceCardQuizData = () => new Promise(resolve => { finishLookup = resolve; });
    window.tUI = (_key, fallback) => fallback;
    let fallbackCalls = 0;
    window.setPlaceCardQuizImage = () => { fallbackCalls++; card.classList.remove("has-quiz-card", "is-flipped"); };
    window.eval(source.slice(start,end));
    const pending = window.setPlaceCardQuizBack(card,img,content,{id:"current"});
    finishLookup(null);
    await pending;
    assert.equal(content.textContent,"Current quiz");
    assert.equal(content.hidden,false);
    assert.equal(card.classList.contains("is-flipped"),true);
    assert.equal(card.classList.contains("has-quiz-card"),true);
    assert.equal(fallbackCalls,0);
    const stale = window.setPlaceCardQuizBack(card,img,content,{id:"current"});
    card.dataset.currentPlaceId = "next";
    content.dataset.placeId = "next";
    content.textContent = "Next quiz";
    finishLookup(null);
    await stale;
    assert.equal(content.textContent,"Next quiz");
    assert.equal(fallbackCalls,0);
    const missing = window.setPlaceCardQuizBack(card,img,content,{id:"next"});
    finishLookup(null);
    await missing;
    assert.equal(content.hidden,true);
    assert.equal(content.textContent,"");
    assert.equal(fallbackCalls,1);
  } finally {dom.window.close()}
});
