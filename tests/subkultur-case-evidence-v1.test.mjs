import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auditSubkulturCaseEvidence, buildSubkulturCaseEvidenceReport } from '../scripts/audit-subkultur-case-evidence-v1.mjs';

test('caseprofilen lukker alle femti kandidater med førtito validerte og åtte eksplisitte avvisninger', () => {
  const report = auditSubkulturCaseEvidence();
  assert.equal(report.totals.profile_candidates, 50);
  assert.equal(report.totals.eligible_cases, 42);
  assert.equal(report.totals.validated_cases, 42);
  assert.equal(report.totals.rejected_cases, 8);
  assert.equal(report.totals.remaining_candidates, 0);
  assert.equal(report.status, 'CASE_VALIDATION_COMPLETE');
});

test('hver validert case har miljønær og uavhengig inspectable kilde', () => {
  const report = buildSubkulturCaseEvidenceReport();
  assert.equal(report.totals.case_sources, 97);
  assert.equal(report.totals.environment_near_sources, 46);
  assert.equal(report.totals.independent_control_sources, 51);
  const byPlace = new Map(report.cases.map((entry) => [entry.place_id, entry]));
  assert.equal(byPlace.get('lisbon_anjos70').sources, 3);
  assert.equal(byPlace.get('lisbon_anjos70').environment_near_sources, 2);
  assert.equal(byPlace.get('lisbon_anjos70').independent_control_sources, 1);
  const anjosReport = JSON.parse(fs.readFileSync(new URL('../data/places/subkultur-production/lisbon_anjos70.json', import.meta.url), 'utf8'));
  const anjosHistory = anjosReport.sources.find((source) => source.id === 'source_lisbon_anjos70_history');
  assert.equal(anjosHistory.url, 'https://anjos70.org/sobre');
  assert.equal(anjosHistory.perspective, 'milieu');
  assert.equal(anjosHistory.verifiedAt, '2026-12-31');
  assert.match(anjosReport.presentFunction.statement, /2022–2025.*Arroios i 2026/);
  assert.match(anjosReport.presentFunction.historicalRelationship, /ikke et nytt fysisk anker/);

  assert.equal(byPlace.get('lisbon_crew_hassan').sources, 5);
  assert.equal(byPlace.get('lisbon_crew_hassan').independent_control_sources, 4);
  assert.equal(byPlace.get('lisbon_desterro').sources, 3);
  assert.equal(byPlace.get('lisbon_desterro').independent_control_sources, 2);
  assert.equal(byPlace.get('lisbon_bairro_alto').sources, 4);
  assert.equal(byPlace.get('lisbon_bairro_alto').environment_near_sources, 1);
  assert.equal(byPlace.get('lisbon_bairro_alto').independent_control_sources, 3);
  const bairroReport = JSON.parse(fs.readFileSync(new URL('../data/places/subkultur-production/lisbon_bairro_alto.json', import.meta.url), 'utf8'));
  assert.equal(bairroReport.sources.find((source) => source.id === 'source_lisbon_bairro_alto_fragil').perspective, 'participant');
  assert.equal(bairroReport.sources.find((source) => source.id === 'source_lisbon_bairro_alto_milieu').perspective, 'secondary');
  assert.equal(bairroReport.sources.find((source) => source.id === 'source_lisbon_bairro_alto_milieu').temporalCoverage, 'historical');
  assert.match(bairroReport.presentFunction.statement, /2024/);
  assert.equal(bairroReport.subcultureCases[0].spaceAndPower.conflictOrNegotiation.status, 'documented');
  assert.equal(byPlace.get('lisbon_fabrica_braco_de_prata').sources, 4);
  assert.equal(byPlace.get('lisbon_fabrica_braco_de_prata').environment_near_sources, 2);
  assert.equal(byPlace.get('lisbon_fabrica_braco_de_prata').independent_control_sources, 2);
  const fbpReport = JSON.parse(fs.readFileSync(new URL('../data/places/subkultur-production/lisbon_fabrica_braco_de_prata.json', import.meta.url), 'utf8'));
  assert.equal(fbpReport.sources.find((source) => source.id.endsWith('_assembly')).perspective, 'authority');
  assert.equal(fbpReport.sources.find((source) => source.id.endsWith('_anniversary')).perspective, 'participant');
  assert.match(fbpReport.subculturalIdentity.placeObjectDistinction, /Administrasjonsbygningen/);
  assert.equal(fbpReport.subcultureCases[0].spaceAndPower.conflictOrNegotiation.status, 'documented');
  assert.ok(report.cases.every((entry) => entry.sources >= 2));
  assert.ok(report.cases.every((entry) => entry.environment_near_sources >= 1));
  assert.ok(report.cases.every((entry) => entry.independent_control_sources >= 1));
});

