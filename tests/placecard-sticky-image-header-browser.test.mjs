import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
const liveLayout = index.match(/<style id="hg-placecard-live-layout-v6">[\s\S]*?<\/style>/)?.[0];
assert.ok(liveLayout, "Load the production PlaceCard layout in the test fixture");
assert.equal((index.match(/<link[^>]*place-card-sticky-header\.css/g) || []).length, 1,
  "Original hero CSS loads once");
assert.equal((index.match(/<script[^>]*place-card-sticky-header\.js/g) || []).length, 1,
  "Original hero runtime loads once");

const files = [
  "/css/placeCard.css", "/css/place-popup-shortcuts.css",
  "/css/place-unified-surface.css", "/css/place-sheet.css", "/css/place-card-reader.css",
  "/css/place-sheet-phase6.css", "/css/place-card-sticky-header.css",
  "/css/place-image-framing.css", "/css/place-map-logos.css",
  "/js/ui/place-map-logos.js",
  "/js/ui/place-card-sticky-header.js"
];
const fixture = `<!doctype html><html lang="nb"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${files.filter(x=>x.endsWith(".css")).map(file=>`<link rel="stylesheet" href="${file}">`).join("")}
${liveLayout}
<style>
html,body{margin:0;background:#111;color:white;font-family:system-ui;}
#placeCard{top:12px;bottom:12px}
#placeCard .pc-body .pc-sheet-shell{min-height:2000px;flex:0 0 auto}
#placeCard .pc-sheet-canonical-about{height:1400px}
#placeCard .pc-sheet-section-nav{flex:0 0 auto}
</style></head><body class="hg-app">
<div id="placeCard" data-current-place-id="a" class="is-open is-unified-place is-place-sheet-phase1 is-place-sheet-direct">
<button id="pcCollapseBtn" class="pc-collapse-btn" type="button">▾</button>
<div class="pc-body"><section class="pc-sheet-shell" data-hg-place-sheet-shell="1" data-place-id="a">
<div class="pc-sheet-hero" data-hg-place-sheet-hero><div class="pc-sheet-hero-copy">
<div class="pc-text"><div id="pcHeaderHero" class="pc-heading-hero">
<img id="pcHeaderImage" class="pc-heading-image" alt="">
<div class="pc-heading-content">
<div class="pc-title-row"><h2 id="pcTitle">Olaf Ryes plass</h2>
<button id="pcFavorite" class="pc-favorite-btn" type="button">☆</button>
<button id="pcPeopleIcon" class="pc-round" type="button">Person</button>
<button id="pcBadgesIcon" class="pc-round pc-title-badge" type="button">Medier</button>
</div>
<div id="pcMeta" class="pc-meta"><button class="pc-category-meta" type="button">MEDIER · 1980–1999</button>
<button class="pc-epoke" type="button">Epoke: Kommersialisering, kabel og konkurranse</button></div>
<div id="pcStatusBar" class="pc-status-bar"><button class="pc-progress-status-line" type="button">Ta quiz</button></div>
</div></div></div></div></div>
<div class="pc-sheet-intro" data-hg-place-sheet-intro></div>
<div class="pc-sheet-hero-media" data-hg-place-sheet-media><section class="pc-sheet-about" data-hg-place-sheet-about="1" data-hg-place-sheet-section="about"><section class="pc-sheet-canonical-about" data-hg-place-sheet-owner="about"><h3><span>Om stedet</span><button id="pcReaderToggle" class="pc-reader-toggle" type="button">Lyd</button></h3><p id="pcDesc">Historisk beskrivelse</p><p>Langt historisk innhold</p></section></section></div>
</section></div><nav class="pc-sheet-section-nav" data-hg-place-sheet-nav="1"><button type="button" data-hg-place-sheet-jump="about">Om</button><button type="button" data-hg-place-sheet-jump="stories">Fortellinger</button></nav></div>
<script defer src="/js/ui/place-card-sticky-header.js"></script>
<script defer src="/js/ui/place-map-logos.js"></script>
</body></html>`;

