const test = require("node:test");
const assert = require("node:assert/strict");

function loadApi() {
  const storage = new Map();
  global.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key)
  };
  global.addEventListener = () => {};
  global.PLACES = [];
  global.PEOPLE = [];
  global.DataHub = { loadEmner: async () => [], loadFagManifest: async () => ({ historie: {} }) };
  delete global.__HG_KNOWLEDGE_V2_CAPTURE_INSTALLED__;
  const runtime = require.resolve("../dist/web/knowledgeV2.js");
  delete require.cache[runtime];
  require(runtime);
  return global.HGKnowledgeV2;
}

for (const month of ["januar", "februar", "mars", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "desember"]) {
  test(`bevarer ordinaldato med ${month} og deler neste setning`, () => {
    const api = loadApi();
    const claim = `Anlegget åpnet 1. ${month} 1854.`;
    assert.deepEqual(api.claimCore.splitClaims(`${claim} Det fikk stor betydning for transporten.`), [claim, "Det fikk stor betydning for transporten."]);
    assert.deepEqual(api.claimCore.extractQuizClaims({ knowledge: claim, question: "Når åpnet anlegget?", answer: "1854" }), [claim]);
  });
}

test("bevarer dag 31, store månedsnavn og hardt mellomrom uten å svelge reelle setningsgrenser", () => {
  const api = loadApi();
  const claim = "Anlegget åpnet 31.\u00a0Desember 1854.";
  assert.deepEqual(api.claimCore.splitClaims(claim), ["Anlegget åpnet 31. Desember 1854."]);
  assert.deepEqual(api.claimCore.splitClaims("Dette skjedde i 1854. September ble en travel måned."), ["Dette skjedde i 1854.", "September ble en travel måned."]);
  assert.deepEqual(api.claimCore.splitClaims("Dette var alternativ 1. Marsjen startet utenfor."), ["Dette var alternativ 1.", "Marsjen startet utenfor."]);
  assert.deepEqual(api.claimCore.splitClaims("Første påstand; Neste påstand."), ["Første påstand", "Neste påstand."]);
});

test("Hovedbanens kanoniske dato og ID overlever capture, lagring, profil og repetisjon", async () => {
  const api = loadApi();
  const id = "ku_naeringsliv_oslo_byleksikon_beskrive_5542499a39";
  const claim = "Oslo byleksikon beskriver at Norges første jernbanestrekning mellom Christiania og Eidsvoll åpnet 1. september 1854.";
  const question = { id: "bankall_date", primary_knowledge_unit_id: id, knowledge_unit_ids: [id], knowledge: claim, question: "Når åpnet Hovedbanen?", answer: "1854" };
  const input = { targetId: "bankall_gard", categoryId: "historie", setId: "date_regression", questions: [question], result: { answers: [{ question_id: question.id, correct: false }] } };
  const direct = api.captureQuizKnowledgeClaims({ ...question, categoryId: "historie", placeId: "bankall_gard" });
  assert.equal(direct.length, 1);
  assert.equal(direct[0].text, claim);
  assert.equal(direct[0].knowledge_unit_id, id);
  const bundle = api.quizMemory.buildQuizKnowledgeBundle(input);
  api.quizMemory.saveBundle(bundle);
  const saved = api.quizMemory.readMemory().bundles[bundle.bundle_id];
  assert.equal(saved.knowledge_units.length, 1);
  assert.equal(saved.knowledge_units[0].text, claim);
  assert.equal(saved.knowledge_units[0].knowledge_unit_id, id);
  assert.equal(api.quizMemory.reviewCount(saved), 1);
  const profile = await api.buildProfile({ subjectId: "historie" });
  assert.equal(profile.subjects.historie.entries.length, 1);
  assert.equal(profile.subjects.historie.entries[0].text, claim);
  const reviewed = api.quizMemory.buildQuizKnowledgeBundle({ ...input, result: { answers: [{ question_id: question.id, correct: true }] } });
  api.quizMemory.applyReviewBundle(bundle.bundle_id, reviewed);
  const after = api.quizMemory.readMemory().bundles[bundle.bundle_id];
  assert.equal(after.knowledge_units[0].text, claim);
  assert.equal(after.knowledge_units[0].knowledge_unit_id, id);
  assert.equal(api.quizMemory.reviewCount(after), 0);
});