test('tjenestenære kilder teller som miljønære uten å feilmerkes som deltakerstemmer', () => {
  const sources = JSON.parse(fs.readFileSync(new URL('../data/fag/subkultur/case_sources_subkultur_canonical_v1.json', import.meta.url), 'utf8')).sources;
  const supportSources = sources.filter((source) => source.perspective === 'support_service');
  assert.equal(supportSources.length, 4);
  assert.ok(supportSources.every((source) => source.source_type === 'service_provider'));
  assert.ok(supportSources.every((source) => !['participant', 'milieu'].includes(source.perspective)));
});

test('alle fem casekrav og etikkporten er eksplisitt bestått', () => {
  const report = buildSubkulturCaseEvidenceReport();
  assert.ok(report.cases.every((entry) => entry.requirements_passed === 5));
  assert.ok(report.cases.every((entry) => entry.ethics_status === 'PASS'));
  assert.deepEqual(report.integrity.failures, []);
});

test('avviste grensecases har ikke-sirkulær og etterprøvbar beslutningsproveniens', () => {
  const evidence = JSON.parse(fs.readFileSync(new URL('../data/fag/subkultur/case_evidence_subkultur_canonical_v1.json', import.meta.url), 'utf8'));
  const adjudications = JSON.parse(fs.readFileSync(new URL('../data/fag/subkultur/case_rejection_adjudications_subkultur_v1.json', import.meta.url), 'utf8'));
  const adjudicationByCase = new Map(adjudications.adjudications.map((entry) => [entry.case_id, entry]));
  const newRejections = evidence.nonqualifying_cases.filter((entry) => entry.decision_source === 'data/fag/subkultur/case_rejection_adjudications_subkultur_v1.json');
  assert.equal(newRejections.length, 6);
  assert.ok(evidence.nonqualifying_cases.every((entry) => entry.decision_source !== 'data/fag/subkultur/case_evidence_subkultur_canonical_v1.json'));
  assert.ok(newRejections.every((entry) => adjudicationByCase.get(entry.case_id)?.reason === entry.reason));
  assert.ok(newRejections.every((entry) => adjudicationByCase.get(entry.case_id)?.failed_case_requirements.length >= 1));
});

test('Slottsparkens dokumenterte Nisseberg-konflikt materialiseres som dokumentert', () => {
  const report = JSON.parse(fs.readFileSync(new URL('../data/places/subkultur-production/slottsparken.json', import.meta.url), 'utf8'));
  const conflict = report.subcultureCases[0].spaceAndPower.conflictOrNegotiation;
  assert.equal(conflict.status, 'documented');
  assert.match(conflict.statement, /Nisseberget|politiinngrep/u);
  assert.equal(conflict.rationale, undefined);
});

test('komplett casekildeport består etter ferdig runtime-materialisering', () => {
  const report = buildSubkulturCaseEvidenceReport();
  assert.deepEqual(report.status_guard, {
    navigation_status: 'materialized',
    assessment_status: 'audited',
    editorial_status: 'complete',
    next_gate: 'maintenance_and_source_refresh'
  });
  assert.equal(report.next_gate, 'quiz_knowledge_audit');
});
