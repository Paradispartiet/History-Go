import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const shellSource = fs.readFileSync("js/ui/place-sheet/place-sheet-shell.ts", "utf8");
const css = fs.readFileSync("css/place-sheet.css", "utf8");
const phase6Css = fs.readFileSync("css/place-sheet-phase6.css", "utf8");
const onsiteRuntime = fs.readFileSync("js/ui/place-onsite-surface.js", "utf8");
const onsiteCss = fs.readFileSync("css/place-onsite-surface.css", "utf8");

test("Consolidated PlaceCard retains dark contrast and one badge-derived palette", () => {
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  assert.match(editorial, /--pc-editorial-surface:#080808;\s*background:#080808;/);
  assert.match(editorial, /\.pc-body\{\s*background:#080808;/);
  assert.match(editorial, /--pc-editorial-accent:var\(--pc-editorial-badge-accent,#ecd07a\);/);
  assert.doesNotMatch(editorial, /--pc-jump-accent:/);
});

test("Editorial PlaceCard has a distinct heading role and visible gallery focus", () => {
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  assert.match(editorial, /--pc-editorial-display:Georgia,"Times New Roman",serif;/);
  for (const selector of ["> h3", ".pc-sheet-section-head h2"]) {
    const start = editorial.indexOf(selector + "{");
    assert.ok(start >= 0, selector);
    const rule = editorial.slice(start, editorial.indexOf("}", start));
    assert.ok(rule.includes("font-family:var(--pc-editorial-display);"), selector);
    assert.ok(rule.includes("overflow-wrap:anywhere;"), selector);
  }
  assert.match(editorial, /\.pc-round-gallery-item:focus-visible\{\s*outline:2px solid var\(--pc-editorial-accent\);/);
  assert.match(editorial, /\.pc-round-gallery-item > img\{[^}]*object-fit:contain;/);
});

test("Editorial archive separates title, description and credit without cropping images", () => {
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  assert.match(editorial, /--pc-editorial-gallery-surface:#141414;/);
  assert.match(editorial, /\.pc-round-gallery-item > \.pc-round-gallery-label\{[^}]*font-family:var\(--pc-editorial-display\);[^}]*font-size:clamp\(18px,2.1vw,22px\);[^}]*overflow-wrap:anywhere;/);
  assert.match(editorial, /\.pc-round-gallery-credit\{[^}]*color:var\(--pc-editorial-gallery-credit\);[^}]*font-size:12px;/);
  assert.match(editorial, /\.pc-aerial-photo figcaption\{[^}]*overflow-wrap:anywhere;/);
  assert.match(editorial, /\.pc-sheet-canonical-before-after figure img\{[^}]*height:auto;[^}]*object-fit:contain;/);
  assert.match(editorial, /\.pc-round-gallery-item > img\{[^}]*height:auto;[^}]*object-fit:contain;/);
});

test("Editorial timeline preserves both canonical owners and readable source links", () => {
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  const timeline = editorial.split("/* Editorial timeline:")[1].split("/* 4. Consistent")[0];
  assert.match(timeline, /\.hg-place-timeline::before\{[^}]*var\(--pc-editorial-accent\)/);
  assert.match(timeline, /\.hg-place-timeline-marker\{[^}]*background:var\(--pc-editorial-accent\);/);
  assert.match(timeline, /\.hg-place-timeline-period\{[^}]*overflow-wrap:anywhere;/);
  assert.match(timeline, /\.hg-place-timeline-copy > strong\{[^}]*font-family:var\(--pc-editorial-display\);/);
  assert.match(timeline, /\.hg-place-timeline-copy a\{[^}]*text-decoration:underline;/);
  assert.match(timeline, /\.hg-place-timeline-copy a:focus-visible\{[^}]*outline:2px solid/);
  assert.doesNotMatch(timeline, /(?:display|position|grid-template-columns|order|content|visibility)\s*:/);
  assert.match(shellSource, /mountCanonicalHistory\(historySlot, place\)\?\.classList\.add\("pc-sheet-canonical-history"\)/);
  assert.match(shellSource, /mountCanonicalChronology\(historySlot, place\)\?\.classList\.add\("pc-sheet-canonical-history"\)/);
});

test("PlaceCard uses canonical badge colors, validates inputs and resets between places", () => {
  const runtime = fs.readFileSync("js/ui/place-card.js", "utf8");
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  const match = runtime.match(/function placeCardEditorialBadgeAccent\(raw\) \{[\s\S]*?\n\}/);
  assert.ok(match, "actual runtime helper");
  const accent = new Function(match[0] + "\nreturn placeCardEditorialBadgeAccent;")();
  const luminance = hex => {
    const channels = hex.slice(1).match(/../g).map(part => parseInt(part,16)/255)
      .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
    return .2126*channels[0]+.7152*channels[1]+.0722*channels[2];
  };
  const index = JSON.parse(fs.readFileSync("data/badges/index.json", "utf8"));
  const colors = [];
  for (const file of index.files) {
    const badge = JSON.parse(fs.readFileSync(file, "utf8"));
    const color = accent(badge.color);
    assert.match(color, /^#[0-9a-f]{6}$/, badge.id);
    assert.ok((luminance(color)+.05)/(luminance("#20201e")+.05) >= 4.5, badge.id);
    colors.push(color);
  }
  assert.ok(new Set(colors).size > 1, "distinct badge accents");
  assert.equal(accent("#000000"), "#999999");
  assert.equal(accent("#ffffff"), "#ffffff");
  assert.equal(accent("#2E4F21"), "#abb9a6");
  for (const invalid of [undefined, null, "", "red", "url(x)", "#abc", "#12345678"]) {
    assert.equal(accent(invalid), "");
  }
  assert.match(runtime, /placeCardEditorialBadgeAccent\(getBadgeForPlace\(place, getBadgesSource\(\)\)\?\.color\)/);
  assert.match(runtime, /if \(editorialAccent\) card\.style\.setProperty\("--pc-editorial-badge-accent", editorialAccent\);\s*else card\.style\.removeProperty\("--pc-editorial-badge-accent"\);/);
  assert.match(editorial, /--pc-editorial-accent:var\(--pc-editorial-badge-accent,#ecd07a\);/);
});

test("Editorial knowledge styles all four canonical sections without changing visibility", () => {
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  const knowledge = editorial.split("/* Editorial knowledge:")[1].split("@media (max-width:520px)")[0];
  for (const section of ["reading", "learning", "language", "sources"]) {
    assert.ok(knowledge.includes(".pc-sheet-" + section), section);
    const renderer = fs.readFileSync("js/ui/place-sheet/sections/" + section + ".ts", "utf8");
    assert.ok(renderer.includes('data-hg-place-sheet-owner="' + section + '"') || renderer.includes('setAttribute("data-hg-place-sheet-owner", "' + section + '")'), section);
  }
  for (const selector of [".pc-sheet-reading-card > strong", ".hg-place-learning-chapter > strong", ".hg-language-entry h3"]) {
    assert.ok(knowledge.includes(selector), selector);
  }
  assert.match(knowledge, /font-family:var\(--pc-editorial-display\);/);
  assert.match(knowledge, /background:var\(--pc-editorial-gallery-surface\);/);
  assert.match(knowledge, /:is\(a,button\):focus-visible\{[^}]*outline:2px solid var\(--pc-editorial-accent\);/);
  assert.match(knowledge, /text-decoration:underline;/);
  assert.doesNotMatch(knowledge, /(?:display|visibility|position|order|grid-template-columns|content|pointer-events)\s*:/);
  assert.doesNotMatch(knowledge, /!important|\.hg-language-atlas|\.hg-language-collect/);
});

test("Editorial dock supplies one decorative glyph for every canonical navigation item", () => {
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  const dock = editorial.split("/* Editorial navigation:")[1].split("/* Editorial knowledge:")[0];
  const navItems = shellSource.split("const NAV_ITEMS = [")[1].split("] as const;")[0];
  const ids = [...navItems.matchAll(/\["([^"]+)",\s*"([^"]+)"\]/g)].map(match => match[1]);
  const glyphs = [...dock.matchAll(/button\[data-hg-place-sheet-jump="([^"]+)"\]\{\s*--pc-nav-glyph:url\("data:image\/svg\+xml,([^"]+)"\);/g)];
  assert.deepEqual(glyphs.map(match => match[1]), ids);
  for (const [,id,encoded] of glyphs) {
    assert.match(decodeURIComponent(encoded), /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 24 24"[^>]*><path d="[^"]+"\/><\/svg>$/, id);
  }
  assert.match(dock, /button\[data-hg-place-sheet-jump\]:not\(\[hidden\]\)\{[^}]*min-width:48px;[^}]*min-height:44px;/);
  assert.match(dock, /:not\(\[hidden\]\)::before\{[^}]*content:"";[^}]*-webkit-mask:var\(--pc-nav-glyph\)[^}]*mask:var\(--pc-nav-glyph\)/);
  assert.match(dock, /:focus-visible\{[^}]*outline:2px solid var\(--pc-editorial-accent\);/);
  assert.doesNotMatch(dock, /(?:overflow-x|overflow-y|position|order|pointer-events)\s*:|!important/);
  assert.match(phase6Css, /button\[hidden\]\{\s*display:none !important;/);
  assert.match(shellSource, /hidden>\$\{label\}<\/button>/);
  assert.match(shellSource, /hasSectionContent\(shell, placeId, text\(button\.dataset\.hgPlaceSheetJump\)\)/);
});

test("Tablet magazine adapts knowledge columns without touching hero or collection geometry", () => {
  const editorial = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
  const tablet = editorial.split("/* Tablet magazine layout:")[1];
  assert.ok(tablet);
  assert.match(tablet, /@media \(min-width:721px\)/);
  assert.match(tablet, /:not\(\[hidden\]\)\{[^}]*margin-top:24px;[^}]*padding-top:18px;/);
  for (const selector of [".pc-sheet-reading-list", ".hg-place-learning-chapters", ".hg-place-source-link-list", ".pc-sheet-news-list"]) {
    assert.ok(tablet.includes(selector), selector);
  }
  assert.match(tablet, /grid-template-columns:repeat\(auto-fit,minmax\(min\(100%,320px\),1fr\)\);/);
  assert.match(tablet, /button\[data-hg-place-sheet-jump\]:not\(\[hidden\]\)\{[^}]*flex:1 0 auto;/);
  assert.doesNotMatch(tablet, /\.pc-sheet-hero|\.pc-frontcard|\.pc-collection|\.pc-round-gallery|\.pc-body|!important/);
  assert.doesNotMatch(tablet, /(?:display|position|overflow|visibility|order|aspect-ratio)\s*:/);
});

test("Place Sheet orders photo, section navigation, description and collection visuals", () => {
  assert.match(
    shellSource,
    /<div class="pc-sheet-hero"[^>]*>[\s\S]*?<div class="pc-sheet-hero-copy"[^>]*><\/div>[\s\S]*?<div class="pc-sheet-hero-media"[^>]*><\/div>[\s\S]*?<div class="pc-sheet-explore-grid" data-hg-place-sheet-collections/,
    "the media and collection hosts follow the introductory copy"
  );
  assert.match(shellSource, /intro\.appendChild\(description\)/, "description follows the photo and navigation");
  assert.match(shellSource, /media\.prepend\(front\)/, "frontImage remains owned by hero-media");
  assert.match(shellSource, /collections\.appendChild\(sideStack\)/, "visual collection rounds remain in PlaceCard media");
  assert.match(css, /\.pc-sheet-hero-media\{[\s\S]*?display:flow-root;/);
  assert.match(css, /\.pc-sheet-hero-media \.pc-frontcard\{[\s\S]*?float:left;/);
  assert.match(css, /\.pc-sheet-explore-grid\{[\s\S]*?margin:24px 0 0;[\s\S]*?background:transparent/);
  assert.match(shellSource, /media\.appendChild\(aboutSlot\)/, "About text shares the image flow context");
  assert.match(shellSource, /heading\.insertAdjacentElement\("afterend", description\)/, "the live short text begins inside About");
  assert.match(shellSource, /aboutSlot\.replaceChildren\(aboutOwner\)/, "desc-only places still receive an About heading");
  assert.match(css, /\.pc-sheet-canonical-about #pcDesc\{[\s\S]*?-webkit-line-clamp:unset;[\s\S]*?overflow:visible;/);
  assert.match(shellSource, /<div class="pc-sheet-explore-grid" data-hg-place-sheet-collections/);
});

test("Place Sheet collection visuals have no dark background box", () => {
  assert.match(css, /\.pc-sheet-explore-grid \.pc-collection:not\(\[hidden\]\)\{[\s\S]*?border:0;[\s\S]*?background:transparent;[\s\S]*?box-shadow:none/);
  assert.match(css, /\.pc-sheet-explore-grid \.pc-collection\[data-collection-shape="rectangle"\]::before\{[\s\S]*?display:none/);
});

test("Place Sheet keeps only text-section links and puts Events/Møtes below collection rounds", () => {
  assert.doesNotMatch(shellSource, /data-hg-place-sheet-collection-link|syncCollectionNav/);
  assert.match(shellSource, /collections\.appendChild\(events\)/);
  assert.match(onsiteRuntime, /rounds\.after\(box\)/);
  assert.match(onsiteRuntime, /\.pc-sheet-shell > \.pc-sheet-explore-grid/);
  assert.match(onsiteRuntime, /ensureBelowCollections\(\)/);
  assert.match(onsiteRuntime, /childList: true/);
  assert.doesNotMatch(shellSource, /insertAfter\?\.after\(sideStack\)/);
});

test("Place Sheet bottom section bar scrolls horizontally without moving collection images into it", () => {
  assert.match(shellSource, /host\.appendChild\(nav\)/, "text navigation is docked after the scroll container");
  assert.match(phase6Css, /> \.pc-sheet-section-nav\{[\s\S]*?position:relative;[\s\S]*?overflow-x:auto;/);
  assert.doesNotMatch(phase6Css, /> \.pc-side-stack/);
  assert.doesNotMatch(phase6Css, /> #pcEventsBox/);
  assert.match(onsiteCss, /\.pc-sheet-explore-grid > #pcEventsBox\{/);
  assert.match(onsiteCss, /\.pc-sheet-explore-grid > #pcEventsBox \.pc-onsite-actions\{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.doesNotMatch(onsiteCss, /\.pc-text > #pcEventsBox\{/);
});

test("PlaceCard keeps a single full-width article on tablets and desktop", () => {
  const magazine = fs.readFileSync("css/place-card-magazine.css", "utf8");
  const index = fs.readFileSync("index.html", "utf8");
  assert.match(index, /css\/place-card-magazine\.css\?v=20261218-subtle-expand1/);
  assert.ok(index.indexOf("css/place-card-magazine.css") > index.indexOf("css/place-image-framing.css"));
  assert.match(magazine, /@media \(min-width:740px\)[\s\S]*?max-width:1200px;/);
  assert.doesNotMatch(magazine, /grid-template-areas:|grid-area:collections|border-left:1px/);
  assert.match(magazine, /\.pc-sheet-shell \{\s*display:block;/);
  assert.match(magazine, /\.pc-sheet-canonical-about\) #pcDesc/);
  assert.match(magazine, /@media \(max-width:739px\)/);
  assert.match(magazine, /data-pc-editorial-source/);
  assert.match(magazine, /pc-editorial-round-slot/);
  assert.match(index, /js\/ui\/place-card-image-viewer\.js/);
});

test("PlaceCard badge artwork has no photo zoom and other controls retain touch targets", () => {
  const viewer = fs.readFileSync("js/ui/place-card-image-viewer.js", "utf8");
  const magazine = fs.readFileSync("css/place-card-magazine.css", "utf8");
  assert.match(viewer, /if \(image\.closest\("#pcBadgesIcon, \.pc-badge-round-img, \.pc-underbadge-thumb"\)\) continue;/);
  assert.match(viewer, /if \(image\.closest\("\.pc-map-logo"\)\) continue;/);
  assert.doesNotMatch(viewer, /action\?\.id === "pcBadgesIcon"/);
  assert.match(viewer, /const size = small \? 28 : 40;/);
  assert.match(magazine, /button\.pc-photo-expand\s*\{[^}]*width:40px;[^}]*height:40px;/);
  assert.match(magazine, /button\.pc-photo-expand::before\s*\{[^}]*inset:5px;/);
  assert.match(magazine, /button\.pc-photo-expand\.is-small\s*\{width:28px;height:28px\}/);
  assert.match(magazine, /button\.pc-photo-expand\.is-small::before\s*\{inset:3px\}/);
});
