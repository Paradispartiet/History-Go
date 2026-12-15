const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const ID = "ku_naeringsliv_oslo_byleksikon_beskrive_5542499a39";
const UNIT = JSON.parse(fs.readFileSync(path.join(ROOT, "data/knowledge/knowledge_units.generated.json"))).units.find((row) => row.knowledge_unit_id === ID);

function loadApi({ extraUnits = [], conflict = false, unavailable = false, unavailableSubject = false, realRegistries = false } = {}) {
  const values = new Map();
  const requests = [];
  global.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key)
  };
  global.location = { href: "https://history.test/index.html" };
  delete global.document;
  global.addEventListener = () => {};
  global.PLACES = [];
  global.PEOPLE = [];
  global.DataHub = {
    loadFagManifest: async () => ({ naeringsliv: {}, historie: {} }),
    loadEmner: async (subject) => subject === "naeringsliv" ? [{ emne_id: UNIT.emne_ids[0], title: "Infrastruktur" }] : [{ emne_id: "em_his_local", title: "Lokalt emne" }]
  };
  let failing = unavailable;
  global.fetch = async (url) => {
    const file = new URL(url).pathname.slice(1);
    requests.push(file);
    if (failing || (unavailableSubject && file.includes("subjects/test"))) return { ok: false, status: 503 };
    let data;
    if (realRegistries) data = JSON.parse(fs.readFileSync(path.join(ROOT, file), "utf8"));
    else if (file.endsWith("knowledge_manifest.json")) data = { runtime: {
      canonicalRegistries: { knowledge_units: "knowledge_units.generated.json" },
      subjectCanonicalRegistries: { test: { knowledge_units: "subjects/test/units.json" } }
    } };
    else if (file.includes("subjects/test")) data = { units: conflict ? [{ ...UNIT, subject_id: "historie" }] : extraUnits };
    else data = { units: [UNIT] };
    return { ok: true, json: async () => data };
  };
  delete global.__HG_KNOWLEDGE_V2_CAPTURE_INSTALLED__;
  const runtime = require.resolve("../dist/web/knowledgeV2.js");
  delete require.cache[runtime];
  require(runtime);
  return { api: global.HGKnowledgeV2, requests, recover: () => { failing = false; }, fail: () => { failing = true; }, reload: () => {
    delete require.cache[runtime];
    delete global.__HG_KNOWLEDGE_V2_CAPTURE_INSTALLED__;
    require(runtime);
    return global.HGKnowledgeV2;
  } };
}

function question(id = "history_q", unitId = ID) {
  return { id, quiz_id: id, primary_knowledge_unit_id: unitId, knowledge_unit_ids: [unitId], knowledge: UNIT.canonical_claim,
    question: "Når åpnet Hovedbanen?", answer: "1854", emne_id: "em_his_local", concept_ids: ["co_his_local"] };
}

function bundle(api, subject, target, questions = [question()], correct = false) {
  return api.quizMemory.buildQuizKnowledgeBundle({ targetId: target, categoryId: subject, setId: "set_1", questions,
    result: { answers: questions.map((q) => ({ question_id: q.id, correct })) } });
}

test("leser alle manifestdeklarerte registre og deler cache mellom samtidige oppslag", async () => {
  const { api, requests } = loadApi({ realRegistries: true });
  assert.deepEqual(requests, []);
  const result = await Promise.all([api.refreshCanonicalKnowledge(), api.refreshCanonicalKnowledge()]);
  assert.equal(result[0].status, "ready");
  assert.equal(result[0].units, 12680);
  assert.equal(result[0].conflicts, 0);
  assert.equal(requests.length, 7);
  await api.refreshCanonicalKnowledge();
  assert.equal(requests.length, 7);
});

