import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const mime = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css" };
const server = http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  const file = path.resolve(root, "." + pathname);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { response.writeHead(404); response.end("not found"); return; }
  response.setHeader("content-type", mime[path.extname(file)] || "application/octet-stream"); response.end(fs.readFileSync(file));
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const base = "http://127.0.0.1:" + port;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const setData = { targetId: "e2e_place", categoryId: "by", sets: [{ set_id: "set_1", title: "E2E-sett", questions: [
  { quiz_id: "q1", targetId: "e2e_place", categoryId: "by", question: "Når åpnet E2E-stedet?", options: ["2020", "2010"], answer: "2020", knowledge: "E2E-stedet åpnet i 2020.", emne_id: "em_by_e2e", core_concepts: ["byrom"], term_ids: ["åpningsår"] },
  { quiz_id: "q2", targetId: "e2e_place", categoryId: "by", question: "Hvem tegnet E2E-stedet?", options: ["Arkitekt A", "Arkitekt B"], answer: "Arkitekt A", knowledge: "Arkitekt A tegnet E2E-stedet.", emne_id: "em_by_e2e", core_concepts: ["arkitektur"] }
] }] };
await page.route("**/data/quiz/manifest.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ files: [], sets: [{ targetId: "e2e_place", file: "tests/fixtures/e2e-set.json", set_id: "set_1", order: 1 }] }) }));
await page.route("**/tests/fixtures/e2e-set.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(setData) }));
await page.goto(base + "/tests/fixtures/knowledge-e2e.html");
await page.click("#startQuiz");
await page.getByRole("button", { name: "2020", exact: true }).click();
await page.waitForFunction(() => document.querySelector("#quizQuestion")?.textContent?.includes("Hvem tegnet"));
await page.getByRole("button", { name: "Arkitekt B", exact: true }).click();
await page.waitForSelector("#quizSummaryKnowledge");
const stored = await page.evaluate(() => ({ memory: JSON.parse(localStorage.getItem("hg_knowledge_memory_v1")), entries: JSON.parse(localStorage.getItem("hg_knowledge_entries_v2")) }));
const bundle = stored.memory.bundles["e2e_place::set_1"];
assert.equal(bundle.knowledge_units.length, 2);
assert.equal(bundle.knowledge_units.filter((unit) => unit.assessment.state === "mastered").length, 1);
assert.equal(bundle.knowledge_units.filter((unit) => unit.assessment.state === "needs_review").length, 1);
assert.equal(stored.entries.length, 2);
assert.equal(stored.entries.some((entry) => entry.text.includes("Når åpnet")), false);
await page.click("#quizSummaryKnowledge");
await page.waitForSelector("#quizKnowledgeMemoryModal");
assert.match(await page.textContent("#quizKnowledgeMemoryModal"), /E2E-stedet åpnet i 2020/);
await page.waitForSelector("#quizKnowledgeMemoryReview");
await page.click("#quizKnowledgeMemoryReview");
await page.waitForFunction(() => document.querySelector("#quizQuestion")?.textContent?.includes("Hvem tegnet"));
assert.match(await page.textContent("#quizProgress"), /1\/1/);
await page.getByRole("button", { name: "Arkitekt A", exact: true }).click();
await page.waitForSelector("#quizSummaryModal");
await page.waitForFunction(() => {
  const memory = JSON.parse(localStorage.getItem("hg_knowledge_memory_v1"));
  return memory.bundles["e2e_place::set_1"].knowledge_units.every((unit) => unit.assessment.state === "mastered");
});
const reviewed = await page.evaluate(() => JSON.parse(localStorage.getItem("hg_knowledge_memory_v1")).bundles["e2e_place::set_1"]);
assert.equal(reviewed.knowledge_units.length, 2);
assert.equal(reviewed.knowledge_units.filter((unit) => unit.assessment.state === "needs_review").length, 0);
assert.equal(reviewed.review.attempt_count, 1);
await page.reload();
await page.waitForFunction(() => window.hgKnowledgeProfileV2?.subjects?.by?.emner?.length > 0);
const profile = await page.evaluate(() => window.hgKnowledgeProfileV2);
assert.equal(profile.subjects.by.emners, undefined);
assert.equal(profile.subjects.by.emner.find((emne) => emne.emne_id === "em_by_e2e").knowledge_count, 2);
assert.match(await page.textContent("#knowledgeContent"), /Arkitekt A tegnet E2E-stedet/);
assert.equal(profile.quiz_memory.summary.review_count, 0);
assert.equal((await page.textContent("#knowledgeMemoryOverview")).includes("Gjenta feil"), false);

await page.evaluate(() => {
  const entries = JSON.parse(localStorage.getItem("hg_knowledge_entries_v2") || "[]");
  entries.push({
    schema: "history_go_knowledge_entry_v2",
    version: 2,
    id: "ku_sprak_e2e_vending",
    knowledge_unit_id: "ku_sprak_e2e_vending",
    subject_id: "by",
    fagkart_category_id: "by",
    emne_ids: [],
    concept_ids: [],
    term_ids: ["term_by_sprak_e2e_vending"],
    story_ids: [],
    concepts: [],
    terms: ["itte"],
    tags: ["språkleksikon", "expression"],
    kind: "language",
    collection_kind: "language",
    dimension: "expression",
    topic: "Språk på E2E-sted",
    text: "«Itte» brukes som en lokal form for «ikke» i denne testoppføringen.",
    source: {
      type: "language_lexicon",
      quiz_id: null,
      target_id: "e2e_place",
      place_id: "e2e_place",
      person_id: null,
      source_file: "data/leksikon/sprak/places/e2e_place.json",
      unit_id: "e2e_vending"
    },
    link_status: "language_source_bound_unresolved"
  });
  localStorage.setItem("hg_knowledge_entries_v2", JSON.stringify(entries));
});

await page.goto(base + "/tests/fixtures/knowledge-e2e.html?collection=language");
await page.waitForFunction(() => document.querySelector("#knowledgeLoading")?.hidden === true);
const languageProfile = await page.evaluate(() => window.hgKnowledgeProfileV2);
const languageNav = await page.textContent("#knowledgeSubjectNav");
const languageContent = await page.textContent("#knowledgeContent");
assert.equal(languageProfile.subjects.sprak, undefined);
assert.equal(languageProfile.subjects.by.knowledge_count, 3);
assert.match(languageNav, /Språk\s*1/);
assert.match(languageContent, /Språksamlingen din/);
assert.match(languageContent, /e2e place/i);
assert.match(languageContent, /«Itte» brukes som en lokal form for «ikke»/);
assert.match(languageContent, /Uttrykk/);
assert.match(languageContent, /Språk · e2e place/);
assert.match(languageContent, /e2e/);
assert.equal(await page.getAttribute('#knowledgeSubjectNav a[href="knowledge.html?collection=language"]', "href"), "knowledge.html?collection=language");

// Real registry ownership must survive a quiz in a different subject and a reload.
const canonicalUnit = JSON.parse(fs.readFileSync(path.join(root, "data/knowledge/knowledge_units.generated.json"), "utf8")).units.find((unit) => unit.knowledge_unit_id === "ku_naeringsliv_oslo_byleksikon_beskrive_5542499a39");
await page.goto(base + "/tests/fixtures/knowledge-e2e.html");
const reused = await page.evaluate(async (unit) => {
  const api = window.HGKnowledgeV2;
  const health = await api.refreshCanonicalKnowledge();
  for (const [subject, target, correct] of [["naeringsliv", "lodalen", true], ["historie", "bankall_gard", false]]) {
    const question = { quiz_id: `${target}_reuse`, primary_knowledge_unit_id: unit.knowledge_unit_id, knowledge_unit_ids: [unit.knowledge_unit_id],
      knowledge: unit.canonical_claim, question: "Når åpnet Hovedbanen?", answer: "1854", emne_id: "em_his_local" };
    api.quizMemory.saveBundle(api.quizMemory.buildQuizKnowledgeBundle({ categoryId: subject, targetId: target, setId: "reuse", questions: [question],
      result: { answers: [{ question_id: question.quiz_id, correct }] } }));
  }
  return { health, profile: await api.buildProfile() };
}, canonicalUnit);
assert.equal(reused.health.status, "ready");
assert.equal(reused.health.units, 12680);
assert.equal(reused.profile.subjects.naeringsliv.entries.filter((entry) => entry.knowledge_unit_id === canonicalUnit.knowledge_unit_id).length, 1);
await page.goto(base + "/tests/fixtures/knowledge-e2e.html?subject=naeringsliv");
await page.waitForFunction(() => window.hgKnowledgeProfileV2?.subjects?.naeringsliv?.entries?.some((entry) => entry.canonical_resolution?.status === "resolved"));
const restored = await page.evaluate(() => ({ profile: window.hgKnowledgeProfileV2, memory: window.HGKnowledgeV2.quizMemory.readMemory() }));
const entry = restored.profile.subjects.naeringsliv.entries.find((row) => row.knowledge_unit_id === canonicalUnit.knowledge_unit_id);
assert.equal(entry.text, canonicalUnit.canonical_claim);
assert.deepEqual(entry.emne_ids, canonicalUnit.emne_ids);
assert.deepEqual(entry.canonical_sources, canonicalUnit.sources);
assert.equal(entry.delivery_contexts.length, 2);
assert.equal(entry.memory_evidence_by_question["lodalen::reuse::lodalen_reuse"].correct, true);
assert.equal(entry.memory_evidence_by_question["bankall_gard::reuse::bankall_gard_reuse"].correct, false);
assert.equal(restored.memory.bundles["bankall_gard::reuse"].subject_id, "historie");
assert.equal(restored.memory.bundles["bankall_gard::reuse"].knowledge_units[0].subject_id, "naeringsliv");
assert.equal(restored.memory.bundles["bankall_gard::reuse"].knowledge_units[0].assessment.state, "needs_review");
assert.equal(restored.memory.bundles["lodalen::reuse"].knowledge_units[0].assessment.state, "mastered");
assert.equal(restored.profile.quiz_memory.summary.encounter_count - restored.profile.quiz_memory.summary.knowledge_unit_count, 1);
assert.match(await page.textContent("#knowledgeContent"), /1\. september 1854/);
assert.equal(await page.locator('[data-knowledge-bundle="bankall_gard::reuse"]').count(), 1);
await page.click('[data-knowledge-bundle="bankall_gard::reuse"]');
await page.waitForSelector("#quizKnowledgeMemoryModal");
assert.match(await page.textContent("#quizKnowledgeMemoryModal"), /1\. september 1854/);
assert.match(await page.textContent("#quizKnowledgeMemoryModal"), /Til repetisjon/);

// Exercise the asynchronous quiz-completion path with an initially empty cache.
await page.evaluate(() => localStorage.clear());
await page.goto(base + "/tests/fixtures/knowledge-e2e.html");
const bankallSet = { targetId: "bankall_gard", categoryId: "historie", sets: [{ set_id: "reuse", title: "Hovedbanen", questions: [{
  quiz_id: "bankall_gard_reuse", placeId: "bankall_gard", targetId: "bankall_gard", categoryId: "historie",
  primary_knowledge_unit_id: canonicalUnit.knowledge_unit_id, knowledge_unit_ids: [canonicalUnit.knowledge_unit_id],
  question: "Når åpnet Hovedbanen?", options: ["1854", "1905"], answer: "1854", knowledge: canonicalUnit.canonical_claim, emne_id: "em_his_local"
}] }] };
await page.route("**/data/quiz/manifest.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ files: [], sets: [{ targetId: "bankall_gard", file: "tests/fixtures/bankall-canonical.json", set_id: "reuse", order: 1 }] }) }));
await page.route("**/tests/fixtures/bankall-canonical.json", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify(bankallSet) }));
await page.evaluate(() => {
  window.PLACES.push({ id: "bankall_gard", name: "Bånkall gård" });
  window.QuizEngine.start("bankall_gard");
});
await page.getByRole("button", { name: "1905", exact: true }).click();
await page.waitForSelector("#quizSummaryKnowledge");
const completed = await page.evaluate(() => ({ memory: window.HGKnowledgeV2.quizMemory.readMemory(), entries: window.HGKnowledgeV2.getEntries() }));
const capturedUnit = completed.memory.bundles["bankall_gard::reuse"].knowledge_units[0];
assert.equal(capturedUnit.subject_id, "naeringsliv");
assert.equal(capturedUnit.text, canonicalUnit.canonical_claim);
assert.equal(capturedUnit.assessment.correct, false);
assert.equal(capturedUnit.canonical_resolution.status, "resolved");
assert.equal(completed.entries.length, 1);
assert.deepEqual(completed.entries[0].emne_ids, canonicalUnit.emne_ids);

await browser.close(); server.close();
console.log("knowledge browser e2e ok");
