import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const SOURCE = fs.readFileSync(new URL("../js/core/bottomSheetController.js", import.meta.url), "utf8");

function createCard(classes = [], placeId = "") {
  const names = new Set(classes);
  const attributes = new Map();
  return {
    dataset: { currentPlaceId: placeId },
    classList: {
      contains: name => names.has(name),
      add: (...values) => values.forEach(value => names.add(value)),
      remove: (...values) => values.forEach(value => names.delete(value)),
    },
    setAttribute: (name, value) => attributes.set(name, String(value)),
    getAttribute: name => attributes.get(name) || null,
  };
}

function setup() {
  let currentCard = createCard();
  const window = {};
  const document = {
    getElementById: id => id === "placeCard" ? currentCard : null,
  };
  vm.runInNewContext(SOURCE, { window, document, console: { trace() {} } }, {
    filename: "js/core/bottomSheetController.js",
  });
  return {
    controller: window.bottomSheetController,
    card: () => currentCard,
    replaceCard: card => { currentCard = card; },
  };
}

test("reinitialization after background load preserves an open PlaceCard", () => {
  const app = setup();
  app.controller.init();
  assert.equal(app.card().classList.contains("is-hidden"), true);
  app.card().dataset.currentPlaceId = "groruddammen";
  app.controller.open();
  assert.equal(app.card().classList.contains("is-open"), true);
  app.controller.init(); // bootBackground repeats this after initial startup
  assert.equal(app.card().classList.contains("is-open"), true);
  assert.equal(app.card().classList.contains("is-hidden"), false);
  assert.equal(app.card().getAttribute("aria-hidden"), "false");
  assert.equal(app.card().dataset.currentPlaceId, "groruddammen");
});

test("a newly mounted active PlaceCard retains its open state", () => {
  const app = setup();
  app.controller.init();
  const replacement = createCard(["is-open"], "groruddammen");
  app.replaceCard(replacement);
  app.controller.init();
  assert.equal(replacement.classList.contains("is-open"), true);
  assert.equal(replacement.classList.contains("is-hidden"), false);
  assert.equal(replacement.getAttribute("aria-hidden"), "false");
});

test("a newly mounted unselected PlaceCard still starts hidden", () => {
  const app = setup();
  app.controller.init();
  const replacement = createCard(["is-open"]);
  app.replaceCard(replacement);
  app.controller.init();
  assert.equal(replacement.classList.contains("is-open"), false);
  assert.equal(replacement.classList.contains("is-hidden"), true);
  assert.equal(replacement.getAttribute("aria-hidden"), "true");
});

const PLACE_CARD_SOURCE = fs.readFileSync(new URL("../js/ui/place-card.js", import.meta.url), "utf8");

function setupActualPlaceCardState() {
  const card = createCard();
  const mini = {...createCard(),style:{}};
  const body = createCard();
  const values = new Map();
  const localStorage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key,value) => values.set(key,String(value))
  };
  const document = {
    body,
    getElementById: id => id === "placeCard" ? card : id === "pcMini" ? mini : null
  };
  mini.addEventListener = () => {};
  const window = {};
  const ctx = vm.createContext({window,document,localStorage,console:{trace(){}}});
  vm.runInContext(SOURCE,ctx,{filename:"js/core/bottomSheetController.js"});
  // Exercise the existing controller plus real PlaceCard visibility functions,
  // not a reimplementation of their persistence or state transitions.
  function actual(name,next) {
    const from=PLACE_CARD_SOURCE.indexOf("function "+name+"(");
    const to=PLACE_CARD_SOURCE.indexOf(next,from);
    assert.ok(from>=0&&to>from,`missing ${name}`);
    return PLACE_CARD_SOURCE.slice(from,to);
  }
  const visibility=actual("forcePlaceCardOpenState","\nfunction ") ;
  const bridge=PLACE_CARD_SOURCE.slice(
    PLACE_CARD_SOURCE.indexOf("function setPlaceCardMiniVisible("),
    PLACE_CARD_SOURCE.indexOf("window.initPlaceCardCollapse = initPlaceCardCollapse;")
  );
  vm.runInContext(visibility+"\n"+bridge,ctx,{filename:"js/ui/place-card.js"});
  const forceOpen=(placeId,collapsed=false)=>{ctx.testCard=card;ctx.testPlaceId=placeId;ctx.testCollapsed=collapsed;vm.runInContext("forcePlaceCardOpenState(testCard,testPlaceId,testCollapsed);",ctx);};
  const collapse=()=>vm.runInContext("collapsePlaceCard();",ctx);
  const reinitialize=()=>{vm.runInContext("initPlaceCardCollapse();",ctx);window.bottomSheetController.init();};
  window.bottomSheetController.init();
  return {card,mini,localStorage,forceOpen,collapse,reinitialize};
}

test("opening a real PlaceCard replaces the stale map-collapse state before background initialization",()=>{
  const app=setupActualPlaceCardState();
  app.collapse(); // dedicated map view previously persisted collapsed=1
  assert.equal(app.localStorage.getItem("hg_placecard_collapsed_v1"),"1");
  app.forceOpen("bjorvika");
  assert.equal(app.card.getAttribute("aria-hidden"),"false");
  app.reinitialize(); // bootBackground's late initPlaceCardCollapse + controller.init
  assert.equal(app.card.getAttribute("aria-hidden"),"false");
  assert.equal(app.card.classList.contains("is-open"),true);
  assert.equal(app.card.classList.contains("is-hidden"),false);
  assert.equal(app.card.dataset.currentPlaceId,"bjorvika");
  assert.equal(app.localStorage.getItem("hg_placecard_collapsed_v1"),"0");
});

test("same-place hydration honors a real user collapse; a new open clears only the stale collapse state",()=>{
  const app=setupActualPlaceCardState();
  app.forceOpen("bjorvika");
  app.collapse();
  assert.equal(app.card.dataset.userCollapsedPlaceId,"bjorvika");
  app.forceOpen("bjorvika",true);
  app.reinitialize();
  assert.equal(app.card.getAttribute("aria-hidden"),"true");
  assert.equal(app.mini.style.display,"block");
  assert.equal(app.localStorage.getItem("hg_placecard_collapsed_v1"),"1");
  app.forceOpen("groruddammen");
  app.reinitialize();
  assert.equal(app.card.getAttribute("aria-hidden"),"false");
  assert.equal(app.card.dataset.userCollapsedPlaceId,undefined);
  assert.equal(app.card.dataset.currentPlaceId,"groruddammen");
  assert.equal(app.localStorage.getItem("hg_placecard_collapsed_v1"),"0");
});