for (const order of [["naeringsliv", "historie"], ["historie", "naeringsliv"]]) {
  test(`bevarer canonical fag og lenker ved rekkefølgen ${order.join(" → ")}`, async () => {
    const { api } = loadApi();
    await api.refreshCanonicalKnowledge();
    for (const subject of order) {
      const target = subject === "historie" ? "bankall_gard" : "lodalen";
      const built = bundle(api, subject, target);
      assert.equal(built.subject_id, subject);
      const unit = built.knowledge_units[0];
      assert.equal(unit.subject_id, "naeringsliv");
      assert.equal(unit.text, UNIT.canonical_claim);
      assert.deepEqual(unit.emne_ids, UNIT.emne_ids);
      assert.deepEqual(unit.concept_ids, UNIT.concept_ids);
      assert.deepEqual(unit.canonical_sources, UNIT.sources);
      assert.equal(unit.delivery_contexts[0].subject_id, subject);
      assert.deepEqual(unit.delivery_contexts[0].emne_ids, ["em_his_local"]);
      api.quizMemory.saveBundle(built);
    }
    const first = await api.buildProfile();
    const second = await api.buildProfile();
    assert.equal(first.subjects.historie.knowledge_count, 0);
    assert.ok(first.subjects.naeringsliv.entries.length > 0);
    assert.equal(first.subjects.naeringsliv.entries.length, 1);
    assert.equal(first.quiz_memory.summary.knowledge_unit_count, 1);
    assert.equal(first.quiz_memory.summary.encounter_count, 2);
    assert.equal(first.subjects.naeringsliv.entries[0].delivery_contexts.length, 2);
    assert.deepEqual(second.subjects.naeringsliv.entries, first.subjects.naeringsliv.entries);
    for (const entry of api.getEntries()) {
      assert.equal(entry.knowledge_unit_id, ID);
      assert.equal(entry.subject_id, "naeringsliv");
      assert.equal(entry.fagkart_category_id, "naeringsliv");
      assert.deepEqual(entry.emne_ids, UNIT.emne_ids);
      assert.deepEqual(entry.concept_ids, UNIT.concept_ids);
    }
    const saved = api.quizMemory.readMemory();
    assert.equal(Object.keys(saved.bundles).length, 2);
    assert.deepEqual(saved.indexes.by_subject.naeringsliv.slice().sort(), ["bankall_gard::set_1", "lodalen::set_1"]);
    assert.deepEqual(saved.indexes.by_delivery_subject.historie, ["bankall_gard::set_1"]);
    assert.equal(api.quizMemory.reviewCount(saved.bundles["bankall_gard::set_1"]), 1);
  });
}

test("to spørsmål om samme enhet beholder separate vurderinger og målrettet repetisjon", async () => {
  const { api } = loadApi();
  await api.refreshCanonicalKnowledge();
  const questions = [question("q_right"), question("q_wrong")];
  const built = bundle(api, "historie", "bankall_gard", questions);
  built.knowledge_units[0].assessment = { correct: true, state: "mastered" };
  api.quizMemory.saveBundle(built);
  const before = api.quizMemory.readMemory().bundles[built.bundle_id];
  assert.equal(before.knowledge_units.length, 2);
  assert.deepEqual(api.quizMemory.reviewQuestionIds(before), ["q_wrong"]);
  const evidence = api.getEntries()[0].memory_evidence_by_question;
  assert.equal(evidence["bankall_gard::set_1::q_right"].correct, true);
  assert.equal(evidence["bankall_gard::set_1::q_wrong"].correct, false);
  assert.equal(api.quizMemory.memorySummary().knowledge_unit_count, 1);
  assert.equal(api.quizMemory.memorySummary().encounter_count, 2);
  const reviewed = bundle(api, "historie", "bankall_gard", [questions[1]], true);
  const after = api.quizMemory.applyReviewBundle(built.bundle_id, reviewed);
  assert.equal(after.knowledge_units.length, 2);
  assert.equal(after.knowledge_units[0].review, undefined);
  assert.equal(after.knowledge_units[1].review.attempt_count, 1);
  assert.equal(api.quizMemory.reviewCount(after), 0);
  assert.equal(api.getEntries()[0].memory_evidence_by_question["bankall_gard::set_1::q_wrong"].correct, true);
});

test("manglende ID forblir uavklart uten å utlede fag fra ID-prefikset", async () => {
  const { api } = loadApi();
  await api.refreshCanonicalKnowledge();
  const built = bundle(api, "historie", "bankall_gard", [question("missing", "ku_naeringsliv_missing")]);
  const row = built.knowledge_units[0];
  assert.equal(row.canonical_resolution.status, "not_found");
  assert.equal(row.link_status, "canonical_unresolved");
  assert.equal(row.subject_id, "historie");
  assert.equal(row.delivery_contexts[0].subject_id, "historie");
  api.quizMemory.saveBundle(built);
  const profile = await api.buildProfile();
  assert.equal(profile.subjects.historie.unresolved_count, 1);
  assert.equal(api.getContractHealth().unresolved_canonical, 1);
  assert.equal(api.getContractHealth().ok, false);
});

test("motstridende metadata for samme ID godkjennes ikke", async () => {
  const { api } = loadApi({ conflict: true });
  const health = await api.refreshCanonicalKnowledge();
  assert.equal(health.conflicts, 1);
  const row = bundle(api, "historie", "bankall_gard").knowledge_units[0];
  assert.equal(row.canonical_resolution.status, "conflict");
  assert.equal(row.link_status, "canonical_unresolved");
});

