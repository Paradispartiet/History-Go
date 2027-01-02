import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("collection timeline and cards retain restricted People without uncaptioned photos", () => {
  const people = [
    { id: "credit", name: "Kreditering", year: 1900, image: "credit-original.jpg", cardImage: "credit-card.jpg", imageMeta: { adjacentCredit: true } },
    { id: "watermark", name: "Vannmerket", year: 1901, image: "full-original.jpg", imageCard: "full-card-alias.jpg", cardImage: "padded.png", imageMeta: { preserveFullImage: true } },
    { id: "ordinary", name: "Vanlig", year: 1902, image: "ordinary.jpg", cardImage: "ordinary-card.jpg" },
    { id: "legacy", name: "Uten registrert bilde", year: 1903 }
  ];
  const place = { id: "test_place", name: "Sted", image: "place.jpg", cardImage: "place-card.jpg", year: 1904 };
  const elements = { timelineBody: { innerHTML: "" }, timelineProgressBar: { style: {} }, timelineProgressText: {}, collectionCardsBody: { innerHTML: "" } };
  const document = { readyState: "loading", addEventListener() {}, getElementById: id => elements[id] };
  const localStorage = { getItem: key => key === "people_collected" ? JSON.stringify(Object.fromEntries(people.map(p => [p.id,true]))) : key === "places_collected" ? JSON.stringify({test_place:true}) : null };
  const window = { PEOPLE: people, PLACES: [place], addEventListener() {} };
  const source = fs.readFileSync(fileURLToPath(new URL("../js/profile-place-collection.js", import.meta.url)), "utf8");
  vm.runInNewContext(source, { document, window, localStorage });
  window.HGProfilePlaceCollection.install();
  window.renderTimeline(); window.renderCollectionCards();
  for (const { innerHTML } of [elements.timelineBody,elements.collectionCardsBody]) {
    assert.match(innerHTML, /Kreditering/); assert.match(innerHTML, /Vannmerket/);
    assert.doesNotMatch(innerHTML, /credit-original|credit-card|full-original|full-card-alias|padded\.png|src=""/);
    assert.match(innerHTML, /ordinary/); assert.match(innerHTML, /Sted/);
  }
  assert.match(elements.timelineBody.innerHTML, /ordinary\.jpg/);
  assert.match(elements.timelineBody.innerHTML, /bilder\/people\/legacy\.PNG/);
  assert.match(elements.timelineBody.innerHTML, /place\.jpg/);
  assert.match(elements.collectionCardsBody.innerHTML, /ordinary-card\.jpg/);
  assert.match(elements.collectionCardsBody.innerHTML, /place-card\.jpg/);
  assert.equal(elements.timelineProgressText.textContent, "Du har låst opp 5 kort");
});

test("canonical Profile People grid and cards keep the person but do not render flagged photos", () => {
  const people = [
    { id: "credit", name: "Kreditering", year: 1900, image: "credit-original.jpg", imageCard: "credit-card.jpg", imageMeta: { adjacentCredit: true } },
    { id: "watermark", name: "Vannmerket", year: 1901, image: "full-original.jpg", imageCard: "full-card-alias.jpg", imageMeta: { preserveFullImage: true } },
    { id: "ordinary", name: "Vanlig", year: 1902, image: "ordinary.jpg", imageCard: "ordinary-card.jpg" }
  ];
  const places = [{ id: "test_place", name: "Sted", image: "place.jpg", cardImage: "place-card.jpg", year: 1904 }];
  const element = () => ({ innerHTML: "", querySelectorAll: () => [], style: {} });
  const elements = { peopleGrid: element(), timelineBody: element(), timelineProgressBar: element(), timelineProgressText: element(), collectionCardsBody: element() };
  const document = { readyState: "loading", addEventListener() {}, getElementById: id => elements[id] };
  const localStorage = { getItem: key => key === "people_collected" ? JSON.stringify(Object.fromEntries(people.map(p => [p.id,true]))) : key === "visited_places" ? JSON.stringify({test_place:true}) : null };
  const window = {};
  const context = vm.createContext({ document, window, localStorage, console });
  const source = fs.readFileSync(fileURLToPath(new URL("../js/profile.js", import.meta.url)), "utf8");
  vm.runInContext(source, context);
  context.PEOPLE = people;
  context.PLACES = places;
  vm.runInContext("renderPeopleCollection();renderTimeline();renderCollectionCards();", context);
  for (const { innerHTML } of [elements.peopleGrid,elements.timelineBody,elements.collectionCardsBody]) {
    assert.match(innerHTML, /Kreditering/); assert.match(innerHTML, /Vannmerket/);
    assert.doesNotMatch(innerHTML, /credit-original|credit-card|full-original|full-card-alias|src=""/);
    assert.match(innerHTML, /ordinary/);
  }
  assert.match(elements.peopleGrid.innerHTML, /ordinary\.jpg/);
  assert.match(elements.timelineBody.innerHTML, /place\.jpg/);
  assert.match(elements.collectionCardsBody.innerHTML, /place-card\.jpg/);
  assert.match(elements.collectionCardsBody.innerHTML, /ordinary-card\.jpg/);
  assert.equal(elements.timelineProgressText.textContent, "Du har låst opp 4 kort");
});

