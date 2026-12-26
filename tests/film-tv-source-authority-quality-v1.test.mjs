import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  AUTHORITY_CLASSES,
  buildFilmTvSourceAuthorityAudit,
  classifyFilmTvSourceAuthority
} from '../scripts/audit-film-tv-source-authority-quality-v1.mjs';

test('Film & TV source authority quality layer classifies all canonical source registrations', () => {
  const report = buildFilmTvSourceAuthorityAudit();

  assert.equal(report.summary.registered_chapter_count, 17);
  assert.equal(report.summary.source_registration_count, 418);
  assert.equal(report.summary.verified_claim_count, 663);
  assert.equal(report.summary.unknown_source_count, 0);
  assert.equal(report.source_registrations.length, 418);
  assert.ok(report.source_registrations.every((row) => AUTHORITY_CLASSES.includes(row.authority_class)));
  assert.ok(report.source_registrations.every((row) => /^https?:\/\//.test(row.url)));
  assert.ok(report.source_registrations.every((row) => row.source_location?.trim()));
});

test('Film & TV research-dependent claims have academic authority support', () => {
  const report = buildFilmTvSourceAuthorityAudit();

  assert.equal(report.summary.research_claim_gap_count, 0);
  assert.equal(report.summary.empirical_effect_gap_count, 0);
  assert.ok(report.summary.academic_requirement_claim_count > 0);
  assert.ok(report.summary.empirical_effect_requirement_claim_count > 0);
  assert.equal(report.gates.research_claims_have_academic_secondary_evidence, true);
  assert.equal(report.gates.empirical_effect_claims_have_peer_reviewed_evidence, true);
});

test('evidence-boundary claims are not misclassified as positive empirical-effect claims', () => {
  const report = buildFilmTvSourceAuthorityAudit();
  const byId = new Map(report.claim_authority_checks.map((row) => [row.claim_id, row]));

  for (const claimId of ['sp-nation-3', 'ir-coproduction-5', 'ir-platform-5', 'rp-children-4', 'spsi-myth-5']) {
    assert.equal(byId.get(claimId)?.requires_peer_reviewed, false, `${claimId} is an evidence boundary, not a positive effect claim`);
  }
  assert.equal(byId.get('ap-loss-3')?.requires_academic_secondary, false, 'reconstruction must not match the construct token');
});

test('Film & TV quality layer preserves canonical completion and maintenance terminal gate', () => {
  const report = buildFilmTvSourceAuthorityAudit();

  assert.equal(report.gates.canonical_completion_remains_closed, true);
  assert.equal(report.gates.no_completion_reopen_side_effect, true);
  assert.equal(report.summary.terminal_gate, 'maintenance_source_refresh_and_place_case_expansion');
});

test('authority classifier keeps peer review, law and archival authority distinct', () => {
  assert.equal(classifyFilmTvSourceAuthority({ type: 'peer-reviewed-experimental-research' }), 'peer_reviewed_scholarship');
  assert.equal(classifyFilmTvSourceAuthority({ type: 'eu-directive' }), 'law_regulation');
  assert.equal(classifyFilmTvSourceAuthority({ type: 'national-film-archive-catalogue' }), 'archive_institution');
  assert.equal(classifyFilmTvSourceAuthority({ type: 'professional-survey-methodology-standard' }), 'professional_secondary');
});

test('Twelve Angry Men source refresh is reflected in case, brief and rendered chapter prose', () => {
  const read = p => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
  const chapter = read('../data/fagverk/film_tv/serialitet-format-og-adaptasjon.json');
  const dir = '../data/fagverk/film_tv/serialitet-format-og-adaptasjon/';
  const brief = read(dir + 'brief.json');
  const ledger = read(dir + 'claims.json');
  const module = read(dir + '03-adaptasjon-og-univers.json');
  const claim = ledger.claims.find(row => row.id === 'ftv-sfa-pc-03');
  const caseRow = chapter.workCases.find(row => row.id === 'case-twelve-angry-men');
  const section = module.sections.find(row => row.id === 'ftv-sfa-adaptasjon-1');
  assert.equal(brief.sourceStrategy.externalSourceCount, ledger.sources.length);
  assert.equal(ledger.sources.length, 18);
  assert.deepEqual(caseRow.source_ids, ['ftvsfa17-criterion-twelve-angry-men', 'ftvsfa18-worldcat-twelve-angry-men']);
  assert.deepEqual(claim.source_ids, caseRow.source_ids);
  assert.deepEqual(section.paragraphClaimIds[2], [claim.id]);
  assert.match(claim.claim, /TV-drama.*1954.*sceneadaptasjon.*1955.*filmatisering.*1957/);
  assert.match(section.paragraphs[2], /TV-drama.*1954.*sceneadaptasjon.*1955.*filmatisering.*1957/);
  assert.ok(!section.paragraphs.some(p => p.includes('scenegrunnlag via')));
});
