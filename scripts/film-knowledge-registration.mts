import { isDeepStrictEqual } from 'node:util';

type Row = Record<string, any>;
type RegistryRows = {units: Row[]; concepts: Row[]; terms: Row[]};

export function mergeFilmRegistration(
  base: RegistryRows,
  supplemental: RegistryRows,
  candidate: Row,
  normalize: (value: unknown) => string,
  expectedCounts = {units: 13, concepts: 13, terms: 13},
) {
  if (candidate.schema !== 'history_go_film_knowledge_registration_candidate_v1'
    || candidate.activation !== 'none'
    || candidate.units.length !== expectedCounts.units || candidate.concepts.length !== expectedCounts.concepts || candidate.terms.length !== expectedCounts.terms) {
    throw new Error('Invalid Film Knowledge registration candidate');
  }

  function append(kind: keyof RegistryRows, idKey: string, normalizedKey: string) {
    const existing = new Map<string, Row>();
    const supplements = new Set<string>();
    for (const row of [...base[kind], ...supplemental[kind]]) {
      const id = row[idKey];
      if (!id || existing.has(id)) throw new Error(`Duplicate ${kind} identity: ${id}`);
      existing.set(id, row);
    }
    for (const row of supplemental[kind]) supplements.add(row[idKey]);

    const keys = new Map<string, string>();
    for (const [id, row] of existing) keys.set(normalize(row[normalizedKey]), id);
    const additions: Row[] = [];
    const candidateIds = new Set<string>();
    for (const row of candidate[kind]) {
      const id = row[idKey];
      const key = normalize(row[normalizedKey]);
      if (row.subject_id !== 'film_tv' || !id || !key || candidateIds.has(id)) {
        throw new Error(`Invalid Film Knowledge ${kind} identity: ${id}`);
      }
      candidateIds.add(id);
      const old = existing.get(id);
      if (old) {
        if (supplements.has(id) || !isDeepStrictEqual(old, row)) {
          throw new Error(`Film Knowledge ${kind} identity conflict: ${id}`);
        }
      } else {
        if (keys.has(key)) throw new Error(`Film Knowledge ${kind} content conflict: ${id}`);
        keys.set(key, id);
        additions.push(row);
      }
    }
    const rows = additions.length
      ? [...base[kind], ...additions].sort((a, b) => a[idKey].localeCompare(b[idKey], 'en'))
      : base[kind];
    return {rows, added: additions.length};
  }

  const units = append('units', 'knowledge_unit_id', 'canonical_claim');
  const concepts = append('concepts', 'concept_id', 'label');
  const terms = append('terms', 'term_id', 'label');
  const conceptIds = new Set([...concepts.rows, ...supplemental.concepts].map(row => row.concept_id));
  const termIds = new Set([...terms.rows, ...supplemental.terms].map(row => row.term_id));
  for (const unit of candidate.units) {
    if (Object.hasOwn(unit, 'quiz_refs') || unit.delivery_surfaces.includes('quiz')
      || unit.concept_ids.some((id: string) => !conceptIds.has(id))
      || unit.term_ids.some((id: string) => !termIds.has(id))) {
      throw new Error(`Invalid Film Knowledge delivery or reference: ${unit.knowledge_unit_id}`);
    }
  }
  return {
    registrations: {units: units.added, concepts: concepts.added, terms: terms.added},
    registries: {units: units.rows, concepts: concepts.rows, terms: terms.rows},
  };
}
