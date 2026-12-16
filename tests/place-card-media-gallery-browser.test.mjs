import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const source = readFileSync(new URL("../js/ui/place-card.js", import.meta.url), "utf8");
const start = source.indexOf("function renderPlaceCardGallery(");
const end = source.indexOf("/** @param {HTMLElement|null} host @param {unknown} metadata */", start);
assert.ok(start >= 0 && end > start, "Gallery renderer must exist in canonical PlaceCard");
const renderer = source.slice(start,end);
const fixtures = Array.from({length:28}, (_,i)=>({
  sourceId:"fixture-"+i,
  title:"Testbilde "+i,
  section:i<15?"main":i<24?"standup2016":"standup2017",
  image:"bilder/places/galleries/testplace/candidates/test-"+i+".webp",
  imageMeta:{credit:"Testfotograf",license:"CC BY-SA 4.0",sourcePage:"https://example.org/photo/"+i,licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/",transformation:"Proporsjonal reduksjon"},
  editorialApproved:true
}));
const invalid = [
  {...fixtures[0]},
  {...fixtures[0],sourceId:"unapproved",editorialApproved:false},
  {...fixtures[0],sourceId:"incomplete",imageMeta:{}},
  {...fixtures[0],sourceId:"unsafe",imageMeta:{...fixtures[0].imageMeta,sourcePage:"javascript:alert(1)"}},
  {...fixtures[0],sourceId:"invalid-path",image:"bilder/places/../../test.webp"}
];
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/2ZkAAAAASUVORK5CYII=","base64");

for (const width of [375,1440]) {
  test("PlaceCard gallery media contract at "+width+"px", async()=>{
    const browser=await chromium.launch({headless:true});
    try{
      const page=await browser.newPage({viewport:{width,height:900}});
      const errors=[];
      page.on("pageerror",e=>errors.push(String(e)));
      await page.route("https://gallery.test/**",async route=>{
        const url=route.request().url();
        if(url.endsWith("test-1.webp"))return route.fulfill({status:404,body:"missing"});
        if(url.endsWith(".webp"))return route.fulfill({contentType:"image/png",body:png});
        return route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="nb"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="host"></div><div id="quiz">Quiz</div></body></html>'});
      });
      await page.goto("https://gallery.test/");
      await page.addScriptTag({content:renderer});
      await page.evaluate(rows=>window.renderPlaceCardGallery(document.getElementById("host"),rows,"testplace"),[...fixtures,...invalid]);
      const trigger=page.locator("#pcMediaGalleryButton");
      assert.equal(await trigger.textContent(),"Bilder (28)");
      assert.equal(await page.locator("#pcMediaGalleryDialog").count(),0);
      await trigger.click();
      const dialog=page.locator("#pcMediaGalleryDialog");
      assert.equal(await dialog.evaluate(d=>d.open),true);
      assert.equal(await dialog.locator("button[aria-pressed]").count(),12);
      assert.match(await dialog.locator("figcaption").innerText(),/Testfotograf.*CC BY-SA 4.0/);
      assert.equal(await dialog.getByRole("link",{name:"Lisens"}).getAttribute("href"),fixtures[0].imageMeta.licenseUrl);
      assert.ok((await dialog.boundingBox()).width<=width);
      await dialog.getByRole("button",{name:"Neste",exact:true}).click();
      await dialog.getByText("Bildet kunne ikke lastes. Velg et annet bilde.").waitFor({state:"visible"});
      await page.keyboard.press("ArrowRight");
      assert.equal(await dialog.locator("figure img").getAttribute("alt"),"Testbilde 2");
      await page.evaluate(rows=>window.renderPlaceCardGallery(document.getElementById("host"),structuredClone(rows),"testplace"),fixtures);
      assert.equal(await dialog.evaluate(d=>d.open),true,"same gallery redraw preserves modal");
      assert.equal(await dialog.locator("figure img").getAttribute("alt"),"Testbilde 2","same gallery redraw preserves selection");
      await page.evaluate(rows=>{
        const reorder=value=>Array.isArray(value)?value.map(reorder):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().reverse().map(key=>[key,reorder(value[key])])):value;
        const host=document.createElement("div");
        document.getElementById("host").replaceWith(host);
        host.id="host";
        window.renderPlaceCardGallery(host,reorder(rows),"testplace");
      },fixtures);
      assert.equal(await dialog.evaluate(d=>d.open),true,"equivalent runtime projection preserves modal across host replacement");
      assert.equal(await dialog.locator("figure img").getAttribute("alt"),"Testbilde 2","key order cannot reset selection");
      await page.evaluate(()=>{window.renderPlaceCardGallery(null,undefined,"testplace");window.renderPlaceCardGallery(document.getElementById("host"),undefined,"testplace");});
      assert.equal(await dialog.evaluate(d=>d.open),true,"incomplete same-place hydration keeps dialog");
      assert.equal(await dialog.locator("figure img").getAttribute("alt"),"Testbilde 2");
      await dialog.getByRole("button",{name:"Neste side",exact:true}).click();
      assert.equal(await dialog.locator("figure img").getAttribute("alt"),"Testbilde 12");
      await dialog.getByRole("combobox",{name:"Velg bildeserie"}).selectOption("standup2017");
      assert.equal(await dialog.locator("button[aria-pressed]").count(),4);
      await dialog.getByRole("button",{name:"Testbilde 27",exact:true}).click();
      assert.equal(await dialog.locator("figure img").getAttribute("alt"),"Testbilde 27");
      assert.equal(await dialog.getByRole("button",{name:"Neste",exact:true}).isDisabled(),true);
      await page.keyboard.press("Escape");
      await dialog.waitFor({state:"detached"});
      assert.equal(await trigger.evaluate(b=>document.activeElement===b),true);
      await trigger.click();
      await page.evaluate(()=>window.renderPlaceCardGallery(document.getElementById("host"),[],"testplace"));
      assert.equal(await page.locator("#pcMediaGalleryDialog").count(),0);
      assert.equal(await trigger.count(),0);
      assert.equal(await page.locator("#quiz").innerText(),"Quiz");
      assert.deepEqual(errors,[]);
    }finally{await browser.close();}
  });
}
test("Canonical PlaceCard includes gallery cleanup and renderer hook",()=>{
  assert.match(source,/function collapsePlaceCard\([^)]*\) \{\s*const galleryDialog = document\.getElementById\("pcMediaGalleryDialog"\);\s*if \(explicitUserAction\) galleryDialog\?\.remove\(\)/);
  assert.match(source,/function hidePlaceCardUntilReady\(\) \{\s*document\.getElementById\("pcMediaGalleryDialog"\)\?\.remove\(\)/);
  assert.match(source,/renderPlaceCardGallery\(headerHeroEl\?\.querySelector\("\.pc-heading-content"\) \|\| null, place\.mediaGallery, nextPlaceId\)/);
});
