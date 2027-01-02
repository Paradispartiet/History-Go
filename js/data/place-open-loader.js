// One-request hydration for opening a History Go place.
/** @param {any} global */
(function installPlaceOpenLoader(global) {
  "use strict";

  if (global.HGPlaceOpen) return;

  const promises = new Map();
  const payloads = new Map();
  const stale = new Set();
  const unmarkedRetries = new Set();

  const idOf = value => String(value && typeof value === "object" ? value.id : value || "").trim();
  const list = value => Array.isArray(value) ? value : [];

  function mergeById(current, incoming) {
    const map = new Map();
    for (const item of [...list(current), ...list(incoming)]) {
      const id = String(item?.id || [item?.place_id, item?.title || item?.name || item?.term].filter(Boolean).join("|") || "").trim();
      if (!id) continue;
      map.set(id, map.has(id) ? { ...map.get(id), ...item } : item);
    }
    return [...map.values()];
  }

  function replacePlaceIn(name, place) {
    const collection = list(global[name]);
    const index = collection.findIndex(item => idOf(item) === idOf(place));
    const merged = index >= 0 ? { ...collection[index], ...place } : place;
    if (index >= 0) collection[index] = merged;
    else collection.push(merged);
    Reflect.set(global, name, collection);
    return merged;
  }

  const coordMeta = [
    "locatorType", "sourceProvider", "sourceObjectId", "geocodeAccuracy",
    "coordRole", "coordType", "coordStatus", "coordSource", "coordVerifiedAt", "coordNote"
  ];
  const areaFields = ["geometry", "anchors", "address", "mapLod", "placeScope"];
  const validPosition = p => Number.isFinite(p?.lat) && Math.abs(p.lat) <= 90
    && Number.isFinite(p?.lon) && Math.abs(p.lon) <= 180 && Number.isFinite(p?.r) && p.r > 0;
  const indexedFor = id => list(global.PLACES).find(p => idOf(p) === id && p.sourceFile && validPosition(p));
  const differentPosition = (indexed, incoming) => !!indexed && validPosition(incoming)
    && ["lat", "lon", "r"].some(key => indexed[key] !== incoming[key]);

  function mergeIndexedGeography(incoming) {
    const indexed = indexedFor(idOf(incoming));
    if (!indexed || !incoming) return incoming;
    const place = { ...incoming, lat: indexed.lat, lon: indexed.lon, r: indexed.r };
    const mixed = differentPosition(indexed, incoming);
    for (const key of [...coordMeta, ...areaFields]) {
      if (Object.prototype.hasOwnProperty.call(indexed, key)) place[key] = indexed[key];
      else if (mixed) delete place[key];
    }
    // Approved Lisbon and Lambertseter map-only points belong to the current map index, even when
    // an otherwise matching full payload is stale. Never copy a cached point
    // into the index or into visit/position fields.
    if (idOf(incoming).startsWith("lisbon_") || idOf(incoming) === "lambertseter_gard") {
      if (Object.prototype.hasOwnProperty.call(indexed, "mapDisplayCoordinate")) {
        place.mapDisplayCoordinate = indexed.mapDisplayCoordinate;
      } else {
        delete place.mapDisplayCoordinate;
      }
    }
    return place;
  }

  const isOffline = () => global.navigator?.onLine === false;

  function relationKey(relation) {
    return String(relation?.id || [
      relation?.place || relation?.place_id,
      relation?.person || relation?.person_id,
      relation?.type || relation?.relation
    ].join("|")).trim();
  }

  function mergeRelations(incoming) {
    const byKey = new Map();
    for (const relation of [...list(global.RELATIONS), ...list(incoming)]) {
      const key = relationKey(relation);
      if (key) byKey.set(key, relation);
    }
    global.RELATIONS = [...byKey.values()];
    global.REL_BY_PLACE ||= Object.create(null);
    global.REL_BY_PERSON ||= Object.create(null);
    for (const relation of list(incoming)) {
      const placeId = String(relation?.place || relation?.place_id || relation?.placeId || "").trim();
      const personId = String(relation?.person || relation?.person_id || relation?.personId || "").trim();
      if (placeId) global.REL_BY_PLACE[placeId] = list(global.REL_BY_PLACE[placeId]).filter(item => relationKey(item) !== relationKey(relation)).concat(relation);
      if (personId) global.REL_BY_PERSON[personId] = list(global.REL_BY_PERSON[personId]).filter(item => relationKey(item) !== relationKey(relation)).concat(relation);
    }
  }

  function mergeStories(placeId, stories) {
    const runtime = global.HGStories;
    if (!runtime) return;
    runtime.byPlace ||= Object.create(null);
    runtime.byId ||= Object.create(null);
    runtime.all = mergeById(runtime.all, stories);
    runtime.byPlace[placeId] = mergeById(runtime.byPlace[placeId], stories);
    for (const story of stories) if (story?.id) runtime.byId[story.id] = story;
  }

  function mergeLeksikon(placeId, articles) {
    global.LEKSIKON_BY_PLACE ||= Object.create(null);
    global.LEKSIKON_BY_PLACE[placeId] = mergeById(global.LEKSIKON_BY_PLACE[placeId], articles);
    global.LEKSIKON_ARTICLES = mergeById(global.LEKSIKON_ARTICLES, articles);
  }

  function mergeLesespor(placeId, items) {
    global.LESESPOR_BY_PLACE ||= Object.create(null);
    global.LESESPOR_BY_PLACE[placeId] = mergeById(global.LESESPOR_BY_PLACE[placeId], items);
    global.LESESPOR = mergeById(global.LESESPOR, items);
  }

  function mergeEvents(placeId, events) {
    global.HG_PLACE_OPEN_EVENTS ||= Object.create(null);
    global.HG_PLACE_OPEN_EVENTS[placeId] = mergeById(global.HG_PLACE_OPEN_EVENTS[placeId], events);
    if (!global.HGEvents) return;
    global.HGEvents.byPlace ||= Object.create(null);
    global.HGEvents.byId ||= Object.create(null);
    global.HGEvents.byPlace[placeId] = mergeById(global.HGEvents.byPlace[placeId], events);
    global.HGEvents.all = mergeById(global.HGEvents.all, events);
    for (const event of events) if (event?.id) global.HGEvents.byId[event.id] = event;
  }

  function mergeBrands(placeId, brands) {
    const incoming = list(brands);
    if (!incoming.length) return;
    global.BRANDS_BY_PLACE ||= Object.create(null);
    global.BRANDS_BY_PLACE[placeId] = mergeById(global.BRANDS_BY_PLACE[placeId], incoming);
    global.BRANDS = mergeById(global.BRANDS, incoming);
    if (!global.HGBrands) return;
    global.HGBrands.byId ||= Object.create(null);
    global.HGBrands.byPlace ||= Object.create(null);
    global.HGBrands.all = mergeById(global.HGBrands.all, incoming);
    global.HGBrands.catalog = mergeById(global.HGBrands.catalog, incoming.filter(item => item?.state === "catalog"));
    global.HGBrands.byPlace[placeId] = mergeById(global.HGBrands.byPlace[placeId], incoming);
    for (const brand of incoming) if (brand?.id) global.HGBrands.byId[brand.id] = brand;
  }

  function apply(payload, cacheFallback) {
    const placeId = idOf(payload?.place);
    if (!placeId) throw new Error("Place-open payload mangler place.id");

    const mixed = differentPosition(indexedFor(placeId), payload.place);
    if (cacheFallback || (mixed && !unmarkedRetries.has(placeId))) stale.add(placeId);
    else stale.delete(placeId);
    const place = replacePlaceIn("PLACES", mergeIndexedGeography(payload.place));
    replacePlaceIn("HGPlaces", place);
    replacePlaceIn("allPlaces", place);
    const people = list(payload.people).map(person => Reflect.get(global, "HGPeoplePortraits")?.apply(person) ?? person);
    global.PEOPLE = mergeById(global.PEOPLE, people);
    mergeRelations(payload.relations);
    mergeStories(placeId, list(payload.stories));
    mergeLeksikon(placeId, list(payload.leksikon));
    mergeLesespor(placeId, list(payload.lesespor));
    global.FLORA = mergeById(global.FLORA, payload.flora);
    global.FAUNA = mergeById(global.FAUNA, payload.fauna);
    global.WK_BY_PLACE ||= Object.create(null);
    global.WK_BY_PLACE[placeId] = list(payload.wonderkammer);
    global.HG_PLACE_OPEN_LANGUAGE ||= Object.create(null);
    global.HG_PLACE_OPEN_LANGUAGE[placeId] = payload.language || null;
    mergeEvents(placeId, list(payload.events));
    mergeBrands(placeId, list(payload.brands));

    payloads.set(placeId, { ...payload, place, people });
    global.dispatchEvent?.(new CustomEvent("hg:place-open-ready", {
      detail: { placeId, place, people: list(payload.people).length }
    }));
    return place;
  }

  function currentPayload(id) {
    const payload = payloads.get(id);
    return payload ? { ...payload, place: mergeIndexedGeography(payload.place) } : null;
  }

  function preload(value) {
    const placeId = idOf(value);
    if (!placeId) return Promise.resolve(null);
    if (promises.has(placeId)) return promises.get(placeId);
    if (payloads.has(placeId) && (!stale.has(placeId) || isOffline())) {
      return Promise.resolve(currentPayload(placeId).place);
    }
    if (stale.has(placeId)) unmarkedRetries.add(placeId);

    const url = new URL(`data/runtime/place-open/${encodeURIComponent(placeId)}.json`, document.baseURI);
    // Place-open is the canonical payload for the card currently being opened.
    // Revalidate it instead of pinning an older HTTP-cache entry: the service
    // worker provides the bounded offline fallback when the network is down.
    const promise = fetch(url, { cache: "no-cache" })
      .then(response => {
        if (!response.ok) throw new Error(`${response.status} ${url}`);
        const cacheFallback = response.headers?.get?.("X-HG-Place-Open-Fallback") === "1";
        return response.json().then(payload => apply(payload, cacheFallback));
      })
      .catch(error => {
        console.warn("[HGPlaceOpen]", placeId, error);
        return currentPayload(placeId)?.place || (value && typeof value === "object" ? value : null);
      })
      .finally(() => promises.delete(placeId));
    promises.set(placeId, promise);
    return promise;
  }

  global.HGPlaceOpen = {
    preload,
    ensure: preload,
    has: value => {
      const id = idOf(value);
      return payloads.has(id) && (!stale.has(id) || isOffline());
    },
    mergeIndexedGeography,
    get: value => currentPayload(idOf(value)),
    getPlace: value => currentPayload(idOf(value))?.place || null
  };
})(window);
