import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { auditHistorySemanticHookAlignment } from '../tools/audit-historie-semantic-hook-alignment.mjs';
import { auditHistorySourceAuthority } from '../tools/audit-historie-source-authority.mjs';
import { auditHistoryCompletion } from '../tools/audit-historie-completion.mjs';

const readJson = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));

test('Historie semantic hook alignment is canonical and curated blueprints are reconciled', () => {
  const result = auditHistorySemanticHookAlignment();
  assert.equal(result.status, 'PASS');
  assert.equal(result.canonical_emners, 230);
  assert.equal(result.unique_primary_semantic_keys, 230);
  assert.equal(result.canonical_hook_mismatches, 0);
  assert.equal(result.curated_editorial_hook_mismatches, 0);
  assert.ok(result.active_curated_blueprint_rows > 0);
  assert.equal(result.curated_editorial_coverage, 60);
  assert.equal(result.canonical_identity_preserved, true);
  assert.equal(result.editorial_layer_separate_from_ownership, true);
});

test('Historie source authority and evidence are completion-grade', () => {
  const result = auditHistorySourceAuthority();
  assert.equal(result.status, 'PASS');
  assert.equal(result.editorial_profiles_with_academic_secondary, 18);
  assert.equal(result.theory_evidence_ready, 230);
  assert.ok(result.fulltext_claims_traced >= 150);
  assert.equal(result.canonical_sources_used_in_fulltext, result.sources_with_concrete_location);
});

test('Historie holistic completion contract remains closed and terminal', () => {
  const result = auditHistoryCompletion();
  assert.equal(result.status, 'PASS');
  assert.equal(result.canonical_domains, 23);
  assert.equal(result.registered_chapters, 23);
  assert.equal(result.uniquely_owned_emner, 230);
  assert.equal(result.covered_periods, 9);
  assert.equal(result.unresolved_identity_blockers, 0);
  assert.equal(result.generated_chapters, 18);
  assert.equal(result.hand_built_chapters, 5);
  assert.equal(result.semantic_sections_locked_to_primary_hook, 180);

  const status = readJson('data/fagverk/subject_status.json').subjects.find((row) => row.id === 'historie');
  assert.equal(status.editorialStatus, 'complete');
  assert.equal(status.nextGate, 'maintenance_source_refresh_and_place_case_expansion');

  const gapReport = readJson('reports/fagverk/historie-completion-gap-report.json');
  assert.equal(gapReport.status, 'resolved_completion_gaps');
  assert.deepEqual(gapReport.open_blockers, []);
});


