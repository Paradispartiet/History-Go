import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ARTICLE_DIR = 'data/fagverk/religion/emneartikler';
const QUALITY_DIMENSIONS = [
  'correctness_evidence', 'coverage_completion', 'editorial_quality',
  'technical_integrity', 'safety_responsibility', 'maintainability_auditability'
];
const abs = (relative) => path.join(ROOT, relative);
const read = (relative) => JSON.parse(fs.readFileSync(abs(relative), 'utf8'));
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const wordCount = (value) => {
  if (typeof value === 'string') return value.trim() ? value.trim().split(/\s+/).length : 0;
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + wordCount(item), 0);
  if (value && typeof value === 'object') return Object.values(value).reduce((sum, item) => sum + wordCount(item), 0);
  return 0;
};
const editorialPayload = (article) => ({
  definition: article.definition,
  historical_or_systemic_background: article.historical_or_systemic_background,
  theories_researchers_and_findings: article.theories_researchers_and_findings,
  methods_and_limitations: article.methods_and_limitations,
  boundaries_and_disagreements: article.boundaries_and_disagreements,
  documented_cases_or_teaching_scenarios: article.documented_cases_or_teaching_scenarios,
  key_questions: article.key_questions,
  representation_guard: article.representation_guard
});

export function validateReligionAreaCurrentState({ areaId, reportPath }) {
  const readiness = read('data/fag/religion/religion_university_readiness_v1.json');
  const methods = read('data/fag/religion/methods_religion_canonical_v1.json');
  const registry = read('data/fag/religion/kilder_religion_canonical_v1.json');
  const requiredIds = readiness.required_topics_by_area?.[areaId];
  assert(Array.isArray(requiredIds) && requiredIds.length === 6 && new Set(requiredIds).size === 6, `${areaId}: krever seks unike canonicale emner`);
  const area = readiness.university_core_matrix.find((row) => row.area_id === areaId);
  assert(area?.current_status === 'complete', `${areaId}: området er ikke complete i readiness-matrisen`);

  const claimFile = (registry.source_documents || []).find((relative) => {
    if (!fs.existsSync(abs(relative))) return false;
    return read(relative).area_id === areaId;
  });
  assert(claimFile, `${areaId}: mangler claimdokument i kilderegisteret`);
  const claimDocument = read(claimFile);
  const sourceById = new Map((claimDocument.sources || []).map((row) => [row.id, row]));
  const claimById = new Map((claimDocument.claims || []).map((row) => [row.id, row]));
  assert(sourceById.size > 0 && claimById.size > 0, `${areaId}: tomt evidensgrunnlag`);
  assert([...sourceById.values()].every((source) => /^https:\/\//.test(source.url || '') && source.publisher && source.title), `${areaId}: kilde mangler URL eller metadata`);

  const canonicalMethods = new Map((methods.methods || []).map((method) => [method.method_id, method]));
  const usedClaims = new Set();
  const usedSources = new Set();
  const usedMethods = new Set();
  for (const topicId of requiredIds) {
    const article = read(`${ARTICLE_DIR}/${topicId}.json`);
    assert(article.schema === 'history_go_religion_topic_article_v1' && article.article_status === 'complete', `${topicId}: feil artikkelschema/status`);
    assert(article.subject_id === 'religion' && article.area_id === areaId && article.topic_id === topicId, `${topicId}: feil canonical identitet`);
    assert(wordCount(editorialPayload(article)) >= readiness.topic_article_contract.minimum_editorial_words_per_article, `${topicId}: artikkelen er for kort`);
    assert(article.source_ids?.length >= 3 && article.source_ids.every((id) => sourceById.has(id)), `${topicId}: uløst kildesett`);
    assert(article.claim_ids?.length >= 3 && article.claim_ids.every((id) => claimById.get(id)?.topic_id === topicId), `${topicId}: uløst claimsett`);
    article.source_ids.forEach((id) => usedSources.add(id));
    article.claim_ids.forEach((id) => usedClaims.add(id));
    assert(article.documented_cases_or_teaching_scenarios?.length >= 2, `${topicId}: mangler case/scenarioer`);
    assert(article.documented_cases_or_teaching_scenarios.every((item) => ['documented_method_case', 'analytical_teaching_scenario'].includes(item.case_status)), `${topicId}: ugyldig case_status`);
    assert(article.representation_guard?.length >= 180, `${topicId}: representation_guard er for kort`);
    assert(article.editorial_review?.status === 'approved' && Object.values(article.editorial_review.checks || {}).every(Boolean), `${topicId}: editorial review feiler`);
    assert(article.quality_review?.status === 'high_quality' && article.quality_review.total >= 27 && article.quality_review.critical_flags?.length === 0, `${topicId}: quality review feiler`);
    assert(QUALITY_DIMENSIONS.every((dimension) => article.quality_review.scores?.[dimension] >= 4), `${topicId}: kvalitetsdimensjon under 4/5`);
    for (const method of article.methods_and_limitations || []) {
      usedMethods.add(method.method_id);
      assert(readiness.required_method_ids.includes(method.method_id), `${topicId}: metode ligger utenfor universitetsmatrisen`);
      assert(canonicalMethods.get(method.method_id)?.university_matrix_status === 'materialized', `${topicId}: metode er ikke materialisert`);
      assert((method.application || '').length >= 80 && (method.limitations || '').length >= 70, `${topicId}: metodebeskrivelse mangler dybde`);
    }
  }
  assert(usedClaims.size === claimById.size, `${areaId}: ikke alle registrerte claims brukes`);
  assert(usedSources.size > 0 && usedMethods.size > 0, `${areaId}: mangler brukt kilde- eller metodegrunnlag`);
  const report = read(reportPath);
  assert(report.complete === true, `${reportPath}: milestone-rapport er ikke complete`);
  assert(report.coverage?.materializedArticleCount === 6, `${reportPath}: milestone-rapport mangler 6/6 artikler`);
  return { report };
}

const FINAL_AREA_REPORT_SUFFIXES = Object.freeze({
  theory_method: 'theory-method',
  history_comparison: 'history-comparison',
  west_asian_abrahamic: 'abrahamic-traditions',
  south_asian_religions: 'south-asian',
  east_asian_religions: 'east-asian',
  indigenous_sami: 'indigenous-sami',
  ritual_materiality_space: 'ritual-materiality-space',
  texts_myths_authority: 'texts-myths-authority',
  society_politics_law: 'society-politics-law',
  lived_identity_migration: 'lived-identity-migration',
  secular_new_media: 'secular-new-media',
  nature_science_ethics: 'nature-science-ethics'
});

export function assertReligionFinalRuntimeActivationGate(completion, actual) {
  const allowed = ['js/fagverk-subject-model.js'];
  assert(actual.length === allowed.length && [...actual].sort().every((p,i)=>p===allowed[i]), `Ugodkjente Religion runtime-peker(e): ${actual.join(', ')}`);
  assert(completion?.schema === 'history_go_religion_university_completion_v1' &&
    completion.subject_id === 'religion' && completion.status === 'complete' &&
    completion.complete_ready === true && completion.university_area_count === 12 &&
    completion.canonical_topic_count === 72 && completion.standalone_article_count === 72 &&
    completion.required_method_count === 18 && completion.registered_claim_count === 432 &&
    completion.registered_source_count === 235 &&
    completion.readiness_matrix === 'data/fag/religion/religion_university_readiness_v1.json' &&
    completion.concept_registry === 'data/fag/religion/begreper_religion_canonical_v1.json',
    'Religion kan ikke kobles før sluttporten 72/72');
}

export function validateReligionFinalRuntimeActivation(currentRuntimeReferences) {
  const actual = [...currentRuntimeReferences].sort();
  if (!actual.length) return {runtimeReferences:actual,activation:'not_connected'};
  const completion=read('data/fag/religion/religion_university_completion_v1.json');
  assertReligionFinalRuntimeActivationGate(completion,actual);
  const readiness=read(completion.readiness_matrix), concepts=read(completion.concept_registry), registry=read('data/fag/religion/kilder_religion_canonical_v1.json');
  const areas=Object.keys(readiness.required_topics_by_area), topics=areas.flatMap(id=>readiness.required_topics_by_area[id]);
  const completedAreas=readiness.production_progress.completed_area_ids, materializedTopics=readiness.production_progress.materialized_topic_ids;
  assert(areas.length===12 && topics.length===72 && new Set(topics).size===72 &&
    concepts.status==='complete' && concepts.concept_count===72 &&
    completedAreas.length===12 && areas.every(id=>completedAreas.includes(id)) &&
    materializedTopics.length===72 && topics.every(id=>materializedTopics.includes(id)) &&
    readiness.required_method_ids.length===18,'Religion sluttmatrise ugyldig');
  for(const areaId of areas){
    const suffix=FINAL_AREA_REPORT_SUFFIXES[areaId];
    assert(Object.hasOwn(FINAL_AREA_REPORT_SUFFIXES,areaId),'Ukjent Religion sluttområde');
    validateReligionAreaCurrentState({areaId,reportPath:`reports/fagverk/religion-${suffix}-articles-v1-audit.json`});
  }
  const docs=registry.source_documents.map(read),claimCount=docs.reduce((n,d)=>n+d.claims.length,0),sourceCount=docs.reduce((n,d)=>n+d.sources.length,0);
  assert(docs.length===12 && new Set(docs.map(d=>d.area_id)).size===12 && claimCount===432 && sourceCount===235,'Religion sluttkilderegister avviker');
  const claimIds=new Set();
  for(const doc of docs){
    const sources = new Set(doc.sources.map(s=>s.id));
    const claims = new Map(doc.claims.map(c=>[c.id,c]));
    for(const c of doc.claims){
      assert(!claimIds.has(c.id) && sources.size===doc.sources.length && c.source_ids.length>0 && c.source_ids.every(id=>sources.has(id)),`${c.id}: ugyldig kilde eller duplisert claim`);
      claimIds.add(c.id);
    }
    for(const topic of readiness.required_topics_by_area[doc.area_id]){
      const a=read(`${ARTICLE_DIR}/${topic}.json`);
      const expectedClaims=a.claim_ids, expectedSources=a.source_ids;
      assert(expectedClaims.every(id=>claims.get(id)?.topic_id===topic) && expectedSources.every(id=>sources.has(id)),`${topic}: ukjent artikkelgrunnlag`);
      for(const row of [...a.theories_researchers_and_findings,...a.documented_cases_or_teaching_scenarios]){
        assert(row.claim_ids.every(id=>expectedClaims.includes(id)) && row.source_ids.every(id=>expectedSources.includes(id)),`${topic}: uløst avsnittskilde`);
      }
    }
  }
  return {runtimeReferences:actual,activation:'final_completion_verified',areas:areas.length,articles:topics.length,claims:claimCount,sourceRecords:sourceCount};
}
