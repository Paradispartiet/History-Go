import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";

const root = process.cwd();
const read = file => fs.readFileSync(path.join(root, file), "utf8");

const tabsSource = read("js/ui/place-popup-tabs.js");
const directSource = read("js/ui/place-popup-direct-tabs.js");
const languageSource = read("js/ui/place-language-layer.js");
const unifiedSource = read("js/ui/place-unified-surface.ts");

function popupMarkup(id) {
  return `<div class="hg-popup place-popup-v2" id="${id}">
    <div class="hg-popup-inner">
      <article class="hg-place-popup-v2">
        <div class="hg-place-popup-body">
          <section class="hg-place-hero"></section>
          <section class="hg-place-about-section"><div class="hg-place-longread"><p>Om stedet</p></div></section>
        </div>
      </article>
    </div>
  </div>`;
}

test("popup tabs decorate only the explicitly supplied root", async () => {
  const dom = new JSDOM(`<!doctype html><body>${popupMarkup("a")}${popupMarkup("b")}</body>`, {
    url: "https://history-go.test/",
    runScripts: "outside-only",
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.showPlacePopup = () => null;
  window.showPlacePopup.__hgPlacePopupV2 = true;
  window.LEKSIKON_BY_PLACE = { p: [] };
  window.HGStories = { byPlace: { p: [] } };
  window.LESESPOR = [];
  window.HG_PLACE_OPEN_LANGUAGE = { p: null };
  window.eval(tabsSource);

  const popupA = window.document.getElementById("a");
  const popupB = window.document.getElementById("b");
  window.HGPlacePopupTabs.decoratePopup({ id: "p", name: "Place" }, popupB);
  await new Promise(resolve => window.setTimeout(resolve, 0));

  assert.equal(popupA.querySelector(".hg-place-popup-v2").hasAttribute("data-hg-place-tabs"), false);
  assert.equal(popupB.querySelector(".hg-place-popup-v2").getAttribute("data-hg-place-tabs"), "1");
  assert.ok(popupB.querySelector('[data-place-panel="about"]'));
  dom.window.close();
});

test("direct-tabs routing respects the explicit popup root", async () => {
  const dom = new JSDOM(`<!doctype html><body>${popupMarkup("a")}${popupMarkup("b")}</body>`, {
    url: "https://history-go.test/",
    runScripts: "outside-only",
    pretendToBeVisual: true
  });
  const { window } = dom;
  window.showPlacePopup = () => null;
  window.showPlacePopup.__hgPlacePopupV2 = true;
  window.LEKSIKON_BY_PLACE = { p: [] };
  window.HGStories = { byPlace: { p: [] } };
  window.LESESPOR = [];
  window.HG_PLACE_OPEN_LANGUAGE = { p: null };
  window.eval(tabsSource);
  window.eval(directSource);

  const popupA = window.document.getElementById("a");
  const popupB = window.document.getElementById("b");
  window.HGPlacePopupTabs.decoratePopup({ id: "p", name: "Place" }, popupB);
  window.HGPlacePopupDirectTabs.decoratePopup({ id: "p", name: "Place" }, popupB);
  await new Promise(resolve => window.setTimeout(resolve, 0));

  assert.equal(popupA.querySelector(".hg-place-popup-v2").hasAttribute("data-hg-place-tabs"), false);
  assert.equal(popupB.querySelector(".hg-place-popup-v2").dataset.hgDirectTabs, "1");
  assert.ok(popupB.querySelector('[data-place-panel="language"]'));
  dom.window.close();
});

test("legacy language keeps explicit root scoping while Phase 6 standard Places bypass popup decorators", () => {
  assert.match(languageSource, /async function decorateLanguage\(place, root = null\)/);
  assert.match(languageSource, /resolvePopupRoot\(root\)/);
  assert.doesNotMatch(unifiedSource, /HGPlacePopupTabs\?\.decoratePopup\?\.\(place, popup\)/);
  assert.doesNotMatch(unifiedSource, /HGPlacePopupDirectTabs\?\.decoratePopup\?\.\(place, popup\)/);
  assert.doesNotMatch(unifiedSource, /HGLanguageLayer\?\.decoratePopup\?\.\(place, popup\)/);
  assert.match(unifiedSource, /mountPlaceSheetPhase1\(place\)/);
  assert.match(unifiedSource, /dispatchDirectReady\(place, generation\)/);
});

test("legacy popup renders exact original source diagram separately without accepting remote or unlicensed photos", async () => {
 const dom = new JSDOM(`<!doctype html><body>${popupMarkup("a")}</body>`, {url:"https://history-go.test/",runScripts:"outside-only",pretendToBeVisual:true});
 const w=dom.window;
 const figure={type:"illustration_source",label:"Método",url:"https://example.com/source",previewImage:"bilder/steder/criciuma/sample_v2.webp",previewAlt:"Cinco pontos",credit:"History Go",license:"project_asset",rightsBasis:"original_editorial_vector_art_no_third_party_photo",assetSha256:"a".repeat(64)};
 const bad={...figure,url:"https://example.com/bad",previewImage:"https://example.com/remote.webp"};
 const p={id:"criciuma_example",name:"Lugar",externalLinks:[figure,bad]};
 try {
  w.showPlacePopup=()=>null;w.showPlacePopup.__hgPlacePopupV2=true;
  w.LEKSIKON_BY_PLACE={[p.id]:[]};w.HGStories={byPlace:{[p.id]:[]}};w.LESESPOR=[];w.HG_PLACE_OPEN_LANGUAGE={[p.id]:null};w.HG_I18N={getLang:()=>"pt",localizePlace:x=>x};
  w.eval(tabsSource);w.HGPlacePopupTabs.decoratePopup(p,w.document.getElementById("a"));
  await new Promise(resolve=>w.setTimeout(resolve,40));
  const fig=w.document.querySelector(".pc-sheet-editorial-illustrations");assert.ok(fig);
  assert.match(fig.textContent,/Ilustrações explicativas/);assert.match(fig.textContent,/não é fotografia/);
  assert.equal(fig.querySelectorAll("img").length,1);assert.equal(fig.querySelector("img").getAttribute("src"),figure.previewImage);
  assert.equal(fig.querySelector("img").getAttribute("alt"),figure.previewAlt);
 } finally {w.close();}
});
