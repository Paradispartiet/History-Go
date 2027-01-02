const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function createHarness({ hasQuiz = true } = {}) {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "js", "ui", "person-popup-v2.js"),
    "utf8"
  );

  const captured = { html: "", extraClass: "", quizTarget: "", routedQuiz: [], engineQuiz: [] };
  const mediaClasses = new Set(["is-missing"]);
  const imageListeners = {};
  const image = {
    hidden: true,
    src: "",
    addEventListener(name, fn) { imageListeners[name] = fn; },
    removeAttribute(name) { if (name === "src") this.src = ""; }
  };
  const media = {
    classList: {
      add(...names) { names.forEach(name => mediaClasses.add(name)); },
      remove(...names) { names.forEach(name => mediaClasses.delete(name)); }
    }
  };
  const quizButton = {
    hidden: true,
    isConnected: true,
    removed: false,
    remove() { this.removed = true; }
  };
  const popup = {
    querySelector(selector) {
      if (selector === "[data-person-hero-media]") return media;
      if (selector === "[data-person-hero-image]") return image;
      if (selector === "[data-person-quiz]") return quizButton;
      return null;
    }
  };

  const document = {
    querySelector(selector) {
      return selector === ".hg-popup.person-popup-v2" ? popup : null;
    }
  };

  const window = {
    showPersonPopup() {},
    makePopup(html, extraClass) {
      captured.html = html;
      captured.extraClass = extraClass;
    },
    enhanceQuizButton(button, targetId) {
      assert.equal(button, quizButton);
      captured.quizTarget = targetId;
    },
    getPlacesForPerson() {
      return [{
        id: "stensparken",
        name: "Stensparken",
        category: "by",
        locatorType: "park",
        desc: "En høydepark i Oslo."
      }];
    },
    getRelationsForPerson() { return []; },
    filterCuratedRels(value) { return value; },
    getObservationsForTarget() { return []; },
    hasCompletedQuiz() { return false; },
    HGStories: { getByPerson() { return []; } },
    HGReads: { recordPerson() {}, recordStory() {} },
    HGAppRouter: { toQuiz(id) { captured.routedQuiz.push(id); } },
    QuizEngine: {
      async getTargetSummary() { return { hasAny: hasQuiz }; },
      async start(id) { captured.engineQuiz.push(id); }
    },
    setInterval(fn) { fn(); return 1; },
    clearInterval() {}
  };

  vm.runInNewContext(source, { window, document, Intl, URL, console });
  return { window, captured, quizButton, mediaClasses, image };
}

test("renders all structured profile sections when the person has rich data", async () => {
  const { window, captured, quizButton } = createHarness({ hasQuiz: true });

  window.showPersonPopup({
    id: "rich_person",
    name: "Rik Person",
    initials: "RP",
    category: "kunst",
    kindLabel: "Billedhugger / offentlig kunst",
    desc: "Kort ingress om personen.",
    popupDesc: "Første biografiske avsnitt.\n\nAndre biografiske avsnitt.",
    birth_date: "1945-12-15",
    birth_place: "Oslo",
    active_place: "Nittedal",
    year: 1991,
    education: ["Statens håndverks- og kunstindustriskole"],
    materials: ["stein", "bronse"],
    themes: ["offentlig kunst", "minnekultur"],
    works: [
      { title: "Et offentlig verk", year: 1991, material: "granitt", summary: "Et konkret bidrag i byrommet." }
    ],
    externalLinks: [
      { label: "Store norske leksikon", url: "https://snl.no/eksempel" }
    ]
  });
  await new Promise(resolve => setImmediate(resolve));

  assert.match(captured.html, /Rik Person/);
  assert.match(captured.html, /Om personen/);
  assert.match(captured.html, /Verk og bidrag/);
  assert.match(captured.html, /Statens håndverks- og kunstindustriskole/);
  assert.match(captured.html, /Stein/);
  assert.match(captured.html, /Stensparken/);
  assert.match(captured.html, /Kilder og videre lesning/);
  assert.match(captured.html, /Portrett ikke registrert/);
  assert.match(captured.html, /hg-person-quiz-btn/);
  assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
  assert.equal(captured.extraClass, "person-popup person-popup-v2");
  assert.equal(captured.quizTarget, "rich_person");
  assert.equal(quizButton.hidden, false);
});

