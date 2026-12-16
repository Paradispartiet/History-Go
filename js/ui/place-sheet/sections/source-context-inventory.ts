// Pure source inventory for the canonical PlaceCard popup.
// Do not remove existing inline sources until the integrated popup passes parity.
type RecordLike = Record<string, unknown>;
export type ContextSource = { label: string; url: string; detail: string };
export type ContextSourceGroup = { kind: "story" | "chronology" | "article" | "relation"; id: string; title: string; sources: ContextSource[] };

const text = (v: unknown): string => typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
const records = (v: unknown): RecordLike[] => Array.isArray(v) ? v.filter((r): r is RecordLike => !!r && typeof r === "object" && !Array.isArray(r)) : [];
function safeUrl(value: unknown): string {
  const raw = text(value);
  if (!/^https?:\/\//i.test(raw)) return "";
  try {
    const url = new URL(raw);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
export function collectContextSources(value: unknown): ContextSource[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: ContextSource[] = [];
  for (const source of value) {
    const row = source && typeof source === "object" && !Array.isArray(source) ? source as RecordLike : {};
    const raw = text(source);
    const url = safeUrl(row.url || row.href || raw);
    const label = text(row.title || row.label || row.author || row.name || row.url || row.href) || raw || url;
    if (!label && !url) continue;
    const detail = [...new Set([text(row.author), text(row.publisher), text(row.year || row.date), text(row.note)].filter(v => v && v !== label))].join(" · ");
    const key = JSON.stringify([label, url, detail]);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({label:label || url, url, detail});
  }
  return result;
}

export function collectPlaceContextSourceGroups(placeId: string, stories: unknown, articles: unknown): ContextSourceGroup[] {
  const groups: ContextSourceGroup[] = [];
  records(stories).forEach((story, index) => {
    const sources = collectContextSources(story.sources);
    if (!sources.length) return;
    groups.push({kind:"story", id:text(story.id) || "story-" + index, title:text(story.title) || "Fortelling", sources});
  });
  const chronology = new Map<string, ContextSourceGroup>();
  records(articles).forEach(article => {
    const owner = text(article.place_id || article.place);
    if (owner && owner !== placeId) return;
    const articleSources = collectContextSources(article.sources);
    if (articleSources.length) groups.push({kind:"article",id:text(article.id) || "article-" + groups.length,title:text(article.title || article.name || article.label) || "Artikkel",sources:articleSources});
    records(article.chronology).forEach(row => {
      const period = text(row.year || row.date || row.period);
      const title = text(row.title || row.text || row.event);
      const sources = collectContextSources(row.sources);
      if (!sources.length) return;
      const key = JSON.stringify([period,title]);
      let group = chronology.get(key);
      if (!group) {
        group = {kind:"chronology",id:key,title:[period,title].filter(Boolean).join(" – ") || "Kronologi",sources:[]};
        chronology.set(key,group);
      }
      const seen = new Set(group.sources.map(source => JSON.stringify(source)));
      sources.forEach(source => {
        const identity = JSON.stringify(source);
        if (!seen.has(identity)) {
          group!.sources.push(source);
          seen.add(identity);
        }
      });
    });
  });
  return [...groups,...chronology.values()];
}

export function collectRelationSourceGroups(relations: unknown): ContextSourceGroup[] {
  const groups: ContextSourceGroup[] = [];
  records(relations).forEach((relation, index) => {
    const singular = relation.sourceUrl || relation.source_url || relation.url || relation.source || relation.src;
    const candidates = [...(Array.isArray(relation.sources) ? relation.sources : []), ...(singular ? [singular] : [])];
    const sources = collectContextSources(candidates);
    if (!sources.length) return;
    const title = text(relation.label || relation.title || relation.name)
      || [text(relation.fromId || relation.from_id), text(relation.toId || relation.to_id || relation.personId || relation.person_id || relation.placeId || relation.place_id)].filter(Boolean).join(" ↔ ")
      || "Relasjon";
    const kind = text(relation.type || relation.rel || relation.kind);
    groups.push({kind:"relation",id:text(relation.id) || "relation-" + index,title:[title,kind].filter(Boolean).join(" – "),sources});
  });
  return groups;
}