const server = http.createServer((req,res)=>{
  const u = new URL(req.url,"http://localhost");
  if (u.pathname === "/__audit__/original-hero.html") {
    res.writeHead(200,{"content-type":"text/html; charset=utf-8"});res.end(fixture);return;
  }
  if (u.pathname.endsWith("/data/places/map-logos.json")) {
    res.writeHead(200,{"content-type":"application/json"});
    res.end(JSON.stringify({version:1,approved:[{placeId:"a",src:"bilder/kart/steder/a.webp"},{placeId:"b",src:"bilder/kart/steder/b.webp"}]}));return;
  }
  if (u.pathname.endsWith("/bilder/kart/steder/a.webp")) {
    res.writeHead(200,{"content-type":"image/webp"});
    res.end(Buffer.from("UklGRjIAAABXRUJQVlA4TCUAAAAvP8APEA8wiCMyRPMf8FASAA2Do39DmrCncHMR/Z8AxMon/wSxAA==","base64"));return;
  }
  if (files.includes(u.pathname)) {
    res.writeHead(200,{"content-type":u.pathname.endsWith(".css")?"text/css":"text/javascript"});
    res.end(fs.readFileSync(path.join(root,u.pathname.slice(1))));return;
  }
  res.writeHead(404);res.end("not found");
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
let browser;
try {
  browser = await chromium.launch({headless:true,...(process.env.HG_TEST_CHROMIUM_EXECUTABLE ? {executablePath:process.env.HG_TEST_CHROMIUM_EXECUTABLE} : {})});
  for (const [width,height] of [[320,700],[390,844],[768,1024],[900,1200],[1024,1366],[1280,900]]) {
    const page = await browser.newPage({viewport:{width,height}});
    await page.goto(`http://127.0.0.1:${server.address().port}/__audit__/original-hero.html`);
    await page.evaluate(()=>{
      if (innerWidth<=520) document.body.classList.add("hg-phone");
      window.__pinSnapshots = [];
      const card = document.getElementById("placeCard");
      new MutationObserver(() => {
        if (card.classList.contains("is-original-photo-pinned")) {
          window.__pinSnapshots.push({
            visible: card.style.getPropertyValue("--pc-visible-hero-height"),
            original: card.style.getPropertyValue("--pc-original-hero-height")
          });
        }
      }).observe(card, {attributes: true, attributeFilter: ["class"]});
      window.__initialHero = document.getElementById("pcHeaderHero");
      window.__initialTitle = document.getElementById("pcTitle");
      window.__initialPeople = document.getElementById("pcPeopleIcon");
      window.__initialBadges = document.getElementById("pcBadgesIcon");
      window.__clicks=0;
      window.__audioClicks=0;window.__navClicks=0;
      document.getElementById("pcReaderToggle").addEventListener("click",()=>window.__audioClicks++);
      document.querySelector('[data-hg-place-sheet-jump="about"]').addEventListener("click",()=>window.__navClicks++);
      document.getElementById("pcStatusBar").querySelector("button")
        .addEventListener("click",()=>window.__clicks++);
      const canvas=document.createElement("canvas");
      canvas.width=1200;canvas.height=750;
      const ctx=canvas.getContext("2d");
      ctx.fillStyle="#f1efe6";ctx.fillRect(0,0,1200,750);
      document.getElementById("pcHeaderImage").src=canvas.toDataURL();
      document.getElementById("pcHeaderHero").classList.add("has-photo-source","has-image");
    });
    await page.waitForFunction(()=>document.querySelector("#placeCard")?.classList.contains("is-original-photo-pinned")
      && document.querySelector("#pcHeaderHero")?.dataset.pcContrast==="light");
    await page.waitForFunction(()=>document.querySelector(".pc-map-logo:not([hidden])")?.naturalWidth>0);
    await page.waitForFunction(()=>window.__pinSnapshots.length>0);
    const pinSnapshots=await page.evaluate(()=>window.__pinSnapshots);
    assert.ok(pinSnapshots.every(p=>parseFloat(p.visible)>0&&parseFloat(p.original)>0),
      "Pinned class and visible crop must be committed in one frame at "+width+"px: "+JSON.stringify(pinSnapshots));
    const verifyIcons = async (stage) => {
      const geometry = await page.evaluate(()=>{
        const r=selector=>{const n=document.querySelector(selector), b=n.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height}};
        const wrapper=r(".pc-sheet-hero"), visible=parseFloat(getComputedStyle(document.querySelector("#placeCard")).getPropertyValue("--pc-visible-hero-height"));
        const badge=r("#pcBadgesIcon"), people=r("#pcPeopleIcon"), logo=r(".pc-map-logo");
        const hit=document.elementFromPoint((badge.left+badge.right)/2,(badge.top+badge.bottom)/2);
        const art=document.querySelector(".pc-map-logo"),hero=document.querySelector(".pc-sheet-hero"),about=document.querySelector('[data-hg-place-sheet-owner="about"]');
        return {wrapper,visible,badge,people,logo,title:r("#pcTitle"),hit:Boolean(hit?.closest("#pcBadgesIcon")),number:document.querySelectorAll(".pc-map-logo").length,
          outside:!hero.contains(art)&&hero.parentElement===art.closest(".pc-sheet-shell")&&art.closest(".pc-sheet-hero-media")?.parentElement===hero.parentElement,adjacent:about.nextElementSibling===art,afterAbout:logo.top>=r('[data-hg-place-sheet-owner="about"]').bottom-1,
          inFlow:getComputedStyle(art).position==="relative",
          artWithinCard:logo.left>=r("#placeCard").left-1&&logo.right<=r("#placeCard").right+1};
      });
      const context=stage+" at "+width+"px: "+JSON.stringify(geometry);
      const {wrapper,visible,badge,logo,people,title}=geometry;
      assert.equal(geometry.number,1,"Exactly one approved map art: "+context);
      for(const [name,icon] of [["badge",badge],["people",people]]){
        assert.ok(icon.width>=30&&icon.height>=30&&icon.top>=wrapper.top-1&&icon.bottom<=wrapper.top+visible+1&&icon.right<=wrapper.right+1&&icon.left>=wrapper.left-1,name+" remains entirely inside visible crop: "+context);
        const overlaps=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
        assert.ok(!overlaps(icon,title),name+" must not overlap title: "+context);
      }
      assert.ok(geometry.outside&&geometry.adjacent&&geometry.afterAbout&&geometry.inFlow&&geometry.artWithinCard,
        "Illustration is immediately after the About text, in normal flow: "+context);
      assert.ok(logo.width>=140&&logo.height>=88,"Illustration is a readable motif, not a tiny badge: "+context);
      
      assert.ok(people.right<=badge.left+1,"People and badges stay separate: "+context);
      assert.ok(geometry.hit,"Badge remains clickable: "+context);
      return geometry;
    };
    await verifyIcons("expanded");
    const initial=await page.evaluate(()=>{
      const rect=(s)=>{const r=document.querySelector(s).getBoundingClientRect();
        return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height};};
      const style=getComputedStyle(document.querySelector("#pcTitle"));
      return {
        heading:rect("#pcHeaderHero").height,
        titleFont:style.fontSize,
        titleTop:rect("#pcTitle").top,
        titleColor:style.color,
        badgeX:rect("#pcBadgesIcon").x,
        peopleX:rect("#pcPeopleIcon").x,
        title:rect("#pcTitle"),
        category:rect("#pcMeta > .pc-category-meta"),
        epoch:rect("#pcMeta > .pc-epoke"),
        hero:rect("#pcHeaderHero"),
        card:rect("#placeCard"),
        shell:rect(".pc-sheet-shell"),
        wrapper:rect(".pc-sheet-hero"),
        nav:rect(".pc-sheet-section-nav"),
        media:rect(".pc-sheet-hero-media"),
        intro:rect("#pcDesc"),
        shellPadding:getComputedStyle(document.querySelector(".pc-sheet-shell")).paddingLeft,
        gutter:getComputedStyle(document.querySelector(".pc-body")).scrollbarGutter,
        heroRadius:getComputedStyle(document.querySelector(".pc-sheet-hero")).borderTopLeftRadius,
        border:getComputedStyle(document.querySelector("#placeCard")).borderLeftWidth,
        status:rect("#pcStatusBar > .pc-progress-status-line"),
        audio:rect("#pcReaderToggle"),
        audioParent:document.querySelector("#pcReaderToggle")?.parentElement?.tagName,
        favorite:rect("#pcFavorite"),
        people:rect("#pcPeopleIcon"),
        badge:rect("#pcBadgesIcon"),
        source:document.querySelector("#pcHeaderImage").src,
        duplicates:document.querySelectorAll(".pc-sticky-image-header").length,
        full:parseFloat(getComputedStyle(document.querySelector("#placeCard")).getPropertyValue("--pc-original-hero-height"))
      };
    });
    if (width >= 721) {
      const target = Math.min(320, Math.max(250, width * 0.30));
      assert.ok(initial.heading <= target + 2,
        "Compact landscape heading at " + width + "px: " + initial.heading + "px");
    }
    assert.equal(initial.duplicates,0,"No substitute title/photo strip");
    assert.equal(initial.shellPadding,"0px","No inner PlaceCard frame at "+width+"px");
    assert.equal(initial.border,"0px","No extra outline around PlaceCard at "+width+"px");
    assert.equal(initial.gutter,"auto","No reserved strip next to the full-width sheet at "+width+"px");
    assert.equal(initial.heroRadius,"0px","Hero uses the card's own corner clipping at "+width+"px");
    for (const [name,bounds] of [["shell",initial.shell],["photo",initial.hero],["hero wrapper",initial.wrapper],
      ["section navigation",initial.nav],["media",initial.media]]) {
      assert.ok(Math.abs(bounds.left-initial.card.left)<=1
        && Math.abs(bounds.right-initial.card.right)<=1,
        name+" reaches both PlaceCard edges at "+width+"px: "+JSON.stringify({bounds,card:initial.card}));
    }
    assert.ok(initial.intro.left >= initial.card.left,
      "Editorial content remains inside the card at "+width+"px");
    assert.equal(initial.titleColor,"rgb(255, 255, 255)","Heading must stay white on a bright photo");
    assert.equal(initial.audioParent,"H3","Reader follows Om stedet in About, outside the photo");
    assert.ok(initial.audio.top>=initial.hero.bottom,"Reader is below the hero");
    const verifyHeroLayout = (geom, stage) => {
      const desc = stage + " at " + width + "px: " + JSON.stringify(geom);
      // The action is now intentionally at the photo's bottom-right on the
      // epoch baseline. Check real geometry rather than the retired "above title" layout.
      const overlaps = (a,b) => Math.min(a.right,b.right)-Math.max(a.left,b.left)>1
        && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
      assert.ok(geom.status.left>=geom.hero.left-1
        && geom.status.right<=geom.hero.right+1
        && geom.status.right>=geom.hero.right-25
        && geom.status.top>=geom.hero.top-1
        && geom.status.bottom<=geom.hero.bottom+1,
        "Quiz action stays inside photo at bottom-right: " + desc);
      assert.ok(Math.abs(geom.status.bottom-geom.epoch.bottom)<=6,
        "Quiz action shares the epoch baseline: " + desc);
      for (const [label,bounds] of [["title",geom.title],["category",geom.category],["epoch",geom.epoch]]) {
        assert.ok(!overlaps(geom.status,bounds),
          "Quiz action must not cover "+label+": "+desc);
      }
      assert.ok(geom.favorite.left >= geom.title.right - 2
        && geom.favorite.left - geom.title.right <= 20
        && geom.favorite.width <= 30,
        "Small star sits immediately to the right of the title: " + desc);
      assert.ok(geom.favorite.top >= geom.title.top - 12
        && geom.favorite.top <= geom.title.top + 8,
        "Star is slightly raised in the title line: " + desc);
      assert.ok(geom.category.top >= geom.title.bottom - 2,
        "Category follows the place heading: " + desc);
      assert.ok(geom.epoch.top >= geom.category.bottom - 2,
        "Epoch is on a separate line: " + desc);
      assert.ok(geom.people.right <= geom.badge.left + 1
        && geom.people.top <= geom.title.top
        && geom.badge.top <= geom.title.top,
        "People and badges remain together at the top right: " + desc);
    };
    verifyHeroLayout(initial, "before scroll");
    assert.ok(initial.status.bottom<=initial.hero.bottom+1,
      "Small status remains INSIDE original full-size image");
    assert.ok(initial.status.height<=28,
      "Progress status must remain visibly smaller than the previous 29px+ line at "+width);
    await page.locator("#pcStatusBar button").click();
    assert.equal(await page.evaluate(()=>window.__clicks),1,
      "Existing progress status action stays clickable in expanded photo");

    await page.evaluate(()=>{window.__initialImageSource=document.querySelector("#pcHeaderImage").src;document.querySelector(".pc-body").scrollTop=280});
    // Unified PlaceCard uses smooth native scrolling: wait until the real
    // scroll container has actually moved, not merely for an initial CSS var.
    await page.waitForFunction(()=>document.querySelector(".pc-body").scrollTop>=250);
    await page.waitForFunction(()=>{
      const c=document.querySelector("#placeCard");
      return parseFloat(c.style.getPropertyValue("--pc-visible-hero-height"))>0;
    });
    try {
      await page.waitForFunction(()=>{
        const c=document.querySelector("#placeCard");
        const expanded=parseFloat(c.style.getPropertyValue("--pc-original-hero-height"));
        const visible=parseFloat(c.style.getPropertyValue("--pc-visible-hero-height"));
        return Number.isFinite(expanded) && Number.isFinite(visible)
          && expanded-visible>=45;
      });
    } catch (error) {
      // Preserve the actual crop minimum; report concrete geometry rather
      // than leaving CI with an opaque timeout if another layout regresses.
      console.error("CORNER_CROP_FAILURE", width, await page.evaluate(()=>{
        const c=document.querySelector("#placeCard");
        const heading=document.querySelector(".pc-heading-content");
        const bounds=selector=>{
          const n=document.querySelector(selector);
          if(!n) return null;
          const r=n.getBoundingClientRect();
          return {top:r.top,bottom:r.bottom,left:r.left,right:r.right};
        };
        return {
          natural:c.style.getPropertyValue("--pc-original-hero-height"),
          visible:c.style.getPropertyValue("--pc-visible-hero-height"),
          crop:c.style.getPropertyValue("--pc-hero-collapse-offset"),
          row:getComputedStyle(heading).gridTemplateRows,
          headroom:getComputedStyle(heading).getPropertyValue("--pc-corner-headroom"),
          hero:bounds("#pcHeaderHero"), title:bounds("#pcTitle"), favorite:bounds("#pcFavorite"),
          badge:bounds("#pcBadgesIcon"), logo:bounds(".pc-map-logo"), people:bounds("#pcPeopleIcon"),
          category:bounds(".pc-category-meta"), epoch:bounds(".pc-epoke"), status:bounds("#pcStatusBar")
        };
      }));
      throw error;
    }
    await verifyIcons("collapsed");
    const scrolled=await page.evaluate(()=>{
      const r=(s)=>{const x=document.querySelector(s).getBoundingClientRect();
        return {left:x.left,right:x.right,top:x.top,bottom:x.bottom,width:x.width,height:x.height}};
      const hero=document.querySelector("#pcHeaderHero");
      const title=document.querySelector("#pcTitle");
      return {
        originalNodes:hero===window.__initialHero&&title===window.__initialTitle
          &&document.querySelector("#pcPeopleIcon")===window.__initialPeople
          &&document.querySelector("#pcBadgesIcon")===window.__initialBadges,
        duplicate:document.querySelectorAll(".pc-sticky-image-header").length,
        hero:r("#pcHeaderHero"), visible:r(".pc-sheet-hero"),
        title:r("#pcTitle"), category:r("#pcMeta > .pc-category-meta"),
        epoch:r("#pcMeta > .pc-epoke"), audio:r("#pcReaderToggle"), audioInAbout:!!document.getElementById("pcReaderToggle").closest('[data-hg-place-sheet-owner="about"]')&&!hero.contains(document.getElementById("pcReaderToggle")), navOutsideBody:document.querySelector(".pc-sheet-section-nav").parentElement===document.getElementById("placeCard"), favorite:r("#pcFavorite"),
        badge:r("#pcBadgesIcon"), people:r("#pcPeopleIcon"),
        status:r("#pcStatusBar > .pc-progress-status-line"), meta:r("#pcMeta"), nav:r(".pc-sheet-section-nav"),
        scroller:r(".pc-body"), scrollTop:document.querySelector(".pc-body").scrollTop,
        scrollHeight:document.querySelector(".pc-body").scrollHeight,
        clientHeight:document.querySelector(".pc-body").clientHeight,
        stickyPosition:getComputedStyle(document.querySelector(".pc-sheet-hero")).position,
        titleFont:getComputedStyle(title).fontSize,
        sameImage:document.querySelector("#pcHeaderImage").src===window.__initialImageSource,
        value:parseFloat(document.querySelector("#placeCard").style.getPropertyValue("--pc-visible-hero-height")),
        crop:parseFloat(document.querySelector("#placeCard").style.getPropertyValue("--pc-hero-collapse-offset")),
        clip:getComputedStyle(document.querySelector(".pc-sheet-hero")).clipPath
      };
    });
    assert.ok(scrolled.originalNodes,"Original heading, badges and icons remain single live DOM nodes");
    assert.equal(scrolled.duplicate,0,"Never creates a different-format heading");
    assert.equal(scrolled.titleFont,initial.titleFont,"No title restyling during scroll");
    assert.ok(scrolled.sameImage,"Photo source never changes");
    verifyHeroLayout(scrolled, "after scroll");
    assert.ok(scrolled.visible.top <= scrolled.scroller.top + 1
      && scrolled.visible.top >= scrolled.scroller.top-1, "Same original image remains pinned: "+JSON.stringify(scrolled));
    // The wrapper retains its layout height to avoid scroll jumps. Its real
    // visible image height is the CSS variable, enforced by clip-path.
    const clippedBottom = scrolled.visible.top + scrolled.value;
    assert.ok(Math.abs(scrolled.visible.height-initial.heading)<=3,
      "Sticky image keeps its original layout slot while scrolling: "+JSON.stringify(scrolled));
    assert.ok(scrolled.value<=initial.heading-40
      && scrolled.crop>=40 && Math.abs(scrolled.visible.height-scrolled.crop-scrolled.value)<=3
      && scrolled.clip!=="none",
      "Original image must visibly clip by at least 40px without resizing its slot: "+JSON.stringify(scrolled));
    assert.ok(scrolled.title.top>=scrolled.visible.top+8
      && scrolled.title.bottom<=clippedBottom-4,
      "Full title remains readable inside visible image after scroll: "+JSON.stringify(scrolled));
    assert.ok(scrolled.favorite.top>=scrolled.visible.top+3
      && scrolled.favorite.bottom<=clippedBottom,
      "Favorite stays visible beside the title: "+JSON.stringify(scrolled));
    assert.ok(scrolled.category.top>=scrolled.visible.top
      && scrolled.category.bottom<=clippedBottom,
      "Category remains inside the visible, clipped photograph: "+JSON.stringify(scrolled));
    assert.ok(scrolled.epoch.bottom<=clippedBottom+1
      && scrolled.status.bottom<=clippedBottom+1,
      "Epoch and quiz action remain inside the visible photograph: "+JSON.stringify(scrolled));
    // The About heading scrolls in normal flow behind the sticky, clipped photograph.
    // Verify ownership, then prove real scroll reachability and pointer interaction;
    // do not compare a scrolling paragraph to the wrapper's non-visible layout slot.
    assert.ok(scrolled.audioInAbout,"Audio remains in the canonical About owner outside photo: "+JSON.stringify(scrolled));
    assert.ok(scrolled.navOutsideBody&&scrolled.nav.top>=clippedBottom-1,
      "Navigation remains at the card bottom outside its scroll body: "+JSON.stringify(scrolled));
    const reader=page.locator("#pcReaderToggle");
    await reader.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.waitForFunction(()=>{
      const el=document.getElementById("pcReaderToggle"),b=el.getBoundingClientRect();
      const card=document.getElementById("placeCard"),photo=card.querySelector(".pc-sheet-hero").getBoundingClientRect();
      const visible=parseFloat(card.style.getPropertyValue("--pc-visible-hero-height"));
      return b.top>=photo.top+visible-1&&document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)?.closest("#pcReaderToggle")===el;
    });
    await reader.click();
    assert.equal(await page.evaluate(()=>window.__audioClicks),1,"Original About reader remains genuinely clickable");
    await page.locator('[data-hg-place-sheet-jump="about"]').click();
    assert.equal(await page.evaluate(()=>window.__navClicks),1,"Bottom section navigation remains genuinely clickable");
    await page.locator(".pc-map-logo").evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
    await page.waitForFunction(()=>{
      const card=document.getElementById("placeCard"),hero=card.querySelector(".pc-sheet-hero").getBoundingClientRect(),art=card.querySelector(".pc-map-logo").getBoundingClientRect(),body=card.querySelector(".pc-body").getBoundingClientRect();
      const visible=parseFloat(card.style.getPropertyValue("--pc-visible-hero-height"));
      return art.height>=88&&art.top>=hero.top+visible-1&&art.bottom<=body.bottom+1;
    });
    await verifyIcons("art scrolled into reading area");

    // Do not click the status while clipped: it is intentionally part of the
    // expanded photo, not the permanently visible compact header.

    await page.evaluate(()=>{
      const c=document.createElement("canvas");c.width=1200;c.height=750;
      const cx=c.getContext("2d");cx.fillStyle="#101827";cx.fillRect(0,0,c.width,c.height);
      document.querySelector("#pcHeaderImage").src=c.toDataURL();
    });
    await page.waitForFunction(()=>document.querySelector("#pcHeaderHero")?.dataset.pcContrast==="light");
    assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector("#pcTitle")).color),
      "rgb(255, 255, 255)","Dark original image also uses a white title");
    await page.evaluate(()=>document.querySelector(".pc-body").scrollTop=0);
    await page.waitForFunction(()=>document.querySelector(".pc-body").scrollTop===0);
    await page.waitForFunction(()=>{
      const c=document.querySelector("#placeCard");
      return Math.abs(parseFloat(c.style.getPropertyValue("--pc-visible-hero-height"))-
        parseFloat(c.style.getPropertyValue("--pc-original-hero-height")))<3;
    });
    await verifyIcons("restored");
    if (width === 390) {
      // Switch to an approved entry with an unsuccessful image: the old art
      // must disappear while the original badge remains inside the header.
      await page.evaluate(()=>{
        document.querySelector("#placeCard").dataset.currentPlaceId="b";
        document.querySelector(".pc-sheet-shell").dataset.placeId="b";
      });
      await page.waitForFunction(()=>!document.querySelector(".pc-map-logo"));
      await page.waitForTimeout(150);
      assert.equal(await page.locator(".pc-map-logo").count(),0,"Failed or stale art stays absent");
      await page.evaluate(()=>{
        document.querySelector("#placeCard").dataset.currentPlaceId="a";
        document.querySelector(".pc-sheet-shell").dataset.placeId="a";
      });
      await page.waitForFunction(()=>document.querySelector(".pc-map-logo:not([hidden])")?.naturalWidth>0);
      await verifyIcons("switched back");
    }
    await page.close();
    console.log("Original PlaceCard hero stays pinned, unchanged and interactive at "+width+"x"+height);
  }
}finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
