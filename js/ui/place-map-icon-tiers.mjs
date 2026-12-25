/* Presentation policy only. The approved place-art registry stays authoritative;
 * this independent, optional layer classifies exact variants and supplies shared
 * standard icons for explicitly typed places. No category/name guessing. */
const REGISTRY_URL = "data/places/map-icon-tiers.json";
  const SAFE_SRC = /^bilder\/kart\/steder\/[a-z0-9_-]+\.webp$/;
  const SAFE_ID = /^[a-z0-9_-]+$/;
  const validId = value => typeof value === "string" && SAFE_ID.test(value);
  const validSrc = value => typeof value === "string" && SAFE_SRC.test(value);
  const validSHA256 = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  const validBlob = value => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
  const validPlaceFile = value => typeof value === "string" && /^data\/places\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.json$/.test(value);
  const variantKey = (id, src) => id + "\n" + src;
  function unique(rows, key, validate) {
    const counts = new Map(), result = new Map();
    for (const row of rows) {
      const k = key(row);
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    for (const row of rows) {
      const k = key(row);
      if (counts.get(k) === 1 && validate(row)) result.set(k, row);
    }
    return result;
  }
export function createMapIconTierPolicy(data) {
  let variants = new Map(), library = new Map(), assignments = new Map();
  if (data?.version === 1 && Array.isArray(data.variants)
      && Array.isArray(data.standardIcons) && Array.isArray(data.assignments)) {
    variants = unique(data.variants, r => variantKey(r?.placeId, r?.src),
      r => validId(r?.placeId) && validSrc(r?.src) && ["standard", "gold"].includes(r.tier)
        && /^[a-f0-9]{40}$/.test(r.gitBlob) && /^[a-f0-9]{64}$/.test(r.sha256)
        && (r.type === null || validId(r.type)));
    library = unique(data.standardIcons, r => r?.type,
      r => {
        if (!validId(r?.type)) return false;
        if (r.sourceKind === "type-original") {
          const stem = "bilder/kart/typer/" + r.type + "-v1";
          const master = "bilder/kart/typer/kilde/" + r.type + "-v1";
          return r.sourcePlaceId === undefined && r.src === stem + ".webp"
            && validBlob(r.gitBlob) && validSHA256(r.sha256)
            && r.master?.png === master + ".png" && validSHA256(r.master.pngSHA256)
            && r.master?.svg === master + ".svg" && validSHA256(r.master.svgSHA256)
            && r.rights === "original_project_art" && r.visualReview?.approved === true;
        }
        if (r.sourceKind !== undefined || !validId(r?.sourcePlaceId) || !validSrc(r?.src)) return false;
        const v = variants.get(variantKey(r.sourcePlaceId, r.src));
        return v?.tier === "standard" && v.type === r.type
          && v.gitBlob === r.gitBlob && v.sha256 === r.sha256;
      });
    assignments = unique(data.assignments, r => r?.placeId,
      r => {
        if (!validId(r?.placeId) || !validId(r?.type) || !library.has(r.type)) return false;
        const icon = library.get(r.type);
        if (icon.sourceKind !== "type-original" && r.review === undefined) return true;
        return validPlaceFile(r.placeFile) && typeof r.reason === "string" && r.reason.trim().length > 0
          && r.review?.status === "source_verified" && validSHA256(r.review.sourceSHA256)
          && validSHA256(r.review.runtimeSHA256) && validBlob(r.review.sourceCommit)
          && ["verified", "verified_geometry"].includes(r.review.coordStatus);
      });
  }
  // A previously approved standard variant can remain the small fallback when
  // a new source-approved building illustration is selected for the same ID.
  const formerTypes = unique([...variants.values()].filter(r => r.tier === "standard" && library.has(r.type) && library.get(r.type).sourceKind !== "type-original"),
    r => r.placeId, r => validId(r.placeId));
  function classify(placeId, src) {
    if (!validId(placeId) || !validSrc(src)) return null;
    const row = variants.get(variantKey(placeId, src));
    if (row?.tier === "standard")
      return Object.freeze({ src, tier: "standard", scope: "place", type: row.type });
    return Object.freeze({ src, tier: row?.tier === "gold" ? "gold" : "approved-illustration", scope: "place", type: null });
  }
  function fallback(placeId) {
    if (!validId(placeId)) return null;
    const icon = library.get(assignments.get(placeId)?.type || formerTypes.get(placeId)?.type);
    return icon ? Object.freeze({ src: icon.src, tier: "standard", scope: "type", type: icon.type }) : null;
  }
  return Object.freeze({ classify, fallback });
}
let pending;
export function loadMapIconTiers() {
  if (!pending) pending = fetch(REGISTRY_URL, { cache: "no-cache" })
    .then(response => {
      if (!response.ok) throw new Error("Optional map icon policy unavailable");
      return response.json();
    })
    .then(createMapIconTierPolicy)
    .catch(() => createMapIconTierPolicy(null));
  return pending;
}