test("utilgjengelig register bevarer innholdet og kan prøves på nytt", async () => {
  const { api, recover } = loadApi({ unavailable: true });
  assert.equal((await api.refreshCanonicalKnowledge()).status, "unavailable");
  const built = bundle(api, "historie", "bankall_gard");
  api.quizMemory.saveBundle(built);
  assert.equal(built.knowledge_units[0].canonical_resolution.status, "unavailable");
  assert.equal(built.knowledge_units[0].text, UNIT.canonical_claim);
  recover();
  assert.equal((await api.refreshCanonicalKnowledge()).status, "ready");
  const saved = api.quizMemory.readMemory().bundles[built.bundle_id];
  assert.equal(saved.knowledge_units[0].subject_id, "naeringsliv");
  assert.equal(saved.knowledge_units[0].canonical_resolution.status, "resolved");
});

test("en registrert påstand med flere setninger beholder én ID og eksakt ordlyd", async () => {
  const canonical = { ...UNIT, knowledge_unit_id: "ku_multisentence", canonical_claim: "Dette er første setning. Dette er andre setning." };
  const { api } = loadApi({ extraUnits: [canonical] });
  await api.refreshCanonicalKnowledge();
  const q = { ...question("multi", canonical.knowledge_unit_id), knowledge: canonical.canonical_claim };
  const built = bundle(api, "historie", "bankall_gard", [q]);
  assert.equal(built.knowledge_units.length, 1);
  assert.equal(built.knowledge_units[0].text, canonical.canonical_claim);
  api.quizMemory.saveBundle(built);
  await api.buildProfile();
  assert.equal(api.getEntries().length, 1);
  assert.equal(api.getEntries()[0].text, canonical.canonical_claim);
  api.captureQuizKnowledgeClaims({ ...q, categoryId: "historie" });
  await api.refreshCanonicalKnowledge();
  assert.equal(api.getEntries().length, 1);
  assert.equal(api.getEntries()[0].text, canonical.canonical_claim);
});

test("direkte capture får kanonisk fag uten å miste quizens emnekontekst", async () => {
  const { api } = loadApi();
  await api.refreshCanonicalKnowledge();
  const [entry] = api.captureQuizKnowledgeClaims({ ...question(), categoryId: "historie", placeId: "bankall_gard" });
  assert.equal(entry.subject_id, "naeringsliv");
  assert.deepEqual(entry.emne_ids, UNIT.emne_ids);
  assert.equal(entry.delivery_contexts[0].subject_id, "historie");
  assert.deepEqual(entry.delivery_contexts[0].emne_ids, ["em_his_local"]);
  await api.refreshCanonicalKnowledge();
});

test("omlasting uten registertilgang deler ikke tidligere verifiserte enheter eller mister kontekst", async () => {
  const canonical = { ...UNIT, knowledge_unit_id: "ku_reload", canonical_claim: "Dette er første setning. Dette er andre setning." };
  const loaded = loadApi({ extraUnits: [canonical] });
  await loaded.api.refreshCanonicalKnowledge();
  const built = bundle(loaded.api, "historie", "bankall_gard", [{ ...question("reload", canonical.knowledge_unit_id), knowledge: canonical.canonical_claim }]);
  loaded.api.quizMemory.saveBundle(built);
  loaded.fail();
  const reloaded = loaded.reload();
  assert.equal((await reloaded.refreshCanonicalKnowledge()).status, "unavailable");
  const saved = reloaded.quizMemory.readMemory().bundles[built.bundle_id];
  assert.equal(saved.knowledge_units.length, 1);
  assert.equal(saved.knowledge_units[0].text, canonical.canonical_claim);
  assert.equal(saved.knowledge_units[0].subject_id, "naeringsliv");
  assert.equal(saved.knowledge_units[0].delivery_contexts[0].subject_id, "historie");
  assert.equal(reloaded.getEntries().length, 1);
  assert.equal(reloaded.getEntries()[0].canonical_resolution.status, "unavailable");
  reloaded.captureQuizKnowledgeClaims({ ...question("offline_new", canonical.knowledge_unit_id), knowledge: "Dette er en lokal forklaring fra et nytt quizmøte.", categoryId: "historie", placeId: "annet_sted" });
  await reloaded.refreshCanonicalKnowledge();
  assert.equal(reloaded.getEntries().length, 1);
  assert.equal(reloaded.getEntries()[0].subject_id, "naeringsliv");
  assert.equal(reloaded.getEntries()[0].text, canonical.canonical_claim);
  assert.equal(reloaded.getEntries()[0].delivery_contexts.length, 2);
  loaded.recover();
  await reloaded.refreshCanonicalKnowledge();
  assert.equal(reloaded.getEntries()[0].canonical_resolution.status, "resolved");
  assert.equal(reloaded.getEntries().length, 1);
});

