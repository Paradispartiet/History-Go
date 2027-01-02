// The generated history people projection feeds compact surfaces without
// adjacent attribution or uncropped image layouts. Keep the person, not the
// restricted photograph. Exercise the real generator in an isolated fixture.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const script = path.resolve(__dirname, "../scripts/build-civication-history-people-index.mts");

test("Civication projection retains ordinary photos but omits restricted portrait URLs", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hg-portrait-rights-"));
  try {
    const put = (file, value) => {
      const dest = path.join(root, file);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, JSON.stringify(value) + "\n");
    };
    const ordinary = { id: "ordinary", name: "Vanlig", category: "musikk", desc: "Beskrivelse", image: "ordinary.jpg", cardImage: "ordinary-card.jpg", imageMeta: { credit: "A" } };
    const adjacent = { id: "credit_person", name: "Kreditering", category: "musikk", desc: "Historie", placeId: "blaa", year: 1980, image: "original.jpg", cardImage: "card.jpg", imageMeta: { adjacentCredit: true, credit: "Photo: X / Wikimedia" }, legacyIds: ["old_credit"] };
    const watermark = { id: "full_person", name: "Vannmerket", category: "musikk", image: "full.jpg", cardImage: "padded.webp", imageMeta: { preserveFullImage: true } };
    put("data/people/manifest.json", { files: ["people/musikk.json"] });
    put("data/people/musikk.json", [ordinary, adjacent, watermark]);
    put("data/Civication/people_access_map.json", { people: [{ id: "artist", hg_categories: ["musikk"] }] });
    execFileSync(process.execPath, ["--experimental-strip-types", script], { cwd: root, stdio: "pipe" });
    const read = file => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
    const byId = Object.fromEntries(read("data/Civication/historyPeople_index.json").categories.musikk.map(p => [p.id, p]));
    assert.deepEqual(byId.ordinary, { id: ordinary.id, name: ordinary.name, category: ordinary.category, desc: ordinary.desc, image: ordinary.image, cardImage: ordinary.cardImage });
    assert.deepEqual(byId.credit_person, { id: adjacent.id, name: adjacent.name, category: adjacent.category, desc: adjacent.desc, placeId: adjacent.placeId, year: adjacent.year, legacyIds: adjacent.legacyIds });
    assert.deepEqual(byId.full_person, { id: watermark.id, name: watermark.name, category: watermark.category });
    assert.deepEqual(read("data/people/musikk.json"), [ordinary, adjacent, watermark], "generator must not mutate canonical People");
    execFileSync(process.execPath, ["--experimental-strip-types", script, "--check"], { cwd: root, stdio: "pipe" });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("role-model mail keeps the person but suppresses credit-required or uncroppable photos", async () => {
  const vm = require("node:vm");
  const rows = [
    { id: "credit", name: "Kreditering", category: "musikk", image: "private-original.jpg", cardImage: "private-card.jpg", imageMeta: { adjacentCredit: true } },
    { id: "watermark", name: "Vannmerket", category: "musikk", image: "full-original.jpg", cardImage: "padded.png", imageMeta: { preserveFullImage: true } },
    { id: "ordinary", name: "Vanlig", category: "musikk", image: "ordinary.jpg", cardImage: "ordinary-card.jpg" }
  ];
  const window = { document: { readyState: "complete", addEventListener() {} }, addEventListener() {},
    CivicationHistoryPeopleBridge: { load: async () => {}, getCollectedByCategory: () => rows } };
  const context = vm.createContext({ window, document: window.document, console, Date, Promise, Map, Set, Array, Object, String, Number, Math, JSON });
  const source = path.resolve(__dirname, "../js/Civication/systems/civicationRoleModelRuntime.js");
  vm.runInContext(fs.readFileSync(source, "utf8"), context);
  const model = { schema: "civication_role_model_v1", category: "musikk", role_id: "musikk_test", title: "Musiker" };
  const result = await window.CivicationRoleModelRuntime.decorateMail({ id: "rights_mail", subject: "Test" }, null, model);
  assert.deepEqual(JSON.parse(JSON.stringify(result.role_model_meta.history_people.map(p => [p.id, p.name, p.image]))), [
    ["credit", "Kreditering", null], ["watermark", "Vannmerket", null], ["ordinary", "Vanlig", "ordinary-card.jpg"]
  ]);
});

test("NextAction excludes any flagged photo in a persisted role mail without removing its person", () => {
  const vm = require("node:vm");
  const people = [
    { id: "credit", name: "Kreditering", image: "private-original.jpg", imageMeta: { adjacentCredit: true } },
    { id: "watermark", name: "Vannmerket", image: "full-original.jpg", imageMeta: { preserveFullImage: true } },
    { id: "ordinary", name: "Vanlig", image: "ordinary-card.jpg" }
  ];
  const window = { addEventListener() {}, CivicationMailEngine: { getInbox: () => [{ id: "test-mail", event: { id: "test-mail", role_model_meta: { history_people: people } } }] } };
  const context = vm.createContext({ window, console });
  const source = path.resolve(__dirname, "../js/Civication/ui/CivicationNextActionUI.js");
  vm.runInContext(fs.readFileSync(source, "utf8"), context);
  const result = window.CivicationNextActionUI.getRoleMailHistoryPeople("test-mail");
  assert.deepEqual(JSON.parse(JSON.stringify(result.map(p => [p.id, p.name, p.image]))), [
    ["credit", "Kreditering", null], ["watermark", "Vannmerket", null], ["ordinary", "Vanlig", "ordinary-card.jpg"]
  ]);
});

test("explicit source-linked role mail keeps evidence and suppresses only flagged portraits", async () => {
  const vm = require("node:vm");
  const role_scope = "kunst_kuratering_og_program";
  const category = "kunst";
  const rows = [
    { id: "credit", name: "Kreditering", category, image: "credit.jpg", imageMeta: { adjacentCredit: true } },
    { id: "ordinary", name: "Vanlig", category, image: "ordinary.jpg" }
  ];
  const registry = {
    schema: "civication_history_people_relevance_v1", version: 1, scope: [{ category, role_scope }],
    bindings: [{ category, role_scope, mail_id: "mail", task_domain: "review", place_id: "test_place", people_ref: "person_sender",
      review_status: "linked", people: rows.map(p => ({ person_id: p.id, reason: "Testkontekst", question: "Testspørsmål", case_ids: ["case_" + p.id] })) }],
    cases: rows.map(p => ({ id: "case_" + p.id, person_id: p.id, verified_claim: "Syntetisk testpåstand", application_limit: "Kun test", source_ids: ["source"] })),
    sources: [{ id: "source", title: "Testkilde", url: "https://example.test/source" }]
  };
  const window = { document: { readyState: "complete", addEventListener() {} }, addEventListener() {},
    CivicationHistoryPeopleBridge: { load: async () => {}, getPersonById: id => rows.find(p => p.id === id), getCollectedByIds: ids => rows.filter(p => ids.includes(p.id)) } };
  const fetch = async file => ({ ok: file === "data/Civication/historyPeople_relevance_v1.json", json: async () => registry });
  const context = vm.createContext({ window, document: window.document, console, fetch, Date, Promise, Map, Set, Array, Object, String, Number, Math, JSON });
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, "../js/Civication/systems/civicationRoleModelRuntime.js"), "utf8"), context);
  const model = { schema: "civication_role_model_v1", category, role_scope, role_id: "test", title: "Test" };
  const result = await window.CivicationRoleModelRuntime.decorateMail({ id: "mail", category, role_scope, task_domain: "review", place_id: "test_place", people_ref: "person_sender" }, null, model);
  assert.equal(result.role_model_meta.history_people_relevance.status, "linked");
  assert.deepEqual(JSON.parse(JSON.stringify(result.role_model_meta.history_people.map(p => [p.id, p.image, p.relevance.evidence[0].sources[0].url]))),
    [["credit", null, "https://example.test/source"], ["ordinary", "ordinary.jpg", "https://example.test/source"]]);
});
