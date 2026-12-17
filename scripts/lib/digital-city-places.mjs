const list = (value) => Array.isArray(value) ? value : [];
const text = (value) => String(value ?? "").trim();
const rows = (value, key) => Array.isArray(value)
  ? value
  : Array.isArray(value?.[key])
    ? value[key]
    : value && typeof value === "object" && text(value.id || value.place_id)
      ? [value]
      : [];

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
    const enabled = new Set(list(manifest?.runtimeIntegration?.digitalPlaceIds).map(text));
    if (!enabled.size) continue;
    const seen = new Set();
    for (const file of list(manifest?.places?.files)) {
      if (typeof file !== "string" || !/^data\/places\/[a-z0-9_/-]+\.json$/i.test(file)) continue;
      for (const item of rows(readJson(file), "places")) {
        const id = text(item?.id);
        if (!enabled.has(id)) continue;
        if (seen.has(id) || item.cityId !== cityId ||
            item.physicalVisitDisabled !== true || item.coordStatus !== "invalid") {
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