test("Min samling recent People card keeps the details and neutral symbol for a credit-sensitive portrait", async () => {
  // Actual renderAll entry point in a DOM matching the profile overview.
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM('<body class="profile-page"><section data-panel="oversikt"><div class="profile-dashboard-grid"></div></section></body>', { url: "https://history-go.test/profile.html", runScripts: "outside-only" });
  try {
    const window = dom.window;
    window.PEOPLE = [{ id: "credit", name: "Kreditering", image: "credit-original.jpg", cardImage: "credit-card.jpg", imageMeta: { adjacentCredit: true } }];
    window.PLACES = [];
    window.BADGES = [];
    window.localStorage.setItem("people_collected", '{"credit":true}');
    const source = fs.readFileSync(fileURLToPath(new URL("../js/ui/personal-collection-v1.js", import.meta.url)), "utf8");
    window.eval(source);
    window.HGPersonalCollectionV1.renderAll();
    const recent = window.document.querySelector('[data-recent-type="person"]');
    assert.ok(recent);
    assert.match(recent.textContent, /Kreditering/);
    assert.ok(recent.querySelector('[data-open-collected="person"]'));
    assert.equal(recent.querySelector("img"), null);
    assert.ok(recent.querySelector(".collection-recent-symbol"));
  } finally { dom.window.close(); }
});

test("mini-profile last quiz keeps opted-in person names and only ordinary thumbnails", async () => {
  const { JSDOM } = await import("jsdom");
  const dom = new JSDOM('<body><a id="miniProfile"><span id="miniName"></span><span id="miniStats"><span id="linkPlaces"></span><span id="linkQuiz"></span></span><div id="miniLastQuiz"><img id="miniLastQuizImg" src=""><span id="miniLastQuizName"></span></div></a></body>', {url:"https://history-go.test/",runScripts:"outside-only"});
  try {
    const w = dom.window;
    const cases = [
      {id:"normal",name:"Vanlig",imageCard:"normal-card.jpg"},
      {id:"credit",name:"Kreditering",imageCard:"credited-card.jpg",imageMeta:{adjacentCredit:true}},
      {id:"full",name:"Fullt bilde",imageCard:"full-image.jpg",imageMeta:{preserveFullImage:true}},
      {id:"place",name:"Sted",cardImage:"place-card.jpg"}
    ];
    w.PEOPLE=cases.slice(0,3);w.PLACES=[cases[3]];
    let id="normal";
    w.HGLearningLog={getQuizHistory:()=>[{id}]};
    w.eval(fs.readFileSync(fileURLToPath(new URL("../js/ui/mini-profile.js",import.meta.url)),"utf8"));
    const img=w.document.getElementById("miniLastQuizImg");
    for(const [item,ordinary] of cases.map((p,i)=>[p,i===0||i===3])){
      id=item.id;w.initMiniProfile();
      assert.equal(w.document.getElementById("miniLastQuizName").textContent,item.name);
      assert.equal(w.document.getElementById("miniLastQuiz").style.display,"flex");
      assert.equal(w.document.getElementById("linkQuiz").textContent,"1 quizzer");
      assert.equal(img.hasAttribute("src"),ordinary);
      assert.equal(img.hidden,!ordinary);
      if(ordinary)assert.equal(img.getAttribute("src"),item.imageCard||item.cardImage);
    }
    w.HGLearningLog={getQuizHistory:()=>[]};
    w.initMiniProfile();
    assert.equal(w.document.getElementById("miniLastQuiz").style.display,"none");
  }finally{dom.window.close();}
});
