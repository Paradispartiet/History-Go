import assert from "node:assert/strict";
import { chromium } from "playwright";
import path from "node:path";

// Exercise the built Place Sheet renderer in real Chromium, not a reimplementation.
const fixtures = [
  {id:"exact",year:1901,date:"1901",expected:"1901"},
  {id:"approximate",year:null,date:"Kring 1160",dating:{kind:"approximate",year:1160,label:"Kring 1160"},expected:"Kring 1160"},
  {id:"range",year:null,date:"410–560 e.Kr.",dating:{kind:"range",start_year:410,end_year:560,label:"410–560 e.Kr."},expected:"410–560 e.Kr."},
  {id:"period",year:null,date:"Bronsealderen",dating:{kind:"period",label:"Bronsealderen"},expected:"Bronsealderen"},
  {id:"age",year:null,date:"Kring 1,5 milliardar år sidan",dating:{kind:"age",years_ago:1500000000,label:"Kring 1,5 milliardar år sidan"},expected:"Kring 1,5 milliardar år sidan"},
  {id:"unknown",year:null,date:"Ukjend datering",dating:{kind:"unknown",label:"Ukjend datering",reason:"Registeret oppgjev ikkje alder."},expected:"Ukjend datering"},
  {id:"legacy",year:1820,expected:"1820"},
  {id:"legacy-zero",year:0,expected:"0"},
  {id:"legacy-bce",year:-57,expected:"-57"},
  {id:"legacy-undated",year:null,expected:null},
  {id:"escaped",year:null,dating:{kind:"period",label:"Periode <test>"},expected:"Periode <test>"}
];
const browser = await chromium.launch({headless:true});
try {
  for (const width of [390,1440]) {
    const page = await browser.newPage({viewport:{width,height:900}});
    try {
      await page.setContent("<!doctype html><html><head></head><body><main class='pc-sheet-canonical-stories' id='host'></main></body></html>");
      await page.addStyleTag({path:path.resolve("css/place-sheet.css")});
      await page.addScriptTag({path:path.resolve("dist/web/place-unified-surface.js")});
      const mounted = await page.evaluate(rows => {
        window.HGStories={getByPlace:id=>id==="dating-place"?rows.map(({expected,...row})=>({...row,title:row.id,story:"Historisk fortelling",sources:[{title:"Kilde",url:"https://example.com/"}]})):[]};
        const api=window.HGPlaceSheetSections?.stories;
        return Boolean(api?.mount(document.getElementById("host"),{id:"dating-place"}));
      },fixtures);
      assert.ok(mounted,"Canonical Stories failed to mount");
      assert.equal(await page.locator("#host .pc-story").count(),fixtures.length);
      for(const fixture of fixtures){
        const article=page.locator('#host [data-story-id="'+fixture.id+'"]');
        assert.equal(await article.count(),1);
        const badge=article.locator(".pc-story-year-badge");
        if(fixture.expected===null){assert.equal(await badge.count(),0);}
        else {
          assert.equal(await badge.count(),1);
          assert.equal(await badge.textContent(),fixture.expected);
          assert.ok(await badge.isVisible(),fixture.id+" date must be visible at "+width);
        }
        assert.equal(await article.locator(".pc-story-body").textContent(),"Historisk fortelling");
        assert.equal(await article.locator(".pc-story-source").getAttribute("href"),"https://example.com/");
        assert.equal(await article.locator("test").count(),0);
        console.log("PASS "+width+"px "+fixture.id);
      }
    } finally { await page.close(); }
  }
} finally { await browser.close(); }
console.log("PASS "+fixtures.length*2+" Story dating browser scenarios");
