
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const picture = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#846e55"/></svg>');
const fixture = `<!doctype html><html lang="nb"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body class="hg-app"><div id="placeCard" class="is-open is-unified-place is-place-sheet-direct" data-current-place-id="pilot">
  <div data-hg-place-sheet-shell="1" data-place-id="pilot">
    <div class="pc-sheet-explore-grid">Om stedet</div>
    <section data-hg-place-sheet-section="history">Historie</section>
    <section data-hg-place-sheet-section="learning">Læring</section>
  </div>
  <div id="pcPeopleIcon" hidden></div>
  <div id="pcPeopleList" hidden></div>
</div></body></html>`;
for (const [name, engine] of [["Chromium", chromium], ["WebKit", webkit]]) {
  const browser = await engine.launch({headless:true});
  try {
    for (const [width, height] of [[390,844],[820,1180],[1180,820]]) {
      const page = await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true});
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      try {
        await page.setContent(fixture);
        await page.addStyleTag({path:"css/placeCard.css"});
        // Isolate gallery geometry from the map/bottom-sheet controller:
        // this fixture tests the real gallery and CSS, not full app startup.
        await page.addStyleTag({content:"#placeCard{position:relative!important;inset:auto!important;transform:none!important;display:block!important;visibility:visible!important;opacity:1!important;width:100%!important;box-sizing:border-box!important;max-width:none!important;height:auto!important;max-height:none!important;overflow:visible!important}body{margin:0!important} [data-hg-place-sheet-shell]{padding:16px;box-sizing:border-box;width:100%}"});
        const baseline = await page.evaluate(() => ({actual:document.documentElement.scrollWidth,viewport:innerWidth}));
        assert.ok(baseline.actual <= baseline.viewport + 1, "fixture must fit before adding People: " + JSON.stringify(baseline));
        await page.evaluate(picture => {
          window.PLACES = [{id:"pilot",people_groups:[
            {title:"Historisk miljø",section:"history",person_ids:["a","b","c","d","e","f","g","h"]},
            {title:"Faglig miljø",section:"learning",person_ids:["i"]}
          ]}];
          window.__opened = [];
          const list = document.getElementById("pcPeopleList");
          for(const id of "abcdefghi") {
            const row = document.createElement("button");
            row.dataset.person = id;
            const img = document.createElement("img");
            img.src = picture;
            img.alt = "Person " + id;
            const title = document.createElement("span");
            title.className = "pc-person-name";
            title.textContent = "Person " + id;
            row.append(img,title);
            row.onclick = () => window.__opened.push(id);
            list.append(row);
          }
        }, picture);
        await page.addScriptTag({path:"js/ui/place-card-round-gallery.js"});
        const history = page.locator('[data-pc-people-context-section="history"]');
        const learning = page.locator('[data-pc-people-context-section="learning"]');
        await history.waitFor();
        await learning.waitFor();
        assert.equal(await page.locator("[data-pc-people-context-person]").count(),9);
        await history.locator("summary").tap();
        assert.equal(await history.locator("details").getAttribute("open"),"");
        const target = history.locator('[data-pc-people-context-person="a"]');
        const geometry = await target.locator(".pc-people-context-portrait").boundingBox();
        assert.ok(geometry && geometry.width >= 44 && Math.abs(geometry.width-geometry.height) <= 1,
          name + " portrait must be circular and touch-sized at " + width);
        await target.tap();
        assert.deepEqual(await page.evaluate(() => window.__opened),["a"]);
        const scrollState = await history.locator(".pc-people-context-members").evaluate(node => ({
          width:node.clientWidth,scrollWidth:node.scrollWidth,overflow:getComputedStyle(node).overflowX
        }));
        assert.equal(scrollState.overflow,"auto");
        if (width === 390) assert.ok(scrollState.scrollWidth > scrollState.width,"large group scrolls internally on phone");
        const pageWidth = await page.evaluate(() => ({actual:document.documentElement.scrollWidth,viewport:innerWidth}));
        assert.ok(pageWidth.actual <= pageWidth.viewport + 1, "no horizontal page overflow: " + name + " " + width + " " + JSON.stringify(pageWidth));
        await learning.locator("summary").tap();
        await learning.locator('[data-pc-people-context-person="i"]').tap();
        assert.deepEqual(await page.evaluate(() => window.__opened),["a","i"]);
        assert.deepEqual(errors,[]);
        console.log(name + " contextual People touch and geometry OK at " + width + "x" + height);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
