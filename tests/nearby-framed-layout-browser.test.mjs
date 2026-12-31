import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium, webkit } from "playwright";

const root = process.cwd();
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const headerStart = html.indexOf('<header class="site-header">');
const headerEnd = html.indexOf('</header>', headerStart);
const nearbyStart = html.indexOf('<div id="nearbyListContainer"');
const nearbyEnd = html.indexOf('<div id="toast"', nearbyStart);
assert.ok(headerStart >= 0 && headerEnd > headerStart && nearbyStart > headerEnd
  && nearbyEnd > nearbyStart, "Header and canonical Explore drawer exist");
assert.equal((html.match(/id="nearbyExploreToggle"/g) || []).length, 1,
  "Utforsk must have exactly one toggle button in the document");
const headerMarkup = html.slice(headerStart, headerEnd + '</header>'.length);
assert.match(headerMarkup, /<button id="nearbyExploreToggle"/,
  "The single Utforsk button is inside header");
assert.match(headerMarkup, /id="nearbyExploreToggle"[\s\S]*?<a id="miniProfile"/,
  "Utforsk must precede the mini-profile in header markup");
const nearbyMarkup = html.slice(nearbyStart, nearbyEnd);

const fixture = [
  '<!doctype html><html><head><meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  '<link rel="stylesheet" href="/css/theme.css">',
  '<link rel="stylesheet" href="/css/base.css">',
  '<link rel="stylesheet" href="/css/layout.css">',
  '<link rel="stylesheet" href="/css/nearby.css">',
  '<link rel="stylesheet" href="/css/nearby-explore-guide.css">',
  '<link rel="stylesheet" href="/css/themed-collections.css">',
  '<link rel="stylesheet" href="/css/miniProfile.css">',
  '<link rel="stylesheet" href="/css/people.css">',
  '<link rel="stylesheet" href="/css/nature.css">',
  '<style>:root{--hg-visual-header-height:56px;--hg-visual-footer-height:72px}',
  '#mapLayer{background:repeating-linear-gradient(45deg,#263b28 0 20px,#315035 20px 40px)}',
  '</style></head><body class="hg-app">',
  '<div id="mapLayer"></div>',
  headerMarkup,
  nearbyMarkup,
  '<footer class="app-footer"></footer>',
  '<script src="/js/ui/nearby-drawer.js"></script>',
  '<script src="/dist/web/leftPanelMode.js"></script>',
  '<script src="/dist/web/nearbyFilterControls.js"></script>',
  '<script src="/dist/web/left-panel.js"></script>',
  '<script src="/js/ui/nearby-explore-guide.js"></script>',
  '<script>',
  'document.body.classList.toggle("hg-phone", innerWidth <= 520);',
  'document.documentElement.style.setProperty("--hg-visual-footer-height", innerWidth <= 520 ? "60px" : "72px");',
  'for (const id of ["nearbyList","leftPeopleList","leftNatureList","leftRoutesList","leftBadgesList"]) {',
  '  const list = document.getElementById(id);',
  '  for (let i = 0; i < 24; i++) {',
  '    const card = document.createElement("div");',
  '    card.className = "nearby-item";',
  '    card.innerHTML = \'<div class="nearby-thumbWrap"></div>\' +',
  '      \'<div class="nearby-content"><div class="nearby-title">Historisk sted \' + i +',
  '      \'</div><div class="nearby-meta">450 m unna</div></div>\';',
  '    list.appendChild(card);',
  '  }',
  '}',
  'window.initLeftPanel();',
  '</script>',
  '</body></html>'
].join("\n");