test("et manglende fagregister gir ikke delvis kanonisk godkjenning", async () => {
  const { api } = loadApi({ unavailableSubject: true });
  assert.equal((await api.refreshCanonicalKnowledge()).status, "unavailable");
  const row = bundle(api, "historie", "bankall_gard").knowledge_units[0];
  assert.equal(row.canonical_resolution.status, "unavailable");
  assert.equal(row.subject_id, "historie");
});

test("ugyldig metadata for en ID står som konflikt uten å normaliseres", async () => {
  const invalid = { ...UNIT, knowledge_unit_id: "ku_invalid_metadata", emne_ids: [12] };
  const { api } = loadApi({ extraUnits: [invalid] });
  assert.equal((await api.refreshCanonicalKnowledge()).conflicts, 1);
  assert.equal(bundle(api, "historie", "bankall_gard", [question("invalid", invalid.knowledge_unit_id)]).knowledge_units[0].canonical_resolution.status, "conflict");
});

test("ett spørsmål med to registrerte enheter gir én repetisjonsoppgave", async () => {
  const second = { ...UNIT, knowledge_unit_id: "ku_second_case", canonical_claim: "Dette er en annen selvstendig påstand i testeksempelet." };
  const { api } = loadApi({ extraUnits: [second] });
  await api.refreshCanonicalKnowledge();
  const q = { ...question("two_units"), knowledge_unit_ids: [ID, second.knowledge_unit_id], knowledge: `${UNIT.canonical_claim} ${second.canonical_claim}` };
  const built = bundle(api, "historie", "bankall_gard", [q]);
  assert.equal(built.knowledge_units.length, 2);
  assert.equal(api.quizMemory.reviewCount(built), 1);
  assert.deepEqual(api.quizMemory.reviewQuestionIds(built), ["two_units"]);
  api.quizMemory.saveBundle(built);
  assert.equal(api.quizMemory.memorySummary().knowledge_unit_count, 2);
  assert.equal(api.quizMemory.memorySummary().review_count, 1);
  const entries = api.captureQuizKnowledgeClaims({ ...q, categoryId: "historie" });
  assert.deepEqual(entries.map((row) => row.knowledge_unit_id), [ID, second.knowledge_unit_id]);
  await api.refreshCanonicalKnowledge();
});

test("spørsmåls-ID legges ikke til som en ekstra kanonisk Knowledge-ID", async () => {
  const { api } = loadApi();
  await api.refreshCanonicalKnowledge();
  const built = bundle(api, "historie", "bankall_gard", [question("ku_question_identifier")]);
  assert.equal(built.knowledge_units.length, 1);
  assert.deepEqual(built.knowledge_units[0].knowledge_unit_ids, [ID]);
  assert.equal(built.knowledge_units[0].source_question_id, "ku_question_identifier");
});

test("alle eksisterende 12 680 enheter beholder eksakt tekst, fag og lenker gjennom quizminnebyggeren", async () => {
  const { api } = loadApi({ realRegistries: true });
  await api.refreshCanonicalKnowledge();
  const base = path.join(ROOT, "data/knowledge");
  const manifest = JSON.parse(fs.readFileSync(path.join(base, "knowledge_manifest.json")));
  const files = [manifest.runtime.canonicalRegistries.knowledge_units, ...Object.values(manifest.runtime.subjectCanonicalRegistries).map((row) => row.knowledge_units)];
  const units = files.flatMap((file) => JSON.parse(fs.readFileSync(path.join(base, file))).units);
  const built = api.quizMemory.buildQuizKnowledgeBundle({ targetId: "registry_probe", categoryId: "historie", setId: "registry_probe", questions: units.map((unit, index) => ({
    id: `probe_${index}`, primary_knowledge_unit_id: unit.knowledge_unit_id, knowledge_unit_ids: [unit.knowledge_unit_id], knowledge: unit.canonical_claim
  })) });
  assert.equal(built.knowledge_units.length, 12680);
  for (let index = 0; index < units.length; index++) {
    const actual = built.knowledge_units[index];
    const expected = units[index];
    assert.equal(actual.knowledge_unit_id, expected.knowledge_unit_id);
    assert.equal(actual.text, expected.canonical_claim);
    assert.equal(actual.subject_id, expected.subject_id);
    for (const field of ["emne_ids", "concept_ids", "term_ids", "story_ids"]) assert.deepEqual(actual[field], expected[field] || []);
    assert.equal(actual.delivery_contexts[0].subject_id, "historie");
  }
});
