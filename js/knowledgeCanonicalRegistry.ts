// Resolve canonical ownership by exact ID. Quiz categories describe encounters.
type Row = Record<string, any>;
type Root = typeof globalThis & Record<string, any>;

const MANIFEST = "data/knowledge/knowledge_manifest.json";
const links = ["emne_ids", "concept_ids", "term_ids", "story_ids"];
const string = (value: unknown): string => String(value ?? "").trim();
const list = (value: unknown): string[] => Array.isArray(value) ? value.map(string).filter(Boolean) : [];

export function mergeDeliveryContexts(...groups: unknown[]): Row[] {
  const rows = new Map<string, Row>();
  for (const group of groups) {
    for (const row of Array.isArray(group) ? group : []) {
      if (!row || typeof row !== "object") continue;
      rows.set(JSON.stringify(row), row);
    }
  }
  return Array.from(rows.values());
}

function deliveryContext(record: Row): Row {
  return {
    subject_id: string(record.subject_id || record.fagkart_category_id),
    target_id: string(record.target_id || record.source?.target_id),
    set_id: string(record.set_id || record.source?.quiz_id),
    question_id: string(record.source_question_id || record.source?.question_id),
    text: string(record.text),
    emne_ids: list(record.emne_ids),
    concept_ids: list(record.concept_ids),
    term_ids: list(record.term_ids),
    story_ids: list(record.story_ids)
  };
}

export function createCanonicalKnowledgeRegistry(root: Root) {
  let units = new Map<string, Row>();
  let conflicts = new Set<string>();
  let status = "pending";
  let pending: Promise<Row> | null = null;

  function canLoad(): boolean {
    return typeof root.fetch === "function" && !!(root.document?.baseURI || root.location?.href);
  }

  async function load(): Promise<Row> {
    if (pending) return pending;
    if (status === "ready") return { status, units: units.size, conflicts: conflicts.size };
    if (!canLoad()) return { status };
    pending = (async () => {
      try {
        const manifestUrl = new URL(MANIFEST, root.document?.baseURI || root.location.href);
        const fetchJson = async (url: URL): Promise<Row> => {
          const response = await root.fetch(url.toString(), { cache: "default" });
          if (!response.ok) throw new Error(`Canonical Knowledge HTTP ${response.status}`);
          return response.json();
        };
        const manifest = await fetchJson(manifestUrl);
        const runtime = manifest.runtime || {};
        const paths = new Set<string>([
          runtime.canonicalRegistries?.knowledge_units,
          ...Object.values(runtime.subjectCanonicalRegistries || {}).map((row: Row) => row.knowledge_units)
        ].filter((path): path is string => typeof path === "string" && !!path));
        if (!paths.size) throw new Error("Canonical Knowledge manifest has no unit registries");
        const registries = await Promise.all(Array.from(paths, (path) => fetchJson(new URL(path, manifestUrl))));
        const next = new Map<string, Row>();
        const invalid = new Set<string>();
        for (const registry of registries) {
          if (!Array.isArray(registry.units)) throw new Error("Canonical Knowledge registry has no units array");
          for (const unit of registry.units) {
            const id = typeof unit?.knowledge_unit_id === "string" ? unit.knowledge_unit_id : "";
            if (!id) throw new Error("Canonical Knowledge unit has no ID");
            const row: Row = {
              knowledge_unit_id: id,
              subject_id: typeof unit.subject_id === "string" ? unit.subject_id : "",
              canonical_claim: typeof unit.canonical_claim === "string" ? unit.canonical_claim : "",
              sources: Array.isArray(unit.sources) ? unit.sources : []
            };
            for (const field of links) row[field] = Array.isArray(unit[field]) ? unit[field].slice() : [];
            if (!row.subject_id.trim() || row.subject_id !== row.subject_id.trim() || !row.canonical_claim.trim() ||
                links.some((field) => unit[field] != null && (!Array.isArray(unit[field]) ||
                  unit[field].some((id: unknown) => typeof id !== "string" || !id.trim() || id !== id.trim())))) {
              invalid.add(id);
              continue;
            }
            const previous = next.get(id);
            if (previous && JSON.stringify(previous) !== JSON.stringify(row)) invalid.add(id);
            else next.set(id, row);
          }
        }
        // Publish atomically: a missing registry must not look like a verified global lookup.
        units = next;
        conflicts = invalid;
        status = "ready";
        return { status, units: units.size, conflicts: conflicts.size };
      } catch {
        status = "unavailable";
        return { status };
      } finally {
        pending = null;
      }
    })();
    return pending;
  }

  function resolve(record: Row): Row {
    const id = record.knowledge_unit_id || record.unit_id;
    if (typeof id !== "string") return record;
    if (!id.startsWith("ku_")) return record;
    const unit = units.get(id);
    if (!unit && record.canonical_id_origin === "legacy_generated") return record;
    const resolution = status !== "ready" ? status : conflicts.has(id) ? "conflict" : unit ? "resolved" : "not_found";
    const previous = record.canonical_resolution;
    const previouslyResolved = previous?.knowledge_unit_id === id &&
      (previous.status === "resolved" || previous.previously_resolved === true);
    const contexts = Array.isArray(record.delivery_contexts) && record.delivery_contexts.length
      ? record.delivery_contexts : [deliveryContext(record)];
    const next: Row = {
      ...record,
      delivery_contexts: contexts,
      canonical_resolution: { status: resolution, knowledge_unit_id: id, ...(previouslyResolved ? { previously_resolved: true } : {}) }
    };
    if (resolution !== "resolved") {
      next.link_status = string(record.link_status).startsWith("legacy_") ? record.link_status : "canonical_unresolved";
      return next;
    }
    next.subject_id = unit!.subject_id;
    next.fagkart_category_id = unit!.subject_id;
    next.text = unit!.canonical_claim;
    next.canonical_sources = unit!.sources;
    for (const field of links) next[field] = unit![field].slice();
    next.link_status = "canonical_registry";
    return next;
  }

  return { load, resolve, canLoad };
}
