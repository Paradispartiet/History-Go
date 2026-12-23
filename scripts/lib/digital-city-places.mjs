const list = (value) => Array.isArray(value) ? value : [];
const text = (value) => String(value ?? "").trim();
const rows = (value, key) => Array.isArray(value)
  ? value
  : Array.isArray(value?.[key])
    ? value[key]
    : value && typeof value === "object" && text(value.id || value.place_id)
      ? [value]
      : [];

// This second branch is intentionally scoped to Criciúma. An applied
// coordinate evidence record validates the existing owner: it is not a
// physical-visit approval, nor a way to enroll a place without opt-in.
const criciumaEvidenceDirectory = "data/coordinate-evidence/brasil/santa-catarina/criciuma";
const coordinateFields = ["lat", "lon", "r", "coordStatus", "coordSource", "coordType", "coordNote"];
const hasText = value => typeof value === "string" && value.trim().length > 0;
const isDigest = value => typeof value === "string" && /^[a-f0-9]{64}$/i.test(value);
const sourceUrl = value => {
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url : null; }
  catch { return null; }
};
const validDate = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function isDigitalCityPlaceAdmissible({ item, cityId, manifest, file, exists, readJson }) {
  if (!item || item.cityId !== cityId || item.physicalVisitDisabled !== true) return false;
  // Preserve the established invalid-coordinate digital-only contract.
  if (item.coordStatus === "invalid") return true;
  if (cityId !== "criciuma" || manifest?.cityId !== cityId
      || manifest?.coordinateEvidence?.directory !== criciumaEvidenceDirectory
      || !/^criciuma_[a-z0-9_]+$/.test(item.id)
      || !/^data\/places\/by\/america\/brazil\/criciuma\/places_criciuma_\d+\/[a-z0-9_]+\.json$/.test(file)
      || !file.endsWith(`/${item.id}.json`)) return false;

  // Only the reviewed, source-specific entrance/building and area/line
  // coordinate forms. More coordinate classes require a separate review.
  const verifiedPoint = item.coordStatus === "verified" && (
    (item.coordRole === "entrance" && item.locatorType === "entrance" && item.geocodeAccuracy === "entrance") ||
    (item.coordRole === "building_center" && item.locatorType === "building" && item.geocodeAccuracy === "building"));
  const verifiedGeometry = item.coordStatus === "verified_geometry" && item.geocodeAccuracy === "semantic_anchor" && (
    (item.coordRole === "area_anchor" && ["institutional_area", "poi"].includes(item.locatorType)) ||
    (item.coordRole === "line_anchor" && item.locatorType === "linear_area"));
  if (!verifiedPoint && !verifiedGeometry) return false;
  if (!Number.isFinite(item.lat) || Math.abs(item.lat) > 90 || !Number.isFinite(item.lon)
      || Math.abs(item.lon) > 180 || !Number.isFinite(item.r) || item.r <= 0
      || ![item.coordSource, item.coordType, item.coordNote].every(hasText)
      || !validDate(item.coordVerifiedAt) || !["osm", "manual_research"].includes(item.sourceProvider)) return false;
  const sourceObject = typeof item.sourceObjectId === "string"
    && /^osm:(node|way|relation):([1-9]\d*)(?:;[^;]+)*$/.exec(item.sourceObjectId);
  if (!sourceObject) return false;

  const evidenceFile = `${criciumaEvidenceDirectory}/${item.id}.json`;
  if (!exists(evidenceFile)) return false;
  const evidence = readJson(evidenceFile);
  if (evidence?.schemaVersion !== "1.0" || evidence.placeId !== item.id || evidence.placeFile !== file
      || evidence.evidenceStatus !== "applied_to_place"
      || evidence.coordinateDecision !== "candidate_ready_for_production"
      || (evidence.identity?.identityStatus !== undefined && evidence.identity.identityStatus !== "resolved")
      || (evidence.physicalVisitDisabled !== undefined && evidence.physicalVisitDisabled !== true)
      || (evidence.coordRole !== undefined && evidence.coordRole !== item.coordRole)
      || !evidence.currentCoordinate
      || Object.keys(evidence.currentCoordinate).length !== coordinateFields.length
      || !coordinateFields.every(key => evidence.currentCoordinate[key] === item[key])) return false;
  const sources = list(evidence.sourceEvidence);
  const urls = sources.map(source => sourceUrl(source?.url));
  if (sources.length < 2 || !sources.every((source, i) => hasText(source?.role) && urls[i])) return false;
  const osmAnchor = `/${sourceObject[1]}/${sourceObject[2]}`;
  const isOsm = url => ["www.openstreetmap.org", "openstreetmap.org"].includes(url.hostname);
  const hasMappedAnchor = urls.some(url => isOsm(url) && url.pathname === osmAnchor);
  // Independent municipal or institution sources from the reviewed city
  // evidence. Arbitrary unrelated HTTPS URLs are not identity evidence.
  const localSourceDomains = ["criciuma.sc.gov.br", "unisatc.com.br", "unesc.net", "criciumaec.com.br", "criciuma.com.br"];
  const hasIndependentSource = urls.some(url => localSourceDomains.some(domain =>
    url.hostname === domain || url.hostname.endsWith(`.${domain}`)));
  const hasSourceCapture = [evidence.sourceResponseSha256, evidence.osmResponseSha256,
    evidence.identity?.sourceResponseSha256, ...sources.map(source => source.sha256)].some(isDigest);
  return hasMappedAnchor && hasIndependentSource && hasSourceCapture;
}

// City manifests keep their own place lists outside the global map index.
// Only generate runtime payloads for explicitly opted-in, digital-only places.
export function loadDigitalCityPlaces({ exists, readJson }) {
  const cityRegistry = "data/cities/manifest.json";
  if (!exists(cityRegistry)) return { places: [], peopleByCity: new Map() };
  const places = [];
  const peopleByCity = new Map();
  for (const cityEntry of list(readJson(cityRegistry).cities)) {
    const cityId = text(cityEntry?.cityId);
    const reference = text(cityEntry?.manifest);
    if (!/^[a-z0-9_-]+$/.test(cityId) || reference !== `${cityId}/manifest.json`) continue;
    const manifest = readJson(`data/cities/${reference}`);
    const requested = list(manifest?.runtimeIntegration?.digitalPlaceIds).map(text);
    const enabled = new Set(requested);
    if (cityId === "criciuma" && enabled.size !== requested.length) throw new Error(`Duplicate digital city place id: ${cityId}`);
    if (!enabled.size) continue;
    const seen = new Set();
    for (const file of list(manifest?.places?.files)) {
      if (typeof file !== "string" || !/^data\/places\/[a-z0-9_/-]+\.json$/i.test(file)) continue;
      for (const item of rows(readJson(file), "places")) {
        const id = text(item?.id);
        if (!enabled.has(id)) continue;
        if (seen.has(id) || !isDigitalCityPlaceAdmissible({ item, cityId, manifest, file, exists, readJson })) {
          throw new Error(`Cannot expose digital city place ${id}: check identity and disabled physical access`);
        }
        seen.add(id);
        places.push({ ...item, sourceFile: file.slice("data/".length) });
      }
    }
    if (seen.size !== enabled.size) throw new Error(`Digital city place list incomplete: ${cityId}`);
    const peopleFile = text(manifest?.people?.file);
    if (/^data\/people\/[a-z0-9_/-]+\.json$/i.test(peopleFile) && exists(peopleFile)) {
      peopleByCity.set(cityId, rows(readJson(peopleFile), "people"));
    }
  }
  return { places, peopleByCity };
}