test("labels a generated editorial portrait as an illustration", async () => {
  const { window, captured } = createHarness({ hasQuiz: false });
  window.showPersonPopup({
    id: "illustrated_person",
    name: "Illustrert Person",
    image: "bilder/kort/people/illustrert.png",
    imageMeta: {
      source: "history_go_editorial_illustration",
      mediaType: "editorial_illustration"
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(captured.html, /hg-person-portrait-kind">Illustrasjon/);
  assert.match(captured.html, /alt="Illustrasjon av Illustrert Person"/);
});

test("renders the enriched Kjersti profile without requiring a portrait", async () => {
  const { window, captured } = createHarness({ hasQuiz: true });
  const people = JSON.parse(fs.readFileSync(
    path.join(__dirname, "..", "data", "people", "kunst", "oslo", "people_kunst_oslo.json"),
    "utf8"
  ));
  const person = people.find(item => item.id === "kjersti_wexelsen_goksoyr");
  assert.ok(person);

  window.showPersonPopup(person);
  await new Promise(resolve => setImmediate(resolve));

  assert.match(captured.html, /Kjersti Wexelsen Goksøyr/);
  assert.match(captured.html, /Billedhugger \/ offentlig kunst/);
  assert.match(captured.html, /15\. desember 1945/);
  assert.match(captured.html, /Nittedal/);
  assert.match(captured.html, /Om personen/);
  assert.match(captured.html, /Verk og bidrag/);
  assert.match(captured.html, /Sigrid Undset-monumentet/);
  assert.match(captured.html, /Utdanning/);
  assert.match(captured.html, /Materialer/);
  assert.match(captured.html, /Stensparken/);
  assert.match(captured.html, /Kilder og videre lesning/);
  assert.match(captured.html, /Portrett ikke registrert/);
  assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
});

test("renders the four Stensparken people as rich profiles", async () => {
  const targets = [
    ["data/people/litteratur/oslo/people_litteratur_oslo.json", "sigrid_undset"],
    ["data/people/by/oslo/people_by_oslo.json", "harald_aars"],
    ["data/people/by/oslo/people_by_oslo.json", "hagbarth_schytte_berg"],
    ["data/people/kunst/oslo/people_kunst_oslo.json", "per_barclay"]
  ];

  for (const [relativePath, personId] of targets) {
    const { window, captured } = createHarness({ hasQuiz: true });
    const people = JSON.parse(fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8"));
    const person = people.find(item => item.id === personId);
    assert.ok(person, personId);

    window.showPersonPopup(person);
    await new Promise(resolve => setImmediate(resolve));

    assert.match(captured.html, new RegExp(person.name));
    assert.match(captured.html, /Verk og bidrag/);
    assert.match(captured.html, /Stensparken/);
    assert.match(captured.html, /Kilder og videre lesning/);
    assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
  }
});

test("renders the second Stensparken batch as rich people profiles", async () => {
  const targets = [
    ["data/people/kunst/oslo/people_kunst_oslo.json", "jo_visdal"],
    ["data/people/kunst/oslo/people_kunst_oslo.json", "lars_utne"],
    ["data/people/kunst/oslo/people_kunst_oslo.json", "miksa_roth"],
    ["data/people/historie/oslo/people_historie_oslo.json", "jens_bjelke"]
  ];

  for (const [relativePath, personId] of targets) {
    const { window, captured } = createHarness({ hasQuiz: true });
    const people = JSON.parse(fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8"));
    const person = people.find(item => item.id === personId);
    assert.ok(person, personId);

    window.showPersonPopup(person);
    await new Promise(resolve => setImmediate(resolve));

    assert.match(captured.html, new RegExp(person.name));
    assert.match(captured.html, /Verk og bidrag/);
    assert.match(captured.html, /Stensparken/);
    assert.match(captured.html, /Kilder og videre lesning/);
    assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
  }
});

test("renders the Oslo rådhus core people as rich profiles", async () => {
  const targets = [
    ["data/people/by/oslo/people_by_oslo.json", "arnstein_arneberg"],
    ["data/people/by/oslo/people_by_oslo.json", "magnus_poulsson"],
    ["data/people/kunst/oslo/people_kunst_oslo.json", "alf_rolfsen"],
    ["data/people/kunst/oslo/people_kunst_oslo.json", "henrik_sorensen"]
  ];
  for (const [relativePath, personId] of targets) {
    const { window, captured } = createHarness({ hasQuiz: true });
    const people = JSON.parse(fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8"));
    const person = people.find(item => item.id === personId);
    assert.ok(person, personId);
    window.showPersonPopup(person);
    await new Promise(resolve => setImmediate(resolve));
    assert.match(captured.html, new RegExp(person.name));
    assert.match(captured.html, /Verk og bidrag/);
    assert.match(captured.html, /Oslo rådhus/);
    assert.match(captured.html, /Kilder og videre lesning/);
    assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
  }
});

test("renders the four active Rådhus political profiles", async () => {
  const targets = [
    ["data/people/by/oslo/people_by_oslo.json", "albert_nordengen", /Oslo rådhus|Rådhusplassen/],
    ["data/people/politikk/oslo/people_politikk_oslo_place_expansion_batch_03.json", "rolf_stranger", /Oslo rådhus/],
    ["data/people/politikk/oslo/people_politikk_oslo.json", "haakon_vii", /Oslo rådhus/],
    ["data/people/politikk/oslo/people_politikk_oslo_place_expansion_batch_03.json", "halvdan_eyvind_stokke", /Oslo rådhus/]
  ];
  for (const [relativePath, personId, expected] of targets) {
    const { window, captured } = createHarness({ hasQuiz: true });
    const people = JSON.parse(fs.readFileSync(path.join(__dirname, "..", relativePath), "utf8"));
    const person = people.find(item => item.id === personId);
    assert.ok(person, personId);
    window.showPersonPopup(person);
    await new Promise(resolve => setImmediate(resolve));
    assert.match(captured.html, new RegExp(person.name));
    assert.match(captured.html, /Verk og bidrag/);
    assert.match(captured.html, expected);
    assert.match(captured.html, /Kilder og videre lesning/);
    assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
  }
});

test("renders the Rådhus political and municipal profiles with contributions and sources", async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data/people/manifest.json"), "utf8"));
  const all = [];
  for (const relative of manifest.files) {
    const data = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", relative), "utf8"));
    all.push(...(Array.isArray(data) ? data : [data]));
  }
  const people = [
    all.find(item => item.id === "albert_nordengen"),
    all.find(item => item.id === "rolf_stranger"),
    all.find(item => item.name === "Halvdan Eyvind Stokke"),
    all.find(item => item.id === "haakon_vii")
  ];
  for (const person of people) {
    assert.ok(person, "missing profile");
    const { window, captured } = createHarness({ hasQuiz: true });
    window.showPersonPopup(person);
    await new Promise(resolve => setImmediate(resolve));
    assert.match(captured.html, new RegExp(person.name));
    assert.match(captured.html, /Verk og bidrag/);
    assert.match(captured.html, /Kilder og videre lesning/);
    assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
  }
});


test("renders the historical Kirsten Sand profile without treating its retired place link as active", async () => {
  // Exact historical record before #5508 removed the unsupported Universitetsplassen link.
  // It remains a renderer fixture, never an active People record or a verified portrait.
  const person = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/people/kirsten-sand-20260828.json"), "utf8"));
  const { window, captured } = createHarness({ hasQuiz: true });
  window.showPersonPopup(person);
  await new Promise(resolve => setImmediate(resolve));
  assert.match(captured.html, /Kirsten Sand/);
  assert.match(captured.html, /Verk og bidrag/);
  assert.match(captured.html, /Gjenreisingen av Nord-Troms/);
  assert.match(captured.html, /Mellomveien 130/);
  assert.match(captured.html, /Kilder og videre lesning/);
  assert.doesNotMatch(captured.html, /Ingen registrerte verk/);
});

test("deduplicates source URLs and keeps the named external-link label", async () => {
  const { window, captured } = createHarness({ hasQuiz: false });
  window.showPersonPopup({
    id: "source_person",
    name: "Kildeperson",
    popupDesc: "Biografi.",
    externalLinks: [
      { label: "Sceneweb – Kildeperson", url: "https://sceneweb.no/nb/artist/1/Kildeperson" }
    ],
    source_urls: [
      "https://sceneweb.no/nb/artist/1/Kildeperson",
      "https://snl.no/Kildeperson"
    ]
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((captured.html.match(/https:\/\/sceneweb\.no\/nb\/artist\/1\/Kildeperson/g) || []).length, 1);
  assert.match(captured.html, />Sceneweb – Kildeperson</);
  assert.doesNotMatch(captured.html, />sceneweb\.no</);
  assert.match(captured.html, />snl\.no</);
});

test("removes quiz action and empty sections when data is absent", async () => {
  const { window, captured, quizButton } = createHarness({ hasQuiz: false });

  window.showPersonPopup({
    id: "plain_person",
    name: "Plain Person",
    desc: "Kort tekst.",
    popupDesc: "Lang tekst."
  });
  await new Promise(resolve => setImmediate(resolve));

  assert.match(captured.html, /Om personen/);
  assert.doesNotMatch(captured.html, /Verk og bidrag/);
  assert.doesNotMatch(captured.html, /Utdanning/);
  assert.doesNotMatch(captured.html, /Materialer/);
  assert.doesNotMatch(captured.html, /Kilder og videre lesning/);
  assert.doesNotMatch(captured.html, /Observasjoner/);
  assert.equal(quizButton.removed, true);
});

test("person surface follows PlaceCard framing while quiz stays compact", () => {
  const css = fs.readFileSync(
    path.join(__dirname, "..", "css", "person-popup-v2.css"),
    "utf8"
  );
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");

  assert.match(html, /href="css\/person-popup-v2\.css/);
  assert.match(css, /\.hg-popup\.person-popup\.person-popup-v2\{[\s\S]*?position:\s*fixed/);
  assert.match(css, /top:\s*calc\(var\(--hg-visual-header-height, 74px\) \+ 12px\)/);
  assert.match(css, /bottom:\s*calc\(var\(--hg-bottom-nav-height, 72px\) \+ 12px\)/);
  assert.match(css, /max-width:\s*760px/);
  assert.match(css, /z-index:\s*calc\(var\(--hg-z-placecard, 100\) \+ 1\)/);
  assert.match(css, /background:\s*transparent/);
  assert.match(css, /backdrop-filter:\s*none/);
  assert.match(css, /\.hg-popup-inner\{[\s\S]*?border-radius:\s*var\(--pc-radius, 22px\)/);
  assert.match(css, /hg-person-quiz-btn\.hg-quiz-btn\{[\s\S]*?width:\s*auto/);
  assert.doesNotMatch(css, /hg-person-quiz-btn\.hg-quiz-btn\{[\s\S]*?background:\s*#FFD600/);
});

 test("person quiz button uses existing route exactly once and never duplicates engine call", async () => {
  const { window, captured, quizButton } = createHarness();
  window.showPersonPopup({ id: "route_person", name: "Testperson", category: "historie" });
  await new Promise(resolve => setImmediate(resolve));
  let prevented = 0, stopped = 0;
  quizButton.onclick({ preventDefault(){prevented++;}, stopPropagation(){stopped++;} });
  assert.deepEqual(captured.routedQuiz, ["route_person"]);
  assert.deepEqual(captured.engineQuiz, []);
  assert.equal(prevented,1);
  assert.equal(stopped,1);
});

test("person quiz retains existing direct engine fallback without router", async () => {
  const { window, captured, quizButton } = createHarness();
  delete window.HGAppRouter;
  window.showPersonPopup({ id: "fallback_person", name: "Testperson", category: "historie" });
  await new Promise(resolve => setImmediate(resolve));
  quizButton.onclick({});
  assert.deepEqual(captured.routedQuiz, []);
  assert.deepEqual(captured.engineQuiz, ["fallback_person"]);
});

test("rights-sensitive portrait puts exact credit beside its uncropped image", () => {
  const { window, captured } = createHarness();
  window.showPersonPopup({id:"credit_test", name:"Kildeperson", image:"bilder/kort/people/test-original.jpg", imageMeta:{
    adjacentCredit:true, preserveFullImage:true, credit:"Photo: Test & Wikimedia", license:"CC BY-SA 4.0", licenseUrl:"https://creativecommons.org/licenses/by-sa/4.0/", sourcePage:"https://commons.wikimedia.org/wiki/File:Test.jpg", caption:"Fotografert et annet sted, 2018"
  }});
  assert.match(captured.html, /<figure class="hg-person-credited-portrait">[\s\S]*?data-person-preserve-full="true"[\s\S]*?<figcaption[^>]*>[\s\S]*?Photo: Test &amp; Wikimedia[\s\S]*?CC BY-SA 4\.0[\s\S]*?<\/figcaption>/);
  assert.match(captured.html, /Fotografert et annet sted, 2018/);
  assert.match(captured.html, /href="https:\/\/commons\.wikimedia\.org\/wiki\/File:Test\.jpg"/);
});