const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname === "/__audit__/nearby.html") {
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(fixture);
    return;
  }
  if (!["/css/theme.css", "/css/base.css", "/css/layout.css", "/css/nearby.css",
    "/css/nearby-explore-guide.css", "/css/themed-collections.css", "/js/ui/nearby-explore-guide.js",
    "/dist/web/leftPanelMode.js", "/dist/web/nearbyFilterControls.js", "/dist/web/left-panel.js",
    "/css/miniProfile.css", "/css/people.css", "/css/nature.css",
    "/js/ui/nearby-drawer.js"].includes(pathname)) {
    response.writeHead(404); response.end("not found"); return;
  }
  response.writeHead(200, { "content-type": pathname.endsWith(".css")
    ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8" });
  response.end(fs.readFileSync(path.join(root, pathname.slice(1))));
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
async function assertCompactToolbar(page, width) {
  const selector = "#nearbyListContainer .nearby-row1";
  const controls = await page.locator(selector).evaluate(row => {
    const elements = [...row.querySelectorAll("button")].filter(el => getComputedStyle(el).display !== "none");
    const b = row.getBoundingClientRect();
    return {left:b.left, right:b.right, scrollWidth:row.scrollWidth, clientWidth:row.clientWidth,
      buttons:elements.map(el => {const r=el.getBoundingClientRect(); return {id:el.id||el.dataset.leftmode||
        (el.hasAttribute("data-open-explore-collections")?"collections":""),left:r.left,right:r.right,
        center:r.top+r.height/2,width:r.width,height:r.height, labelFits:!el.querySelector(".nearby-tab-label")||el.querySelector(".nearby-tab-label").getBoundingClientRect().width<=r.width+1, label:el.getAttribute("aria-label")||el.textContent.trim()};})};
  });
  assert.deepEqual(controls.buttons.map(el=>el.id),["nearbyFilterBtn","nearbyBadgeFilterBtn","nearbyFavoritesFilterBtn","nearbySortBtn","nearby","people","nature","routes","collections"],"All four filters, four tabs and Collections share the same toolbar at "+width);
  assert.ok(controls.buttons.every(el=>el.left>=controls.left-1&&el.right<=controls.right+1&&el.width>=24&&el.height>=28&&el.labelFits&&el.label),"Every control must be visible, labelled and tappable at "+width+" "+JSON.stringify(controls));
  assert.ok(controls.buttons.every(el=>Math.abs(el.center-controls.buttons[0].center)<=1.5),"All control centers occupy a single row at "+width);
  assert.ok(controls.buttons.every((el,i)=>!i||el.left>=controls.buttons[i-1].right-1),"Controls never overlap at "+width+" "+JSON.stringify(controls));
  assert.ok(controls.scrollWidth<=controls.clientWidth+1,"No horizontal toolbar scroll at "+width);
  const starContrast=await page.locator("#nearbyFavoritesFilterBtn").evaluate(el=>{
    const luminance = color => color.match(/\d+/g).slice(0,3).map(Number).map(v => v/255).map(v => v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
    const style=getComputedStyle(el);
    const a=luminance(style.color), b=luminance(style.backgroundColor);
    return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
  });
  assert.ok(starContrast>=4.5,"Favorite icon stays legible against dark toolbar at "+width+": "+starContrast);
  const collections=page.locator("[data-open-explore-collections]");
  assert.equal(await collections.count(),1);
  assert.equal(await collections.getAttribute("aria-haspopup"),"dialog");
  assert.ok(await collections.getAttribute("aria-label"),"Collections has an accessible name");
  assert.equal(await collections.locator("strong, small").count(),0,"Collections is an icon, not a card");
}
async function setToolbarLanguage(page,lang) {
  const dict=JSON.parse(fs.readFileSync(path.join(root,"data/i18n/ui/"+lang+".json"),"utf8"));
  await page.evaluate(({lang,dict})=>{
    document.documentElement.lang=lang;
    for(const el of document.querySelectorAll(".nearby-row1 [data-i18n]"))el.textContent=dict[el.dataset.i18n];
    for(const el of document.querySelectorAll(".nearby-row1 [data-hg-i18n-aria-label]")){
      const value=dict[el.getAttribute("data-hg-i18n-aria-label")];
      if(value)el.setAttribute("aria-label",value);
    }
  },{lang,dict});
}
async function assertLanguagesFit(page,width) {
  for(const lang of ["nb","en","es","pt"]) {
    await setToolbarLanguage(page,lang);
    await assertCompactToolbar(page,width+"/"+lang);
  }
  await setToolbarLanguage(page,"nb");
  if(width>=360){
    assert.ok(await page.locator(".nearby-tab-label").evaluateAll(labels=>labels.every(el=>el.getBoundingClientRect().width>1)),"Norwegian labels remain visible at "+width);
  }
}
let browser;
let safariBrowser;
try {
  browser = await chromium.launch({ headless: true, ...(process.env.HG_CHROMIUM_EXECUTABLE ? { executablePath: process.env.HG_CHROMIUM_EXECUTABLE } : {}) });
  for (const [width, height] of [[320, 700], [360, 780], [390, 844], [412, 915], [768, 1024], [1024, 900], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto("http://127.0.0.1:" + port + "/__audit__/nearby.html", { waitUntil: "load" });
    assert.equal(await page.locator("#nearbyExploreToggle").count(), 1,
      "Only one Utforsk button at " + width);
    assert.equal(await page.locator("header.site-header .top-actions > #nearbyExploreToggle").count(), 1,
      "Utforsk is a direct header action at " + width);
    assert.equal(await page.locator("#nearbyExploreToggle").getAttribute("aria-controls"), "nearbyListContainer");
    assert.equal(await page.locator("#miniProfile").evaluate(el => el.previousElementSibling?.id),
      "nearbyExploreToggle", "Utforsk immediately precedes mini-profile at " + width);
    const before = await page.evaluate(() => {
      const bounds = selector => document.querySelector(selector).getBoundingClientRect();
      const header = bounds("header.site-header");
      const logo = bounds("header.site-header .hg-brand");
      const toggle = bounds("#nearbyExploreToggle");
      const profile = bounds("#miniProfile");
      return {
        headerBottom: header.bottom,
        profileLeft: profile.left,
        profileTop: profile.top,
        profileBottom: profile.bottom,
        toggleTop: toggle.top,
        toggleBottom: toggle.bottom,
        toggleLeft: toggle.left,
        toggleRight: toggle.right,
        logoRight: logo.right,
        pageScrollWidth: document.documentElement.scrollWidth
      };
    });
    assert.ok(before.toggleTop >= -1 && before.toggleBottom <= before.headerBottom + 1,
      "Utforsk fits vertically in the header at " + width);
    assert.ok(before.toggleLeft >= before.logoRight - 1,
      "Utforsk does not overlap the logo at " + width);
    assert.ok(before.toggleRight <= before.profileLeft + 1
      && before.profileLeft - before.toggleRight <= 10,
      "Utforsk stays directly to the left of mini-profile at " + width);
    assert.ok(before.toggleTop < before.profileBottom && before.toggleBottom > before.profileTop,
      "Utforsk and mini-profile remain in the same header row at " + width);
    assert.ok(before.toggleRight <= width - 2 && before.pageScrollWidth <= width + 1,
      "No horizontal header overflow at " + width);
    assert.equal(await page.locator("#nearbyListContainer").evaluate(node => getComputedStyle(node).display), "none",
      "Explore must start closed");
    await page.locator("#nearbyExploreToggle").click();
    assert.equal(await page.locator("#nearbyExploreToggle").getAttribute("aria-expanded"), "true");
    // New toolbar must not push the classic drawer out of the map frame.
    const categoryTabs = page.locator("#nearbyListContainer .nearby-tab");
    await assertLanguagesFit(page,width);
    if(process.env.HG_TOOLBAR_SCREENSHOTS&&[320,360,390,412,768].includes(width)){fs.mkdirSync(process.env.HG_TOOLBAR_SCREENSHOTS,{recursive:true});await page.locator("#nearbyListContainer .nearby-row1").screenshot({path:path.join(process.env.HG_TOOLBAR_SCREENSHOTS,"toolbar-"+width+".png")});}
    assert.equal(await categoryTabs.count(), 4, "Merker removed from header only at " + width);
    const tabMetrics = await categoryTabs.first().evaluate(el => ({
      height: el.getBoundingClientRect().height,
      fontSize: Number.parseFloat(getComputedStyle(el).fontSize)
    }));
    assert.ok(tabMetrics.height <= (width <= 520 ? 35 : 37),
      "Compact category tabs fit at " + width + ": " + JSON.stringify(tabMetrics));
    assert.ok(tabMetrics.fontSize <= (width <= 520 ? 12.5 : 13.5),
      "Compact category text at " + width);
    await page.locator("#nearbyQuickSearch").fill("sted 3");
    await page.waitForFunction(() => document.querySelector("#nearbySearchCount")?.textContent === "1 av 24 treff");
    assert.equal(await page.locator("#nearbyList > .nearby-item:visible").count(), 1,
      "Search filters the actual existing cards at " + width);
    assert.match(await page.locator("#nearbySearchCount").textContent(), /1 av 24 treff/);
    await page.locator("#nearbyQuickSearch").fill("");
    await page.waitForFunction(() => [...document.querySelectorAll("#nearbyList > .nearby-item")].every(el => !el.hidden));
    await page.locator("#nearbyGuideToggle").click();
    assert.equal(await page.locator("#nearbyGuideToggle").getAttribute("aria-expanded"), "true");
    assert.equal(await page.locator("#nearbyGuidePanel").isVisible(), true);
    await page.locator('[data-hg-guide-action="badges"]').click();
    assert.equal(await page.evaluate(()=>window.HGLeftPanelMode.getActiveMode()),"badges","Badges remain accessible through Veiviser after tab removal");
    assert.equal(await page.locator("#leftBadgesList").isVisible(),true);
    await page.locator('[data-leftmode="nearby"]').click();
    assert.equal(await page.evaluate(()=>window.HGLeftPanelMode.getActiveMode()),"nearby");
    const state = await page.evaluate(() => {
      const rect = element => {
        const { x, y, right, bottom, width, height } = element.getBoundingClientRect();
        return { x, y, right, bottom, width, height };
      };
      const panel = document.getElementById("nearbyListContainer");
      const list = document.getElementById("nearbyList");
      return {
        header: rect(document.querySelector("header.site-header")),
        panel: rect(panel),
        list: rect(list),
        first: rect(list.children[0]),
        second: rect(list.children[1]),
        gridDisplay: getComputedStyle(list).display,
        scrollable: list.scrollHeight > list.clientHeight,
        hiddenDisplays: ["leftPeopleList","leftNatureList","leftRoutesList","leftBadgesList"]
          .map(id => getComputedStyle(document.getElementById(id)).display)
      };
    });
    assert.ok(state.panel.x >= (width <= 600 ? 9 : 15), "map margin left at " + width);
    assert.ok(state.panel.right <= width - (width <= 600 ? 9 : 15), "map margin right at " + width);
    assert.ok(Math.abs(state.panel.y - (state.header.bottom + 12)) <= 2,
      "Explore sits directly under header at " + width);
    assert.ok(state.panel.bottom <= height - (width <= 520 ? 70 : 88),
      "footer clearance at " + width);
    assert.ok(state.panel.height > (height - 146) * 0.74, "near-full-height Explore at " + width);
    assert.equal(state.gridDisplay, "grid", "places use CSS grid at " + width);
    assert.ok(state.list.height > 90 && state.scrollable, "internal vertical list scroll at " + width);
    assert.ok(state.first.width > 140 && state.first.height >= 145, "large cards at " + width);
    assert.ok(state.first.x >= state.list.x - 1 && state.first.right <= state.list.right + 1,
      "cards stay inside panel at " + width);
    assert.ok(state.hiddenDisplays.every(value => value === "none"), "inactive tabs stay hidden at " + width);
    if (width >= 390) {
      assert.ok(state.second.x > state.first.x, "multiple card columns at " + width);
    }

    for (const id of ["leftPeopleList","leftNatureList","leftRoutesList","leftBadgesList"]) {
      const displays = await page.evaluate(selected => {
        for (const item of document.querySelectorAll("#nearbyListContainer .nearby-strip")) {
          item.hidden = item.id !== selected;
        }
        return [...document.querySelectorAll("#nearbyListContainer .nearby-strip")]
          .map(node => [node.id, getComputedStyle(node).display]);
      }, id);
      assert.equal(displays.find(([item]) => item === id)[1], "grid", id + " grid at " + width);
      assert.ok(displays.filter(([item]) => item !== id).every(([, display]) => display === "none"),
        "other modes hidden with " + id + " at " + width);
    }

    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#nearbyExploreToggle").getAttribute("aria-expanded"), "false");
    assert.equal(await page.locator("#nearbyListContainer").evaluate(node => getComputedStyle(node).display), "none");
    await page.close();
    console.log("Nearby layout OK at " + width + "x" + height);
  }

  // WebKit is the rendering engine used by Safari on iPad/iPhone.
  // Keep this focused on the changed Utforsk surfaces, not unrelated map behavior.
  safariBrowser = await webkit.launch({ headless: true });
  for (const [width, height] of [[390, 844], [768, 1024]]) {
    const page = await safariBrowser.newPage({ viewport: { width, height } });
    await page.goto("http://127.0.0.1:" + port + "/__audit__/nearby.html", { waitUntil: "load" });
    await page.locator("#nearbyExploreToggle").click();
    await assertLanguagesFit(page,width);
    assert.equal(await page.locator("#nearbyListContainer .nearby-tab").count(),4);
    const sizes = await page.locator("#nearbyListContainer .nearby-tab").first().evaluate(el => ({
      height: el.getBoundingClientRect().height,
      fontSize: parseFloat(getComputedStyle(el).fontSize)
    }));
    assert.ok(sizes.height <= (width <= 520 ? 35 : 37), "Safari compact tabs at " + width);
    assert.ok(sizes.fontSize <= (width <= 520 ? 12.5 : 13.5), "Safari compact text at " + width);
    await page.locator("#nearbyQuickSearch").fill("sted 4");
    await page.waitForFunction(() => document.querySelector("#nearbySearchCount")?.textContent === "1 av 24 treff");
    assert.equal(await page.locator("#nearbyList > .nearby-item:visible").count(), 1,
      "Safari visible search results at " + width);
    await page.locator("#nearbyGuideToggle").click();
    assert.equal(await page.locator("#nearbyGuidePanel").isVisible(), true);
    const listHeight = await page.locator("#nearbyList").evaluate(el => el.getBoundingClientRect().height);
    assert.ok(listHeight > 90, "Safari retains scrollable cards at " + width);
    await page.close();
    console.log("Utforsk Safari/WebKit OK at " + width + "x" + height);
  }
} finally {
  await safariBrowser?.close();
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}


// Paradisavisa reading directory: real browser, publisher success and offline fallback.
async function auditParadisavisaReading(engine, width, feedWorks) {
  const testBrowser = await engine.launch({headless:true});
  try {
    const page = await testBrowser.newPage({viewport:{width,height:900}});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent('<!doctype html><html><head></head><body><button data-open-explore-collections>Samlinger</button></body></html>');
    await page.addStyleTag({path:path.join(root,"css/themed-collections.css")});
    await page.evaluate(works => {
      window.PLACES=[{id:"nore_stavkirke",name:"Nore stavkirke"}];
      window.fetch=async () => {
        if(!works) throw Error("offline");
        return {ok:true,json:async()=>[{title:"Ny prøveartikkel",url:"artikler/ny-proveartikkel.html"}]};
      };
    },feedWorks);
    await page.addScriptTag({path:path.join(root,"js/ui/personal-collection-v1.js")});
    await page.locator("[data-open-explore-collections]").click();
    const section=page.locator("[data-paradisavisa-collection]");
    const placeCount=await page.evaluate(()=>window.HGPersonalCollectionV1.getCollectorDefinitions().length);
    const fallbackCount=await page.evaluate(()=>window.HGPersonalCollectionV1.mergeParadisavisaArticles([]).length);
    assert.equal(await page.locator("[data-explore-collector-grid] [data-collector-id]").count(),placeCount);
    await section.locator("summary").click();
    await page.waitForFunction(n=>document.querySelectorAll("[data-paradisavisa-articles] li").length===n,fallbackCount+(feedWorks?1:0));
    const article=section.getByText("Tap av persepsjoner",{exact:true});
    assert(await article.isVisible());
    assert.equal(await article.getAttribute("href"),"https://paradispartiet.github.io/Paradisavisa/artikler/2026-12-31-tap-av-persepsjoner.html");
    const search=page.locator(".hg-collection-search input[type=search]");
    await search.fill("persepsjoner");
    assert.equal(await section.locator("li").count(),1);
    await search.fill("stadioner");
    assert.equal(await section.isVisible(),false);
    await search.fill("");
    await page.locator("[data-directory-progress]").selectOption("started");
    assert.equal(await section.isVisible(),false);
    await page.locator("[data-directory-progress]").selectOption("all");
    assert(await section.isVisible());
    await page.locator("[data-directory-favorites]").check();
    assert.equal(await section.isVisible(),false);
    await page.locator("[data-directory-favorites]").uncheck();
    assert(await section.isVisible());
    await page.locator("[data-close-directory]").click();
    assert.equal(await page.locator(".hg-explore-directory").isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log("Paradisavisa reading collection OK at "+width+"px ("+(feedWorks?"fresh feed":"offline fallback")+")");
  } finally {await testBrowser.close();}
}
await auditParadisavisaReading(chromium,375,false);
await auditParadisavisaReading(webkit,1280,true);
