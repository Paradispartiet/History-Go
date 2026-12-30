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

  const captured = { html: "", extraClass: "", quizTarget: "" };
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
    QuizEngine: {
      async getTargetSummary() { return { hasAny: hasQuiz }; }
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

test("renders the Rådhus political batch and the corrected Kirsten Sand profile", async () => {
  const targets = [
    ["data/people/by/oslo/people_by_oslo.json", "albert_nordengen", /Oslo rådhus|Rådhusplassen/],
    ["data/people/politikk/oslo/people_politikk_oslo_place_expansion_batch_03.json", "rolf_stranger", /Oslo rådhus/],
    ["data/people/politikk/oslo/people_politikk_oslo.json", "haakon_vii", /Oslo rådhus/],
    ["data/people/politikk/oslo/people_politikk_oslo_place_expansion_batch_03.json", "halvdan_eyvind_stokke", /Oslo rådhus/],
    ["data/people/by/oslo/people_by_oslo.json", "kirsten_sand", /Gjenreisingen av Nord-Troms/]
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
    all.find(item => item.id === "haakon_vii"),
    all.find(item => item.id === "kirsten_sand")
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

test("keeps mandatory portrait credit and license when source links already have names", async () => {
  const { window, captured } = createHarness({ hasQuiz: false });
  const sourcePage = "https://commons.wikimedia.org/wiki/File:Portrait.jpg";
  const licenseUrl = "https://creativecommons.org/licenses/by-sa/4.0/";
  window.showPersonPopup({
    id: "licensed_person",
    name: "Kildeperson",
    popupDesc: "Biografi.",
    externalLinks: [
      { label: "Originalportrett", url: sourcePage },
      { label: "Lisensvilkår", url: licenseUrl }
    ],
    imageMeta: {
      credit: "Harald Krichel / WikiPortraits",
      creator: "Harald Krichel",
      sourcePage,
      license: "CC BY-SA 4.0",
      licenseUrl,
      modification: "Ingen endring"
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((captured.html.match(/https:\/\/commons.wikimedia.org\/wiki\/File:Portrait.jpg/g) || []).length, 1);
  assert.equal((captured.html.match(/https:\/\/creativecommons.org\/licenses\/by-sa\/4.0\//g) || []).length, 1);
  assert.match(captured.html, /Originalportrett.*Bilde: Harald Krichel \/ WikiPortraits.*Ingen endring/);
  assert.match(captured.html, /Lisensvilkår.*CC BY-SA 4.0/);
});

test("portrait creator remains visible when credit is only a repository source label", async () => {
  const { window, captured } = createHarness({ hasQuiz: false });
  window.showPersonPopup({
    id: "credited_person",
    name: "Kildeperson",
    popupDesc: "Biografi.",
    imageMeta: {
      credit: "mynewsdesk",
      creator: "Anders Martinsen/Coop",
      sourcePage: "https://commons.wikimedia.org/wiki/File:Another.jpg",
      license: "CC BY 3.0",
      licenseUrl: "https://creativecommons.org/licenses/by/3.0"
    }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.match(captured.html, /Bilde: Anders Martinsen\/Coop.*mynewsdesk/);
});

test("R2 portrait candidates retain exact source bytes and visible canonical credit, not upload approval", async () => {
  const { createHash } = require("node:crypto");
  const root = path.join(__dirname, "..");
  const proof = JSON.parse(fs.readFileSync(path.join(root, "docs/R2_PORTRAIT_ORIGINAL_CANDIDATES_20261227.json"), "utf8"));
  const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest("hex");
  const normalize = value => String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const htmlDecode = value => value.replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'");
  const ids = new Set();
  let bytes = 0;
  const runtime = new Map();
  const placeRuntime = new Map();
  const expectedIds = new Set(proof.rows.map(row => row.person_id));
  for (const [dir, target] of [["people-all", runtime], ["place-open", placeRuntime]]) {
    const folder = path.join(root, "data/runtime", dir);
    for (const file of fs.readdirSync(folder).filter(x => x.endsWith(".json"))) {
      const document = JSON.parse(fs.readFileSync(path.join(folder, file), "utf8"));
      const people = Array.isArray(document) ? document : (document.people || []);
      for (const person of people) {
        if (!expectedIds.has(person.id)) continue;
        if (!target.has(person.id)) target.set(person.id, []);
        target.get(person.id).push(person);
      }
    }
  }
  assert.equal(proof.upload_authorized, false);
  assert.equal(proof.pages_exclusion_authorized, false);
  assert.equal(proof.candidate_count, proof.rows.length);
  assert.equal(proof.candidate_count, 61);
  for (const row of proof.rows) {
    assert.ok(!ids.has(row.path), row.path);
    ids.add(row.path);
    assert.equal(row.approved_for_upload, false);
    assert.equal(row.approved_for_pages_exclusion, false);
    assert.equal(row.source_restrictions, "");
    const image = fs.readFileSync(path.join(root, row.path));
    assert.equal(image.length, row.bytes, row.path);
    assert.equal(hash("sha256", image), row.sha256, row.path);
    assert.equal(hash("sha1", image), row.source_sha1, row.path);
    assert.equal(hash("sha1", Buffer.concat([Buffer.from(`blob ${image.length}\0`), image])), row.git_blob, row.path);
    bytes += image.length;
    const document = JSON.parse(fs.readFileSync(path.join(root, row.canonical_person_file), "utf8"));
    const people = Array.isArray(document) ? document : (document.people || [document]);
    const person = people.find(x => x.id === row.person_id);
    assert.ok(person && [person.image, person.cardImage].includes(row.path), row.person_id);
    assert.equal(person.imageMeta.sourcePage, row.canonical_source_page);
    assert.equal(person.imageMeta.licenseUrl, row.canonical_license_url);
    assert.equal(person.imageMeta.license, row.license);
    const projected = runtime.get(row.person_id) || [];
    const placed = placeRuntime.get(row.person_id) || [];
    assert.equal(projected.length, 1, row.person_id + " global runtime");
    assert.ok(placed.length > 0, row.person_id + " PlaceCard runtime");
    for (const variant of [...projected, ...placed]) {
      assert.ok([variant.image, variant.cardImage].includes(row.path), row.person_id);
      for (const field of ["sourcePage", "creator", "credit", "license", "licenseUrl"]) {
        assert.equal(variant.imageMeta?.[field], person.imageMeta[field], row.person_id + " " + field);
      }
    }

    const { window, captured } = createHarness({ hasQuiz: false });
    window.showPersonPopup({
      ...person,
      externalLinks: [
        { label: "Originalkilde", url: person.imageMeta.sourcePage },
        { label: "Lisensvilkår", url: person.imageMeta.licenseUrl },
        ...(person.externalLinks || [])
      ]
    });
    await new Promise(resolve => setImmediate(resolve));
    const linkRows = [...captured.html.matchAll(/<a href="([^"]+)"[^>]*><span>([\s\S]*?)<\/span>/g)]
      .map(match => ({ href: htmlDecode(match[1]), label: htmlDecode(match[2]) }));
    const source = linkRows.filter(link => link.href === person.imageMeta.sourcePage);
    const license = linkRows.filter(link => link.href === person.imageMeta.licenseUrl);
    assert.equal(source.length, 1, row.person_id + " source");
    assert.equal(license.length, 1, row.person_id + " license");
    assert.ok(normalize(source[0].label).includes(normalize(row.proposed_attribution)),
      row.person_id + " missing required attribution: " + source[0].label);
    assert.ok(normalize(license[0].label).includes(normalize(row.license)), row.person_id + " license label");
  }
  assert.equal(bytes, proof.candidate_bytes);
  assert.equal(bytes, 59608072);
});