test("Reviewed archive/state/migration analytical lenses match exact canonical titles without altering compatibility keys",()=>{
  const expected=[["em_his_kildekritikk_arkiv_spor", "Kildekritikk, arkiv og spor", "his_kildekritikk", "his_kildekritikk", "Kildekritikk, opphav og formål"], ["em_his_spor_materialitet", "Spor og materialitet", "his_spor_materialitet", "his_spor_materialitet", "Materielle spor og sted som kilde"], ["em_his_ruiner_rester_ombruk", "Ruiner, rester og ombruk", "his_arkiv_makt_orden", "his_spor_materialitet", "Materielle spor og sted som kilde"], ["em_his_arkiv_og_dokumentasjon", "Arkiv og dokumentasjon", "his_taushet_fravaer", "his_arkiv_makt_orden", "Arkiv, klassifikasjon og makt"], ["em_his_kilder_taushet_blindsoner", "Kilder, taushet og blindsoner", "his_dokument_autentisitet", "his_taushet_fravaer", "Taushet, fravær og blindsoner"], ["em_his_taushet_og_manglende_kilder", "Taushet og manglende kilder", "his_skrift_lesning", "his_taushet_fravaer", "Taushet, fravær og blindsoner"], ["em_his_dokument_autentisitet", "Dokumentform og autentisitet", "his_serielle_kilder", "his_dokument_autentisitet", "Dokumentform og autentisitet"], ["em_his_skrift_hand_lesning", "Historisk skrift og håndlesning", "his_visuelle_kilder", "his_skrift_lesning", "Skrift, hånd og lesbarhet"], ["em_his_serielle_kilder_kvantifisering", "Serielle kilder og kvantifisering", "his_muntlige_kilder", "his_serielle_kilder", "Serielle kilder og historiske mønstre"], ["em_his_visuelle_kilder_fotografi", "Visuelle kilder og fotografi", "his_digitale_kilder", "his_visuelle_kilder", "Bilder, fotografi og visuelle kilder"], ["em_his_stat_institusjoner", "Stat og institusjoner", "his_institusjonsbygging_funksjon", "his_institusjonsbygging_funksjon", "Institusjonsbygging, mandat og funksjon"], ["em_his_embetsstat_forvaltning", "Embetsstat og forvaltning", "his_embetsverk_byrakrati", "his_embetsverk_byrakrati", "Embetsverk, kontor og byråkrati"], ["em_his_styring_krise_kontinuitet", "Styring, krise og kontinuitet", "his_beslutningskjede_kompetanse", "his_krise_unntak_kontinuitet", "Krise, unntak og institusjonell kontinuitet"], ["em_his_rett_politi_fengsel", "Rett, domstol og rettsstat", "his_statlig_kapasitet_ressurser", "his_lov_domstol_rettsstat", "Lov, domstol og rettsstat"], ["em_his_kontroll_overvakning", "Kontroll og overvåkning", "his_rettigheter_borgerskap_forvaltning", "his_register_overvakning_disiplin", "Register, overvåkning og disiplin"], ["em_his_rettsoppgjor", "Rettsoppgjør", "his_lov_domstol_rettsstat", "his_rettsoppgjor_legitimitet_minne", "Rettsoppgjør, legitimitet og minne"], ["em_his_beslutningskjeder_kompetanse_ansvar", "Beslutningskjeder, kompetanse og ansvar", "his_politi_fengsel_straff", "his_beslutningskjede_kompetanse", "Beslutningskjede, kompetanse og ansvar"], ["em_his_statlig_kapasitet_skatt_infrastruktur", "Statlig kapasitet, skatt og infrastruktur", "his_register_overvakning_disiplin", "his_statlig_kapasitet_ressurser", "Statlig kapasitet, ressurser og gjennomføring"], ["em_his_rettigheter_borgerskap_forvaltning", "Rettigheter, medborgerskap og forvaltning", "his_krise_unntak_kontinuitet", "his_rettigheter_borgerskap_forvaltning", "Rettigheter, medborgerskap og forvaltning"], ["em_his_politi_straff_institusjonshverdag", "Politi, straff og institusjonshverdag", "his_rettsoppgjor_legitimitet_minne", "his_politi_fengsel_straff", "Politi, fengsel og strafferegime"], ["em_his_migrasjon_mangfold", "Migrasjon, mobilitet og mangfold", "his_migrasjonsdrivere_flyttestrommer", "his_migrasjonsdrivere_flyttestrommer", "Migrasjonsdrivere og flyttestrømmer"], ["em_his_minoritetshistorie", "Minoritetspolitikk og minoritetshistorie", "his_ankomst_bosetting_bolig", "his_minoritetspolitikk_kategorisering_registrering", "Minoritetspolitikk, kategorisering og registrering"], ["em_his_tilhorighet_ekskludering", "Tilhørighet, identitet og ekskludering", "his_arbeid_nettverk_naring", "his_tilhorighet_identitet_minne", "Tilhørighet, identitet og minne"], ["em_his_ankomst_bosetting_bolig", "Ankomst, bosetting og bolig", "his_statsborgerskap_status_rettigheter", "his_ankomst_bosetting_bolig", "Ankomst, bosetting og bolig"], ["em_his_arbeid_nettverk_naring", "Arbeid, nettverk og migrasjon", "his_minoritetspolitikk_kategorisering_registrering", "his_arbeid_nettverk_naring", "Arbeid, nettverk og næringsliv"], ["em_his_statsborgerskap_status_rettigheter", "Statsborgerskap, status og rettigheter", "his_sprak_religion_institusjoner", "his_statsborgerskap_status_rettigheter", "Statsborgerskap, juridisk status og rettigheter"], ["em_his_sprak_religion_institusjoner", "Språk, religion og minoritetsinstitusjoner", "his_familie_transnasjonale_band", "his_sprak_religion_institusjoner", "Språk, religion og minoritetsinstitusjoner"], ["em_his_familie_transnasjonale_band", "Familie og transnasjonale bånd", "his_diskriminering_rasisme_ekskludering", "his_familie_transnasjonale_band", "Familie, livsløp og transnasjonale bånd"], ["em_his_diskriminering_rasisme_ekskludering", "Diskriminering, rasisme og ekskludering", "his_organisering_motstand_offentlighet", "his_diskriminering_rasisme_ekskludering", "Diskriminering, rasisme og ekskludering"], ["em_his_organisering_motstand_offentlighet", "Organisering, motstand og offentlighet", "his_tilhorighet_identitet_minne", "his_organisering_motstand_offentlighet", "Organisering, motstand og offentlighet"]];
  const r=readJson("data/fag/historie/editorial_theory_overrides_historie_v1.json");
  const e=readJson("data/fag/historie/emner_historie_canonical_v4_5.json");
  const h=readJson("data/fag/historie/fagkart_historie_canonical_v4_5.json").categories.flatMap(c=>c.topic_hooks);
  const t=readJson("data/fag/historie/theory_objects_historie_canonical_v5_5.json");
  for(const [id,title,compat,ed,label] of expected){
    const x=e.find(v=>v.emne_id===id),o=r.overrides.find(v=>v.emne_id===id);
    assert.equal(x.title,title);assert.deepEqual(x.primary_theory_hooks,[compat]);assert.equal(o.current_title,title);assert.equal(o.editorial_primary_hook_id,ed);assert.equal(h.find(v=>v.id===ed).title,label);assert.equal(t.find(v=>v.source_hook_id===ed).label,label);
  }
  assert.equal(expected.length,30);
});
