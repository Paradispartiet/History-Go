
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
        await page.addStyleTag({path:"css/place-card-magazine.css"});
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
          window.showPlaceCardRoundPopup = ({title,html,kind}) => {
            window.__opened.push({title,kind});
            document.getElementById("fixturePeoplePopup")?.remove();
            const popup=document.createElement("div");
            popup.id="fixturePeoplePopup";
            popup.innerHTML=html;
            popup.style.cssText="position:fixed;inset:12px;z-index:99999;overflow:auto;background:white;color:black";
            document.body.appendChild(popup);
          };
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
            const description=document.createElement("span");
            description.className="pc-person-desc";
            description.textContent="Kort biografi om person "+id;
            row.append(img,title,description);
            row.onclick = () => window.__opened.push(id);
            list.append(row);
          }
        }, picture);
        await page.addScriptTag({path:"js/ui/place-card-round-gallery.js"});
        const history = page.locator('[data-pc-people-context-section="history"]');
        const learning = page.locator('[data-pc-people-context-section="learning"]');
        await history.waitFor();
        await learning.waitFor();
        assert.equal(await page.locator(".pc-people-context-group").count(),2);
        const lead=history.locator(".pc-people-context-group");
        assert.equal(await lead.locator(".pc-people-context-name").textContent(),"Person a");
        assert.match(await lead.textContent(),/Kort biografi om person a/);
        const geometry=await lead.locator(".pc-people-context-cover").boundingBox();
        assert.ok(geometry && geometry.width >= 44 && Math.abs(geometry.width-geometry.height) <= 1,
          name + " portrait must be circular and touch-sized at " + width);
        await lead.locator("img").tap();
        assert.deepEqual(await page.locator("#fixturePeoplePopup [data-person]").evaluateAll(rows=>rows.map(row=>row.dataset.person)),[..."abcdefgh"]);
        await page.locator("#fixturePeoplePopup").evaluate(node=>node.remove());
        const pageWidth=await page.evaluate(()=>({actual:document.documentElement.scrollWidth,viewport:innerWidth}));
        assert.ok(pageWidth.actual<=pageWidth.viewport+1,"no horizontal page overflow: "+name+" "+width+" "+JSON.stringify(pageWidth));
        await learning.locator(".pc-people-context-cover").tap();
        assert.deepEqual(await page.locator("#fixturePeoplePopup [data-person]").evaluateAll(rows=>rows.map(row=>row.dataset.person)),["i"]);
        assert.deepEqual(await page.evaluate(()=>window.__opened),[{title:"Historisk miljø",kind:"people"},{title:"Faglig miljø",kind:"people"}]);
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
