import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { JSDOM } from "jsdom";

const script = fs.readFileSync("js/ui/place-card-round-gallery.js", "utf8");
const stylesheet = fs.readFileSync("css/place-card-round-gallery.css", "utf8");
const editorialStylesheet = fs.readFileSync("css/place-card-editorial-polish.css", "utf8");
const htmlEntry = fs.readFileSync("index.html", "utf8");

test("PlaceCard keeps People and Badges in the right-hand collection grid while other artwork expands and Brands follows About", async () => {
  const html = [
    '<!doctype html><html><body class="hg-app">',
    '<div id="placeCard" class="is-unified-place is-place-sheet-direct" data-current-place-id="test-place">',
    '<div class="pc-body"><section class="pc-sheet-shell" data-hg-place-sheet-shell="1" data-place-id="test-place">',
    '<section data-hg-place-sheet-section="about"><section class="pc-sheet-canonical-about" data-hg-place-sheet-owner="about">',
    '<h3>Om stedet</h3><p>En kort beskrivelse.</p><div class="hg-place-longread"><p>Hele fortellingen.</p></div>',
    '</section></section>',
    '<div class="pc-sheet-explore-grid"><div class="pc-side-stack"><div class="pc-icons-quad">',
    '<div id="pcPeopleIcon" class="pc-round pc-collection"><img src="/people-portrait.jpg" alt="Personer"></div>',
    '<div id="pcNatureIcon" class="pc-round pc-collection"><img src="/nature-landscape.jpg" alt="Naturfoto fra stedet" data-credit="Oslo byarkiv"></div>',
    '<div id="pcWorksIcon" class="pc-round pc-collection"><img src="/works.jpg" alt="Verk"></div>',
    '<div id="pcFortellingerIcon" class="pc-round pc-collection"><img src="/stories.jpg" alt="Fortellinger"></div>',
    '<div id="pcForNaIcon" class="pc-round pc-collection"><img src="/before-after.jpg" alt="Før og nå"></div>',
    '<div id="pcBadgesIcon" class="pc-round pc-collection"><img src="/badge.jpg" alt="Badges"></div>',
    '<div id="pcBrandsIcon" class="pc-round pc-collection"><img src="/brand-logo.png" alt="Merke"></div>',
    '</div></div></div>',
    '<section data-hg-place-sheet-section="history"></section>',
    '<section data-hg-place-sheet-section="stories"></section>',
    '<section data-hg-place-sheet-section="before-after"></section>',
    '<section data-hg-place-sheet-section="language"></section>',
    '<section data-hg-place-sheet-section="learning"></section>',
    '</section></div>',
    '<div id="pcBrandsList"><button class="pc-brand-entry">Et merke</button></div>',
    '</div></body></html>'
  ].join("");

  const dom = new JSDOM(html, { url: "https://historygo.test/", runScripts: "outside-only", pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  const card = document.getElementById("placeCard");
  const shell = document.querySelector('[data-hg-place-sheet-shell="1"]');
  const clickCounts = { people: 0, badges: 0, brands: 0 };
  document.getElementById("pcPeopleIcon").addEventListener("click", () => clickCounts.people++);
  document.getElementById("pcBadgesIcon").addEventListener("click", () => clickCounts.badges++);
  document.getElementById("pcBrandsIcon").addEventListener("click", () => clickCounts.brands++);

  window.eval(script);
  const flush = async () => {
    await new Promise(resolve => window.requestAnimationFrame(resolve));
    await new Promise(resolve => window.requestAnimationFrame(resolve));
  };
  await flush();

  const people = document.getElementById("pcPeopleIcon");
  const badges = document.getElementById("pcBadgesIcon");
  const works = document.querySelector('[data-pc-round-gallery-item="pcWorksIcon"]');
  const nature = document.querySelector('[data-pc-round-gallery-item="pcNatureIcon"]');
  const brands = document.querySelector('[data-pc-round-gallery-brand="1"]');
  const history = shell.querySelector('[data-hg-place-sheet-section="history"]');
  const explore = shell.querySelector(".pc-sheet-explore-grid");
  const about = shell.querySelector(".pc-sheet-canonical-about");

  const originalGrid = explore.querySelector(".pc-side-stack > .pc-icons-quad");
  assert.ok(people && badges && nature && works && brands, "Original controls and expanded artwork are present");
  assert.equal(people.parentElement, originalGrid, "People stays in the original top-right collection grid");
  assert.equal(badges.parentElement, originalGrid, "Badges stays in the original top-right collection grid");
  assert.equal(people.hidden, false, "People remains visible");
  assert.equal(badges.hidden, false, "Badges remains visible");
  assert.equal(people.hasAttribute("data-pc-round-gallery-source"), false, "People is never hidden as a gallery source");
  assert.equal(badges.hasAttribute("data-pc-round-gallery-source"), false, "Badges is never hidden as a gallery source");
  assert.equal(document.querySelector('[data-pc-round-gallery-item="pcPeopleIcon"]'), null, "No duplicate People artwork below History");
  assert.equal(document.querySelector('[data-pc-round-gallery-item="pcBadgesIcon"]'), null, "No duplicate Badges artwork below Learning");
  assert.equal(history.nextElementSibling, works.parentElement, "Works artwork still follows the history section");
  assert.equal(explore.nextElementSibling, nature.parentElement, "Nature follows the introduction and collection surface");
  assert.equal(about.lastElementChild, brands, "Brands appears at the end of the entire About text");
  assert.equal(nature.querySelector(".pc-round-gallery-caption")?.textContent, "Naturfoto fra stedet",
    "Existing alt description is presented as an editorial caption");
  assert.equal(nature.querySelector(".pc-round-gallery-credit")?.textContent, "Kilde: Oslo byarkiv",
    "Only explicit source metadata becomes a credit");
  assert.equal(works.querySelector(".pc-round-gallery-credit"), null,
    "Unknown photo credits are never invented");
  assert.equal(brands.querySelector("img").getAttribute("src"), "/brand-logo.png");
  assert.equal(document.querySelectorAll('.pc-round-gallery-section [data-pc-round-gallery-item="pcBrandsIcon"]').length, 0,
    "Brands is never rendered as a full-size gallery image");

  assert.match(stylesheet, /\.pc-round-gallery-item\s*>\s*img\s*\{[^}]*object-fit:contain/s);
  assert.match(stylesheet, /#pcBrandsIcon\s*\{\s*display:none\s*!important/s);
  assert.match(stylesheet, /\[data-pc-round-gallery-source="1"\]:not\(#pcPeopleIcon\):not\(#pcBadgesIcon\)/,
    "The gallery hide rule explicitly exempts People and Badges");
  assert.equal(people.querySelector("img").getAttribute("src"), "/people-portrait.jpg");
  assert.match(htmlEntry, /css\/place-card-editorial-polish\.css\?v=20261103-editorial1/,
    "The editorial stylesheet loads in the entrypoint");
  assert.match(htmlEntry, /js\/ui\/place-card-round-gallery\.js\?v=20261202-aerial-local1/,
    "The gallery script is cache-busted for updated captions");
  assert.doesNotMatch(editorialStylesheet, /#pcPeopleIcon|#pcBadgesIcon|\.pc-side-stack|\.pc-icons-quad/,
    "Editorial polish does not change the original People and Badges layout");
  assert.match(editorialStylesheet, /\.pc-heading-hero\.has-photo-source::after/,
    "Hero visual hierarchy gets a targeted gradient");
  assert.match(editorialStylesheet, /\.pc-sheet-canonical-about \.hg-place-longread/,
    "About copy has editorial measure and leading");
  assert.match(editorialStylesheet, /\.pc-sheet-canonical-history\{\s*padding:0;/,
    "History no longer has an extra box around the section");
  assert.match(editorialStylesheet, /\.pc-round-gallery-item > img\{[^}]*object-fit:contain/s,
    "Editorial gallery preserves original image framing");
  assert.match(editorialStylesheet, /\.pc-sheet-canonical-before-after figure img\{[^}]*object-fit:contain/s,
    "Before/after images remain uncropped");
  assert.match(editorialStylesheet, /@media \(max-width:520px\)/,
    "Editorial polish includes narrow-phone adjustments");

  people.click();
  badges.click();
  brands.querySelector("button").click();
  assert.deepEqual(clickCounts, { people: 1, badges: 1, brands: 1 }, "Existing People, Badges, and Brands popup handlers still work");

  const natureSourceImage = document.getElementById("pcNatureIcon").querySelector("img");
  natureSourceImage.dataset.credit = "Kulturhistorisk arkiv";
  natureSourceImage.setAttribute("alt", "Nytt naturmotiv");
  await flush();
  assert.equal(nature.querySelector(".pc-round-gallery-caption")?.textContent, "Nytt naturmotiv",
    "Editorial captions refresh with the reused PlaceCard");
  assert.equal(nature.querySelector(".pc-round-gallery-credit")?.textContent, "Kilde: Kulturhistorisk arkiv",
    "Credits refresh when metadata changes");
  natureSourceImage.removeAttribute("data-credit");
  natureSourceImage.setAttribute("alt", "Natur");
  await flush();
  assert.equal(nature.querySelector(".pc-round-gallery-credit"), null,
    "An absent credit disappears instead of lingering between places");
  assert.equal(nature.querySelector(".pc-round-gallery-caption"), null,
    "A generic alt identical to the category is not repeated as a caption");

  document.getElementById("pcPeopleIcon").querySelector("img").src = "/new-people.jpg";
  await flush();
  assert.equal(people.querySelector("img").getAttribute("src"),
    "/new-people.jpg", "People preview updates in its original right-side location");
  assert.equal(people.parentElement, originalGrid, "People remains in place after an image update");
  assert.equal(document.querySelector('[data-pc-round-gallery-item="pcPeopleIcon"]'), null, "People is not duplicated after an image update");

  card.dataset.currentPlaceId = "next-place";
  shell.dataset.placeId = "next-place";
  document.getElementById("pcBrandsIcon").querySelector("img").src = "/new-brand.png";
  window.dispatchEvent(new window.CustomEvent("hg:place-unified-ready"));
  await flush();
  assert.equal(about.querySelectorAll('[data-pc-round-gallery-brand="1"]').length, 1);
  assert.equal(about.querySelector('[data-pc-round-gallery-brand="1"] img').getAttribute("src"),
    "/new-brand.png");

  people.hidden = true;
  await flush();
  assert.equal(people.parentElement, originalGrid, "People stays in the original grid even when hidden by its owner");
  assert.equal(document.querySelector('[data-pc-round-gallery-item="pcPeopleIcon"]'), null,
    "Hiding People never creates a gallery copy");
  people.hidden = false;
  await flush();
  assert.equal(people.parentElement, originalGrid, "People returns to the same right-side position");
  assert.equal(badges.parentElement, originalGrid, "Badges stays in place when People visibility changes");

  // Reused PlaceCard: only the selected park's photographs may be visible.
  card.dataset.currentPlaceId = "birkelunden";
  shell.dataset.placeId = "birkelunden";
  await flush();
  const aerial = about.querySelector('[data-pc-aerial-photo="birkelunden"]');
  assert.ok(aerial);
  assert.equal(aerial.querySelectorAll("figure img").length, 2);
  assert.match(aerial.textContent, /Kjetil Ree/);
  assert.match(aerial.textContent, /Wilhelm Joys Andersen/);
  assert.equal(about.lastElementChild, brands, "Brands remains last");
  const firstPhoto = aerial.querySelector("img");
  assert.equal(firstPhoto.getAttribute("src"), "bilder/places/aerial/birkelunden_aerial_01_preview.webp");
  assert.equal(firstPhoto.parentElement.getAttribute("href"), "bilder/places/aerial/birkelunden_aerial_01_display.webp");
  firstPhoto.dispatchEvent(new window.Event("error"));
  assert.equal(firstPhoto.parentElement.hidden, true);
  assert.equal(firstPhoto.closest("figure").querySelector("p").hidden, false);

  card.dataset.currentPlaceId = "olaf_ryes_plass";
  shell.dataset.placeId = "olaf_ryes_plass";
  await flush();
  assert.equal(about.querySelector('[data-pc-aerial-photo="birkelunden"]'), null);
  assert.equal(about.querySelectorAll('[data-pc-aerial-photo="olaf_ryes_plass"] img').length, 1);

  card.dataset.currentPlaceId = "next-place";
  shell.dataset.placeId = "next-place";
  await flush();
  assert.equal(about.querySelector("[data-pc-aerial-photo]"), null);
  assert.equal(people.parentElement, originalGrid);
  assert.equal(badges.parentElement, originalGrid);

  dom.window.close();
});

test("Contextual People: curated groups, neutral year fallback, canonical actions and place reuse", async () => {
  const dom = new JSDOM(`<!doctype html><div id="placeCard" class="is-unified-place is-place-sheet-direct" data-current-place-id="a">
    <div data-hg-place-sheet-shell="1" data-place-id="a">
      <div class="pc-sheet-explore-grid"></div>
      <section data-hg-place-sheet-section="history"></section>
      <section data-hg-place-sheet-section="learning"></section>
    </div>
    <div id="pcPeopleIcon"><img src="/original.webp"></div>
    <div id="pcPeopleList"></div>
  </div>`, {url:"https://historygo.test/",runScripts:"outside-only",pretendToBeVisual:true});
  const {window} = dom;
  const {document} = window;
  const card = document.getElementById("placeCard");
  const shell = card.querySelector("[data-hg-place-sheet-shell]");
  const list = document.getElementById("pcPeopleList");
  const calls = [];
  const makeRow = (id, name, year, image, illustration = false) => {
    const row = document.createElement("button");
    row.dataset.person = id;
    const title = document.createElement("span");
    title.className = "pc-person-name";
    title.textContent = name;
    const date = document.createElement("span");
    date.className = "pc-person-year";
    date.textContent = year;
    row.append(title, date);
    if (image) {
      const img = document.createElement("img");
      img.src = image;
      img.alt = name;
      row.append(img);
    }
    if (illustration) {
      const label = document.createElement("span");
      label.className = "pc-person-image-kind";
      label.textContent = "Illustrasjon";
      row.append(label);
    }
    row.onclick = () => calls.push(id);
    return row;
  };
  const flush = async () => {
    for (let i = 0; i < 4; i++) await new Promise(resolve => window.requestAnimationFrame(resolve));
  };
  const groupHost = section => shell.querySelector('[data-pc-people-context-section="' + section + '"]');
  const members = host => Array.from(host.querySelectorAll("[data-pc-people-context-person]"), node => node.dataset.pcPeopleContextPerson);
  const allMembers = () => members(shell);
  try {
    window.PLACES = [{id:"a"}, {id:"b"}];
    window.HGPlaceOpen = {getPlace: id => id === "a" ? {id:"a",people_groups:[
      {title:"Kunstnerisk miljø",section:"learning",person_ids:["p1","p2","p2","unknown"]},
      {title:"Fortelling",section:"stories",person_ids:["p3","p1"]}
    ]} : null};
    list.append(makeRow("p1","Anna Kunstner","1880–1950","/anna.webp",true),
      makeRow("p2","Bjørn Kunstner","1890","/bjorn.webp"),
      makeRow("p3","Cecilie Historiker","1901",""),
      makeRow("p4","Dag Forsker","1920","/dag.webp"),
      makeRow("p5","Eva Udatert","",""),
      makeRow("p1","Duplicate","1801","/duplicate.webp"));
    window.eval(script);
    await flush();
    assert.deepEqual(members(groupHost("learning")), ["p1","p2"]);
    assert.match(groupHost("learning").textContent, /Kunstnerisk miljø/);
    assert.match(groupHost("learning").textContent, /Illustrasjon/);
    assert.deepEqual(members(groupHost("about")), ["p3"]);
    assert.deepEqual(members(groupHost("history")), ["p4","p5"]);
    assert.match(groupHost("history").textContent, /Registrerte årstall: 1900–1999/);
    assert.match(groupHost("history").textContent, /Andre personer/);
    assert.equal(new Set(allMembers()).size, 5);
    assert.equal(allMembers().length, 5);
    assert.equal(document.querySelectorAll("#pcPeopleIcon").length, 1);
    assert.equal(groupHost("learning").querySelector("summary img").getAttribute("src"), "/anna.webp");
    assert.equal(groupHost("about").querySelector("summary img"), null);
    const group = groupHost("learning").querySelector("details");
    group.open = true;
    const person = group.querySelector('[data-pc-people-context-person="p1"]');
    person.click();
    assert.deepEqual(calls, ["p1"]);
    const img = person.querySelector("img");
    img.dispatchEvent(new window.Event("error"));
    assert.equal(person.querySelector("img"), null);
    assert.equal(person.querySelector(".pc-people-context-portrait span").hidden, false);
    // Late image metadata hydration updates the live group without detaching
    // the reading surface or losing the player's open state.
    list.querySelector('[data-person="p1"] img').setAttribute("src","/anna-reviewed.webp");
    await flush();
    assert.equal(groupHost("learning").querySelector("details"),group,"same group survives image hydration");
    assert.equal(group.isConnected,true);
    assert.equal(group.open,true);
    assert.equal(group.querySelector("summary img").getAttribute("src"),"/anna-reviewed.webp");
    assert.equal(group.querySelector('[data-pc-people-context-person="p1"] img').getAttribute("src"),"/anna-reviewed.webp");
    // Late-hydrated editorial section moves only its curated group.
    const stories = document.createElement("section");
    stories.dataset.hgPlaceSheetSection = "stories";
    shell.append(stories);
    await flush();
    assert.equal(groupHost("about"), null);
    assert.deepEqual(members(groupHost("stories")), ["p3"]);
    assert.equal(groupHost("learning").querySelector("details"), group);
    assert.equal(group.open, true);
    // During a place switch the old group must disappear before the new
    // shell is ready, and detached buttons cannot activate old profiles.
    card.dataset.currentPlaceId = "b";
    await flush();
    assert.equal(allMembers().length, 0);
    person.click();
    assert.deepEqual(calls, ["p1"]);
    shell.dataset.placeId = "b";
    list.replaceChildren(makeRow("b1","Ny Person","1800","/b1.webp"),
      makeRow("b2","Nyere Person","2000","/b2.webp"));
    await flush();
    assert.deepEqual(members(groupHost("about")), ["b1"]);
    assert.deepEqual(members(groupHost("history")), ["b2"]);
    assert.equal(allMembers().length, 2);
    list.replaceChildren(makeRow("b1","Ny Person","1800","/b1.webp"));
    await flush();
    assert.equal(allMembers().length, 0, "single person keeps the canonical round only");
    list.replaceChildren();
    await flush();
    assert.equal(allMembers().length, 0, "empty place has no contextual group");
  } finally {
    window.close();
  }
});


test("credit-required People portrait remains a pictured contextual circle with visible adjacent credit, even when header is neutral", async () => {
  const dom=new JSDOM(`<!doctype html><html lang="nb"><body><div id="placeCard" class="is-unified-place is-place-sheet-direct" data-current-place-id="credit_place"><div class="pc-title-row"><div id="pcPeopleIcon" class="pc-round" data-collection-id="people" data-collection-shape="circle" data-collection-item-count="2"><span class="pc-round-emoji">👥</span></div></div><div data-hg-place-sheet-shell="1" data-place-id="credit_place"><section data-hg-place-sheet-section="about" class="pc-sheet-canonical-about"><div class="hg-place-longread"><p>Komponist på scenen.</p></div></section><section data-hg-place-sheet-section="history">Historie</section></div><div id="pcPeopleList"><button data-person="a"><img src="/a.png" alt="A"/><span class="pc-person-name">A</span><span class="pc-person-desc">En kildebelagt person.</span><small class="pc-person-photo-credit">Photo: Test / Wikimedia · CC BY-SA 4.0</small></button><button data-person="b"><span class="pc-person-name">B</span></button></div></div></body></html>`,{url:"https://historygo.test/",runScripts:"outside-only",pretendToBeVisual:true});
  const w=dom.window;
  try{
    w.PLACES=[{id:"credit_place",people_groups:[{title:"Musikere",section:"history",person_ids:["a","b"]}]}];
    w.eval(script);
    await new Promise(r=>w.requestAnimationFrame(()=>w.requestAnimationFrame(r)));
    const credit="Photo: Test / Wikimedia · CC BY-SA 4.0";
    const inline=w.document.querySelector('[data-pc-editorial-round="pcPeopleIcon"]');
    assert.equal(inline?.querySelector('img')?.getAttribute('src'),'/a.png');
    assert.equal(inline?.querySelector('.pc-person-photo-credit')?.textContent,credit);
    const group=w.document.querySelector('.pc-people-context-group');
    assert.equal(group?.querySelector('summary .pc-person-photo-credit')?.textContent,credit);
    assert.equal(group?.querySelector('[data-pc-people-context-person="a"] .pc-person-photo-credit')?.textContent,credit);
    assert.equal(group?.querySelector('[data-pc-people-context-person="b"] .pc-person-photo-credit'),null);
  } finally {w.close();}
});

test("legacy compact People selector retains ordinary first-image order and a neutral rights-sensitive corner", () => {
  // Execute the actual legacy preview block (the direct PlaceCard lifecycle
  // remains elsewhere in this integration suite), not a copied selector.
  const source=fs.readFileSync("js/ui/place-card.js","utf8");
  const start=source.indexOf("// People-previewet velger første bildeklare person");
  const end=source.indexOf("// --- NATURE LIST",start);
  assert.ok(start>=0&&end>start);
  const dom=new JSDOM("<body></body>",{runScripts:"outside-only"});
  try {
    const w=dom.window;
    const credited={name:"A",cardImage:"a.jpg",imageMeta:{adjacentCredit:true}};
    const uncropped={name:"D",cardImage:"d.jpg",imageMeta:{preserveFullImage:true}};
    const ordinary={name:"B",image:"b.jpg"};
    const noImage={name:"C"};
    for (const [persons,expected] of [
      [[credited,ordinary],"b.jpg"],[[credited,noImage],""],
      [[noImage,ordinary],"b.jpg"],[[ordinary,credited],"b.jpg"],[[noImage],""],
      [[uncropped,ordinary],"b.jpg"],[[uncropped,noImage],""],[[credited,uncropped,ordinary],"b.jpg"],[[ordinary,uncropped],"b.jpg"],[[uncropped],""]
    ]) {
      w.persons=persons;w.peopleIcon={};
      let preview=null;w.setRoundPreview=(icon,image)=>{preview=image;};
      w.eval(source.slice(start,end));
      assert.equal(preview,expected);
      assert.equal(w.persons,persons);
    }
  } finally {dom.window.close();}
});
