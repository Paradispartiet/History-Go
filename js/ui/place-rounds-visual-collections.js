// @ts-nocheck
// js/ui/place-rounds-visual-collections.js
// Canonical PlaceCard-samlinger. Filnavnet beholdes for bakoverkompatibel lasting.
// Regler eies kun av data/places/README_place_rounds.md.
(function installCanonicalPlaceCardCollections(global) {
  "use strict";

  const FIXED_DEFS = Object.freeze([
    { id:"badges", label:"Merker", fallbackIcon:"🏅", iconId:"pcBadgesIcon", listId:"pcBadgesList", kind:"badges", shape:"circle" },
    { id:"people", label:"Personer", fallbackIcon:"👥", iconId:"pcPeopleIcon", listId:"pcPeopleList", kind:"people", shape:"circle" },
    { id:"objects", label:"Gjenstander", fallbackIcon:"🏺", iconId:"pcObjectsIcon", listId:"pcObjectsList", kind:"objects", shape:"rectangle" },
    { id:"brands", label:"Brands", fallbackIcon:"🏷️", iconId:"pcBrandsIcon", listId:"pcBrandsList", kind:"brands", shape:"rectangle" },
    { id:"map", label:"Kart", fallbackIcon:"🗺️", iconId:"pcNatureMapIcon", listId:"pcNatureMapList", kind:"nature-map", shape:"rectangle" },
    { id:"flora", label:"Flora", fallbackIcon:"🌱", iconId:"pcFloraIcon", listId:"pcFloraList", kind:"flora", shape:"circle" },
    { id:"fauna", label:"Fauna", fallbackIcon:"🐾", iconId:"pcFaunaIcon", listId:"pcFaunaList", kind:"fauna", shape:"circle" }
  ]);

  const CATEGORY_DEFS = Object.freeze({
    historical_events: { id:"historical_events", label:"Historiske hendelser", fallbackIcon:"⌛", iconId:"pcCategoryCollectionIcon", listId:"pcCategoryCollectionList", kind:"historical_events", shape:"rectangle" },
    productions: { id:"productions", label:"Produksjoner", fallbackIcon:"🎭", iconId:"pcCategoryCollectionIcon", listId:"pcCategoryCollectionList", kind:"productions", shape:"rectangle" },
    structures: { id:"structures", label:"Bygg og anlegg", fallbackIcon:"🏛️", iconId:"pcCategoryCollectionIcon", listId:"pcCategoryCollectionList", kind:"structures", shape:"rectangle" },
    competitions: { id:"competitions", label:"Kamper og konkurranser", fallbackIcon:"🏆", iconId:"pcCategoryCollectionIcon", listId:"pcCategoryCollectionList", kind:"competitions", shape:"rectangle" },
    related: { id:"related", label:"Relaterte steder", fallbackIcon:"🧭", iconId:"pcCategoryCollectionIcon", listId:"pcCategoryCollectionList", kind:"related", shape:"rectangle" },
    destinations: { id:"destinations", label:"Turmål", fallbackIcon:"🥾", iconId:"pcCategoryCollectionIcon", listId:"pcCategoryCollectionList", kind:"destinations", shape:"rectangle" }
  });

  const ALL_DEFS = Object.freeze([...FIXED_DEFS, ...Object.values(CATEGORY_DEFS)]);
  const BY_ID = new Map(ALL_DEFS.map(def => [def.id, def]));
  // GENERAL_BASE/NATURE_BASE og CATEGORY_FOURTH er legacy/default-kompatibilitet.
  // Nye/fullproduserte Places bruker eksplisitt 1–4 collection_ids i place_card_profile.
  const GENERAL_BASE = Object.freeze(["people", "objects", "brands"]);
  const NATURE_BASE = Object.freeze(["flora", "fauna", "map"]);
  const COLLECTION_IDS = new Set(ALL_DEFS.filter(def => def.id !== "badges").map(def => def.id));
  const CATEGORY_COLLECTION_IDS = new Set(Object.keys(CATEGORY_DEFS));

  const CATEGORY_FOURTH = Object.freeze({
    by:"structures",
    historie:"historical_events",
    historisk:"historical_events",
    kunst:"productions",
    litteratur:"productions",
    media:"productions",
    musikk:"productions",
    naeringsliv:"structures",
    natur:"destinations",
    politikk:"related",
    popkultur:"productions",
    psykologi:"related",
    religion:"structures",
    scenekunst:"productions",
    sport:"competitions",
    subkultur:"productions",
    vitenskap:"related",
    filosofi:"related",
    film_tv:"productions",
    lekeplass:"structures",
    trening:"structures",
    transport:"structures"
  });

  const PRODUCTION_LABELS = Object.freeze({
    kunst:"Kunstverk",
    litteratur:"Bøker og tekster",
    musikk:"Sanger og album",
    film_tv:"Filmer og serier",
    scenekunst:"Forestillinger",
    media:"Utgivelser",
    naeringsliv:"Produksjon og tjenester",
    popkultur:"Uttrykk og utgivelser",
    subkultur:"Uttrykk og utgivelser"
  });

  const LEGACY_GRID_ICON_IDS = Object.freeze([
    "pcWorksIcon", "pcDetailsIcon", "pcSpotsIcon", "pcCivicationStoreIcon", "pcNatureIcon",
    "pcForNaIcon", "pcFortellingerIcon", "pcLeksikonIcon", "pcPlayIcon", "pcTrainingIcon",
    "pcTasksIcon", "pcWonderkammerIcon", "pcStoriesIcon", "pcRoutesIcon"
  ]);

  const s = value => String(value == null ? "" : value).trim();
  const arr = value => Array.isArray(value) ? value : [];
  const esc = value => String(value ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\"/g,"&quot;").replace(/'/g,"&#39;");
  let scheduled = false;
  let badgeBound = false;
  let categoryBound = false;
  let objectPortuguese = null;
  let objectPortuguesePromise = null;

  function ptObjectScope(place) {
    return /^criciuma_/.test(s(place?.id)) && /^pt(?:-|$)/i.test(s(global.HG_I18N?.getLang?.()));
  }

  async function ensureObjectPortuguese(place) {
    if (!ptObjectScope(place) || !arr(place?.objects).length) return;
    if (!objectPortuguesePromise) {
      objectPortuguesePromise = (async () => {
        try {
          const res = await global.fetch("data/i18n/content/objects/pt.json", { cache:"no-cache" });
          if (!res.ok) return;
          const data = await res.json();
          if (data?.version === 1 && data.language === "pt" && data.entries && typeof data.entries === "object") objectPortuguese = data.entries;
        } catch { /* Canonical view remains usable offline. */ }
      })();
    }
    await objectPortuguesePromise;
  }

  // The public runtime can materialize the same JSON object in a different key
  // order. Compare values recursively while preserving array order.
  function objectSourceEqual(a, b) {
    if (a === b) return true;
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    if (Array.isArray(a) || Array.isArray(b)) {
      return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v,i)=>objectSourceEqual(v,b[i]));
    }
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(key=>Object.prototype.hasOwnProperty.call(b,key) && objectSourceEqual(a[key],b[key]));
  }

  function translatedObject(place, item) {
    if (!ptObjectScope(place) || !objectPortuguese || !item || typeof item !== "object" || item.physicalObject !== true ||
        !Object.prototype.hasOwnProperty.call(objectPortuguese,item.id)) return item;
    const row = objectPortuguese[item.id], t = row?.translation;
    if (!t || row.owner !== place.id || item.placeId !== place.id || !objectSourceEqual(item,row.source)) return item;
    const descKey = typeof item.description === "string" ? "description" : "desc";
    const keys = ["title",descKey,"imageAlt","disclosure"];
    if (Object.keys(t).length !== keys.length || !keys.every(k=>typeof t[k] === "string" && t[k].trim())) return item;
    return {...item,title:t.title,[descKey]:t[descKey],imageAlt:t.imageAlt,imageMeta:{...item.imageMeta,disclosure:t.disclosure}};
  }


  // Optional source-bound translations for the five directly owned visual
  // collections. Never translate derived references or profile aliases.
  const PT_VISUAL_KINDS = new Set(["structures","historical_events","productions","competitions","destinations"]);
  const PT_VISUAL_LABELS = Object.freeze({
    structures:"Edificações e instalações", historical_events:"Acontecimentos históricos",
    competitions:"Partidas e competições", destinations:"Destinos", productions:"Produções"
  });
  const PT_PRODUCTION_LABELS = Object.freeze({
    kunst:"Obras de arte", litteratur:"Livros e textos", musikk:"Canções e álbuns",
    film_tv:"Filmes e séries", scenekunst:"Espetáculos", media:"Publicações",
    naeringsliv:"Produção e serviços", popkultur:"Expressões e lançamentos", subkultur:"Expressões e lançamentos"
  });
  let visualPortuguese = null;
  let visualPortuguesePromise = null;

  function hasDirectVisual(place) {
    return ptObjectScope(place) && [...PT_VISUAL_KINDS].some(kind=>arr(place?.[kind]).length);
  }

  async function ensureVisualPortuguese(place) {
    if (!hasDirectVisual(place)) return;
    if (!visualPortuguesePromise) {
      visualPortuguesePromise = (async () => {
        try {
          const res = await global.fetch("data/i18n/content/visual-collections/pt.json", {cache:"no-cache"});
          if (!res.ok) return;
          const data = await res.json();
          if (data?.version === 1 && data.language === "pt" && data.collections &&
              typeof data.collections === "object") visualPortuguese = data.collections;
        } catch { /* Use canonical content if the optional locale is unavailable. */ }
      })();
    }
    await visualPortuguesePromise;
  }

  function translatedVisual(place, kind, item) {
    if (!ptObjectScope(place) || !PT_VISUAL_KINDS.has(kind) || !item || typeof item !== "object" ||
        !arr(place?.[kind]).includes(item) || (item.placeId != null && item.placeId !== place.id)) return item;
    const entries = visualPortuguese?.[kind];
    if (!entries || !Object.prototype.hasOwnProperty.call(entries,item.id)) return item;
    const row = entries[item.id], t = row?.translation;
    if (!t || row.owner !== place.id || !objectSourceEqual(item,row.source)) return item;
    const descKey = typeof item.description === "string" ? "description" : "desc";
    const disclosureKey = typeof item.imageMeta?.disclosure === "string" ? "disclosure" : "editorialLimit";
    const keys = ["title",descKey,"imageAlt",disclosureKey];
    if (typeof item.name === "string") keys.push("name");
    if (typeof item.period === "string") keys.push("period");
    if (Object.keys(t).length !== keys.length || !keys.every(k=>typeof t[k] === "string" && t[k].trim())) return item;
    const view = {...item,title:t.title,[descKey]:t[descKey],imageAlt:t.imageAlt,
      imageMeta:{...item.imageMeta,[disclosureKey]:t[disclosureKey]}};
    if (keys.includes("name")) view.name = t.name;
    if (keys.includes("period")) view.period = t.period;
    return view;
  }

  // The shared, source-bound place-details sidecar also covers Civication
  // display text and destinations. Existing published visual translations keep
  // priority; this fallback can only match a canonical, unchanged item.
  function detailViewItem(place, key, item) {
    if (!ptObjectScope(place) || !item || typeof item !== "object") return item;
    const canonical = global.HGPlaceOpen?.getPlace?.(place.id) || place;
    const index = arr(canonical?.[key]).findIndex(source => objectSourceEqual(source,item));
    if (index < 0) return item;
    const view = global.HG_I18N?.localizePlace?.(canonical) || canonical;
    return view[key] !== canonical[key] ? view[key]?.[index] || item : item;
  }

  function normalizeVisual(item, index, sourceKind, place) {
    let view = place ? translatedVisual(place,sourceKind,item) : item;
    if (view === item && place && sourceKind === "destinations") view = detailViewItem(place,"destinations",item);
    const normalized = normalizeItem(view,index,sourceKind);
    if (normalized && view !== item) {
      normalized.locale = "pt";
      if (typeof view.period === "string") normalized.period = view.period;
      normalized.imageDisclosure = s(view.imageMeta?.disclosure || view.imageMeta?.editorialLimit);
    }
    return normalized;
  }

  function normalizeCategory(place) {
    const raw = s(place?.category || "by").toLowerCase();
    if (["technology", "teknologi", "it", "informasjonsteknologi"].includes(raw)) return "vitenskap";
    if (["økonomi", "okonomi", "næringsliv"].includes(raw)) return "naeringsliv";
    if (["film", "tv"].includes(raw)) return "film_tv";
    if (["teater", "theatre", "theater"].includes(raw)) return "scenekunst";
    return raw;
  }

  function currentPlace() {
    const id = s(document.getElementById("placeCard")?.dataset?.currentPlaceId);
    return id ? arr(global.PLACES).find(place => s(place?.id) === id) || null : null;
  }

  function imageFor(item) {
    return item && typeof item === "object"
      ? s(item.imageCard || item.cardImage || item.image || item.img || item.photo || item.thumbnail || item.cover || item.logo || item.src)
      : "";
  }

  function normalizeItem(item, index, sourceKind) {
    if (typeof item === "string") {
      const linked = arr(global.PLACES).find(place => s(place?.id) === s(item));
      if (linked) return normalizeItem(linked, index, sourceKind);
      return { id:item, title:item, description:"", image:"", sourceKind };
    }
    if (!item || typeof item !== "object") return null;
    const id = s(item.id || item.slug || item.key || item.place_id || item.placeId || `${sourceKind}_${index}`);
    const title = s(item.title || item.name || item.label || item.id || `${sourceKind} ${index + 1}`);
    if (!id && !title) return null;
    return {
      id:id || title,
      title,
      description:s(item.description || item.desc || item.summary || item.placeSpecificDetail || item.whatToNotice || item.whereToFind || item.why_here || item.why),
      image:imageFor(item),
      imageAlt:s(item.imageAlt || title),
      imageKind:s(item.imageKind || item.imageMeta?.imageKind || item.imageMeta?.kind),
      imageCredit:s(item.imageMeta?.credit),
      adjacentCredit:item.imageMeta?.adjacentCredit === true,
      preserveFullImage:item.imageMeta?.preserveFullImage === true,
      imageCreator:s(item.imageMeta?.creator),
      imageLicense:s(item.imageMeta?.license),
      imageLicenseUrl:s(item.imageMeta?.licenseUrl),
      imageTransformation:s(item.imageMeta?.transformation),
      // Historical Structures may carry a narrower evidence-bound label than the generic disclosure.
      imageDisclosure:s(item.imageMeta?.disclosure || (sourceKind === "structures" ? item.imageMeta?.editorialLimit : "")),
      imageSource:s(item.imageMeta?.sourceUrl || item.imageMeta?.sourcePage),
      imageSourcePage:s(item.imageMeta?.sourcePage),
      sourceUrls:arr(item.source_urls).filter(url => /^https:\/\//i.test(s(url))),
      sourceKind
    };
  }

  function dedupe(items) {
    const seen = new Set();
    return items.filter(Boolean).filter(item => {
      const key = s(item.id || item.image || item.title).toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function flattenSources(sources, place = null) {
    return dedupe(sources.flatMap(([value, sourceKind]) => arr(value).map((item, index) => normalizeVisual(item, index, sourceKind, place))));
  }

  function civicationItems(place) {
    const id = s(place?.id);
    return [
      ...arr(global.CIVICATION_STORE_BY_PLACE?.[id]),
      ...arr(place?.civication_store), ...arr(place?.civicationStore),
      ...arr(place?.civication_items), ...arr(place?.civicationItems)
    ].map(item => detailViewItem(place,"civication_store",item));
  }

  function physicalCivication(item) {
    if (!item || typeof item !== "object") return false;
    return Boolean(
      item.physicalObject === true || item.physical === true || item.isPhysical === true ||
      s(item.objectType || item.object_type || item.material || item.historicalFunction || item.historical_function)
    );
  }

  function objectItems(place) {
    const sources = [
      [place?.objects, "objects"],
      [place?.artifacts, "artifacts"],
      [civicationItems(place).filter(physicalCivication), "civication"]
    ];
    // Keep the original canonical path byte-for-byte outside the optional
    // Portuguese overlay, including external image URLs and fallback objects.
    if (!ptObjectScope(place) || !objectPortuguese) return flattenSources(sources);
    const explicit = arr(place?.objects).map((item,index)=>{
      const view = translatedObject(place,item);
      const normalized = normalizeItem(view,index,"objects");
      if (normalized && view !== item) normalized.locale = "pt";
      return normalized;
    });
    return dedupe([...explicit,...flattenSources(sources.slice(1))]);
  }

  function peopleItems(place) {
    const placeId = s(place?.id);
    let direct = [];
    try { direct = arr(global.getPeopleForPlace?.(placeId)); } catch { direct = []; }
    // A canonical place-open payload may finish hydrating after the legacy
    // People lookup was initialized. Read the just-loaded, place-linked
    // public People entries as well, without creating substitute portraits.
    const hydrated = arr(global.PEOPLE).filter(person =>
      s(person?.placeId || person?.place_id) === placeId
      || arr(person?.places).some(id => s(id) === placeId)
      || arr(person?.place_ids).some(id => s(id) === placeId)
    );
    return flattenSources([[hydrated, "place_open_people"], [direct, "people"]]);
  }

  function brandItems(place) {
    const placeId = s(place?.id);
    let direct = [];
    try { direct = arr(global.HGBrands?.getByPlace?.(placeId)); } catch { direct = []; }
    if (!direct.length) {
      direct = [
        ...arr(global.BRANDS_BY_PLACE?.[placeId]),
        ...arr(place?.brands),
        ...arr(place?.brand_ids)
      ].map(value => typeof value === "string" ? (global.HGBrands?.getById?.(value) || arr(global.BRANDS).find(brand => s(brand?.id) === s(value)) || value) : value);
    }
    return flattenSources([[direct, "brands"]]);
  }

  function productionItems(place) {
    const category = normalizeCategory(place);
    const profiles = [place?.music_profile, place?.music, place?.literature_profile, place?.film_profile, place?.stage_profile, place?.media_profile, place?.subculture_profile, place?.art_profile];
    const sources = [
      [place?.works, "works"], [place?.productions, "productions"], [place?.publications, "publications"],
      [place?.artworks, "artworks"], [place?.books, "books"], [place?.texts, "texts"],
      [place?.songs, "songs"], [place?.albums, "albums"], [place?.films, "films"],
      [place?.series, "series"], [place?.performances, "performances"], [place?.releases, "releases"]
    ];
    for (const profile of profiles) {
      if (!profile || typeof profile !== "object") continue;
      for (const key of ["works", "productions", "publications", "artworks", "books", "texts", "songs", "albums", "films", "series", "performances", "releases", "tracks"]) {
        sources.push([profile[key], `${category}_${key}`]);
      }
    }
    return flattenSources(sources, place);
  }

  function historicalEventItems(place) {
    return flattenSources([[place?.historical_events, "historical_events"]],place);
  }

  const STRUCTURE_PATTERN = /\b(bygg|bygning|anlegg|hall|arena|stadion|tribune|tårn|tower|kirke|kapell|rom|scene|bro|bru|tunnel|port|gårdsrom|fabrikk|verksted|bane|terminal|stasjon|campus|paviljong|fort|bunker|batteri|ruin|konstruksjon)\b/i;

  function structureCompatible(item) {
    if (!item || typeof item !== "object") return false;
    return STRUCTURE_PATTERN.test([item.type, item.kind, item.category, item.title, item.name, item.label].map(s).join(" "));
  }

  function structureItems(place) {
    return flattenSources([
      [place?.buildings, "buildings"], [place?.structures, "structures"], [place?.facilities, "facilities"],
      [place?.venues, "venues"], [place?.architecture, "architecture"],
      [arr(place?.subplaces).filter(structureCompatible), "subplaces"],
      [arr(place?.subPlaces).filter(structureCompatible), "subplaces"],
      [arr(place?.spots).filter(structureCompatible), "legacy_spots"]
    ],place);
  }

  function competitionItems(place) {
    const profile = place?.sport_profile && typeof place.sport_profile === "object" ? place.sport_profile : {};
    return flattenSources([
      [place?.competitions, "competitions"], [place?.matches, "matches"], [place?.tournaments, "tournaments"],
      [place?.sport_events, "sport_events"], [place?.sporting_events, "sporting_events"],
      [profile.competitions, "sport_profile_competitions"], [profile.matches, "sport_profile_matches"],
      [profile.tournaments, "sport_profile_tournaments"], [profile.major_events, "sport_profile_major_events"],
      [profile.notable_events, "sport_profile_notable_events"], [profile.events, "sport_profile_events"]
    ],place);
  }

  function placeFromReference(value) {
    if (!value) return null;
    if (typeof value === "string") return arr(global.PLACES).find(place => s(place?.id) === s(value)) || null;
    if (typeof value !== "object") return null;
    const id = s(value.place_id || value.placeId || value.target_id || value.targetId || value.to || value.id);
    return arr(global.PLACES).find(place => s(place?.id) === id) || (value.title || value.name || value.label ? value : null);
  }

  function relationReferences(place) {
    return [
      ...arr(place?.related_places), ...arr(place?.relatedPlaces), ...arr(place?.related_place_ids),
      ...arr(place?.relations).map(relation => {
        if (typeof relation === "string") return relation;
        if (!relation || typeof relation !== "object") return null;
        return relation.place_id || relation.placeId || relation.target_id || relation.targetId || relation.to || null;
      })
    ].filter(Boolean);
  }

  function relatedItems(place) {
    const selfId = s(place?.id);
    return dedupe(relationReferences(place).map((value, index) => normalizeItem(placeFromReference(value) || value, index, "related")))
      .filter(item => s(item.id) !== selfId);
  }

  function destinationItems(place) {
    const profile = place?.nature_profile && typeof place.nature_profile === "object" ? place.nature_profile : {};
    const direct = flattenSources([
      [place?.destinations, "destinations"], [place?.tour_targets, "tour_targets"], [place?.trail_targets, "trail_targets"],
      [place?.viewpoints, "viewpoints"], [place?.attractions, "attractions"],
      [profile.destinations, "nature_destinations"], [profile.tour_targets, "nature_tour_targets"],
      [profile.trail_targets, "nature_trail_targets"], [profile.viewpoints, "nature_viewpoints"]
    ],place);
    const linked = dedupe(arr(profile.nearby_place_ids).map((id, index) => normalizeItem(placeFromReference(id) || id, index, "nature_nearby")));
    return dedupe([...direct, ...linked]).filter(item => s(item.id) !== s(place?.id));
  }

  function collectionItems(place, id) {
    if (!place) return [];
    if (id === "people") return peopleItems(place);
    if (id === "brands") return brandItems(place);
    if (id === "objects") return objectItems(place);
    if (id === "historical_events") return historicalEventItems(place);
    if (id === "productions") return productionItems(place);
    if (id === "structures") return structureItems(place);
    if (id === "competitions") return competitionItems(place);
    if (id === "related") return relatedItems(place);
    if (id === "destinations") return destinationItems(place);
    return [];
  }

  function isNature(place) {
    return normalizeCategory(place) === "natur";
  }

  function isMicroPlace(place) {
    return s(place?.placeTier).toLowerCase() === "micro"
      && s(place?.micro_place_profile?.schema) === "history_go_micro_place_profile_v1";
  }

  function preferredCategoryCollectionId(place) {
    return CATEGORY_FOURTH[normalizeCategory(place)] || "related";
  }

  function normalizedFullGridIds(place, requestedIds = []) {
    if (isMicroPlace(place)) return [];
    const requestedCategory = requestedIds.find(id => CATEGORY_COLLECTION_IDS.has(id));
    const categoryId = requestedCategory || preferredCategoryCollectionId(place);
    return isNature(place)
      ? [...NATURE_BASE, categoryId]
      : [...GENERAL_BASE, categoryId];
  }

  function structurallyValidIds(place, ids) {
    if (isMicroPlace(place)) return false;
    if (ids.length < 1 || ids.length > 4 || new Set(ids).size !== ids.length || !ids.every(id => COLLECTION_IDS.has(id))) return false;
    return ids.filter(id => CATEGORY_COLLECTION_IDS.has(id)).length <= 1;
  }

  function canonicalConfiguredIds(place) {
    const profile = place?.place_card_profile;
    const ids = arr(profile?.collection_ids).map(s);
    const valid = s(profile?.schema) === "history_go_place_card_profile_v2"
      && s(profile?.reason).length > 0
      && structurallyValidIds(place, ids);
    return valid ? ids : null;
  }

  function legacyConfiguredIds(place) {
    const profile = place?.round_profile;
    if (!profile || s(profile?.reason).length === 0) return null;
    const ids = [];
    for (const id of arr(profile?.content_round_ids).map(s)) {
      // Bilder hører nå hjemme i frontImage-/medieflaten og faller derfor ut i adapteren.
      if (id === "images" || !COLLECTION_IDS.has(id) || ids.includes(id)) continue;
      ids.push(id);
    }
    return normalizedFullGridIds(place, ids);
  }

  function configuredCollectionIds(place) {
    return canonicalConfiguredIds(place) || legacyConfiguredIds(place);
  }

  function profileSource(place) {
    if (isMicroPlace(place)) return "micro_place_profile_v1";
    if (canonicalConfiguredIds(place)) return "place_card_profile_v2";
    if (legacyConfiguredIds(place)) return "round_profile_v1_adapter";
    return "category_default";
  }

  function defaultCollectionIds(place) {
    return normalizedFullGridIds(place);
  }

  function selectedIds(place) {
    return configuredCollectionIds(place) || defaultCollectionIds(place);
  }

  function collectionLabel(place, id) {
    if (id === "objects" && ptObjectScope(place) && objectItems(place).some(item=>item.locale === "pt")) return "Objetos";
    if (PT_VISUAL_KINDS.has(id) && ptObjectScope(place) && collectionItems(place,id).some(item=>item.locale === "pt")) {
      return id === "productions" ? PT_PRODUCTION_LABELS[normalizeCategory(place)] || PT_VISUAL_LABELS.productions : PT_VISUAL_LABELS[id];
    }
    if (id === "productions") return PRODUCTION_LABELS[normalizeCategory(place)] || CATEGORY_DEFS.productions.label;
    return BY_ID.get(id)?.label || "Samling";
  }

  function defFor(place, id) {
    const def = BY_ID.get(id);
    if (!def) return null;
    return { ...def, label:collectionLabel(place, id) };
  }

  function compatibilityFourthId(place) {
    return selectedIds(place).find(id => CATEGORY_COLLECTION_IDS.has(id)) || null;
  }

  function compatibilityFourthLabel(place) {
    const id = compatibilityFourthId(place);
    return id ? collectionLabel(place, id) : "";
  }

  function ensureTitleRoundPlacement() {
    const titleRow = document.querySelector("#placeCard .pc-title-row");
    const badge = document.getElementById("pcBadgesIcon");
    const people = document.getElementById("pcPeopleIcon");
    if (!titleRow || !badge) return;
    badge.classList.add("pc-title-badge");
    badge.hidden = false;
    badge.setAttribute("aria-hidden", "false");
    if (badge.parentElement !== titleRow) titleRow.appendChild(badge);

    // Move the canonical People round, not a duplicate: the click/keyboard
    // handlers bound by place-card.js remain attached to this same DOM node.
    if (people) {
      people.classList.add("pc-title-people");
      applyCollectionShape(people, BY_ID.get("people"));
      people.setAttribute("role", "button");
      people.setAttribute("tabindex", "0");
      people.setAttribute("aria-label", "Personer");
      people.title = "Personer";
      if (people.parentElement !== titleRow || people.nextElementSibling !== badge) {
        titleRow.insertBefore(people, badge);
      }
    }
  }

  function ensureQuizAction() {
    const quiz = document.getElementById("pcQuiz");
    if (!quiz) return;
    quiz.hidden = false;
    quiz.setAttribute("aria-hidden", "false");
    quiz.classList.add("pc-action-primary");
    if (!s(quiz.getAttribute("aria-label"))) quiz.setAttribute("aria-label", "Ta quiz");
  }

  function applyCollectionShape(icon, def) {
    if (!icon || !def) return;
    icon.classList.add("pc-collection");
    icon.dataset.collectionId = def.id;
    icon.dataset.collectionShape = def.shape;
  }

  function ensureElement(id, className, parent, roleButton = false) {
    let element = document.getElementById(id);
    if (element || !parent) return element;
    element = document.createElement("div");
    element.id = id;
    element.className = className;
    element.hidden = true;
    element.setAttribute("aria-hidden", "true");
    if (roleButton) {
      element.setAttribute("role", "button");
      element.tabIndex = 0;
    }
    parent.appendChild(element);
    return element;
  }

  function ensureDom() {
    const card = document.getElementById("placeCard");
    const grid = card?.querySelector(".pc-icons-quad");
    const body = card?.querySelector(".pc-body");
    if (!card || !grid || !body) return;
    for (const def of FIXED_DEFS.filter(item => ["objects", "map", "flora", "fauna"].includes(item.id))) {
      const icon = ensureElement(def.iconId, "pc-round pc-collection", grid, true);
      icon?.setAttribute("aria-label", def.label);
      applyCollectionShape(icon, def);
      ensureElement(def.listId, "", body, false);
    }
    const categoryIcon = ensureElement("pcCategoryCollectionIcon", "pc-round pc-collection", grid, true);
    categoryIcon?.setAttribute("aria-label", "Kategoriinnhold");
    ensureElement("pcCategoryCollectionList", "", body, false);
    ensureTitleRoundPlacement();
    ensureQuizAction();
  }

  // Keep image source, kind and attribution visible without treating
  // interpretive Structures artwork as an archival photograph.
  // Links stay outside the clickable member button.
  function attributionCredit(item) {
    const credit = s(item.imageCredit);
    const creator = s(item.imageCreator);
    if (!creator || credit.toLowerCase().includes(creator.toLowerCase())) return credit;
    return [credit, creator].filter(Boolean).join(" · ");
  }

  function additionalImageSourceHtml(item, source, className, pt) {
    const page = s(item.imageSourcePage);
    return /^https:\/\//i.test(page) && page !== source
      ? '<a class="' + className + '" href="' + esc(page) + '" target="_blank" rel="noopener noreferrer">' + (pt ? "Página da imagem" : "Bildets kildeside") + '</a>'
      : "";
  }

  function structureAttributionHtml(item) {
    const credit = attributionCredit(item);
    const license = s(item.imageLicense);
    const source = [item.imageSource, ...item.sourceUrls].find(url => /^https:\/\//i.test(url));
    const licenseUrl = s(item.imageLicenseUrl);
    const illustrated = item.imageKind === "illustration";
    const pt = item.locale === "pt";
    const disclosure = (illustrated && !pt ? s(item.imageDisclosure).replace(/^Illustrasjon\s*[–-]\s*ikke fotografi\.\s*/i, "") : s(item.imageDisclosure));
    if (!item.image || (!credit && !license && !source && !illustrated && !disclosure && !s(item.imageTransformation))) return "";
    const kindLabel = illustrated && !credit ? '<span class="pc-structure-illustration-label">' + (pt ? 'Ilustração' : 'Illustrasjon') + '</span>' : "";
    const cleanCredit = credit.replace(/^(?:foto|illustrasjon):\s*/i, "");
    const namedCredit = cleanCredit ? '<span>' + (illustrated ? (pt ? "Ilustração: " : "Illustrasjon: ") : "Foto: ") + esc(cleanCredit) + '</span>' : "";
    const linkedLicense = /^https:\/\//i.test(licenseUrl)
      ? '<a class="pc-structure-license-link" href="' + esc(licenseUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(license || (pt ? "Licença" : "Lisens")) + '</a>'
      : (license ? '<span>' + esc(license) + '</span>' : "");
    const linkedSource = source
      ? '<a class="pc-structure-source-link" href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">' + (illustrated ? (pt ? "Fonte histórica" : "Historisk kilde") : (pt ? "Fonte da imagem" : "Bildekilde")) + '</a>'
      : "";
    const context = disclosure ? '<span class="pc-structure-context">' + esc(disclosure) + '</span>' : "";
    const transformation = s(item.imageTransformation);
    const adapted = /without crop|without cropping/i.test(transformation)
      ? '<span>' + (pt ? 'Adaptado para WebP sem recorte' : 'Tilpasset WebP uten beskjæring') + '</span>'
      : (transformation ? '<span class="pc-structure-context">' + esc(transformation) + '</span>' : "");
    const sourcePage = additionalImageSourceHtml(item, source, "pc-structure-source-page", pt);
    return '<div class="pc-structure-credit">' + kindLabel + namedCredit + linkedLicense + linkedSource + sourcePage + context + adapted + '</div>';
  }

  function visualMemberHtml(item, compact = false) {
    const memberClass = compact ? "pc-collection-credit-member" : "pc-structure-member";
    return '<div class="' + memberClass + '"' + (item.locale === "pt" ? ' data-visual-locale="pt"' : "") + '>' +
      '<button type="button" class="pc-person pc-visual-round-item" data-visual-round-item="' + esc(item.id) + '">' +
      (item.image ? '<img src="' + esc(item.image) + '" class="pc-person-img" alt="' + esc(item.imageAlt) + '">' : "") +
      '<span class="pc-person-meta"><span class="pc-person-name">' + esc(item.title) + '</span>' +
      (item.locale === "pt" && item.period ? '<span class="pc-person-period">' + esc(item.period) + '</span>' : '') +
      (item.description ? '<span class="pc-person-desc">' + esc(item.description) + '</span>' : '') +
      '</span></button>' + structureAttributionHtml(item) + '</div>';
  }

  function renderRows(items, def, eagerObjectImages = false) {
    if (def.id === "structures" && items.length) {
      return items.map(item => visualMemberHtml(item)).join("");
    }
    if (def.id === "objects" && items.length) {
      // A verified physical Object owns its story, sources and image disclosure.
      // The same popup works for all places; nothing is hard-coded to the theatre.
      return items.map(item => {
        const kind = item.imageKind === "illustration" ? "illustration" : "photo";
        const pt = item.locale === "pt";
        const context = kind === "illustration" && !pt ? s(item.imageDisclosure).replace(/^Illustrasjon\s*[–-]\s*ikke fotografi[.;,]?\s*/i, "") : s(item.imageDisclosure);
        const source = [item.imageSource, ...item.sourceUrls].find(url => /^https:\/\//i.test(url));
        const credit = attributionCredit(item);
        const license = s(item.imageLicense), licenseUrl = s(item.imageLicenseUrl);
        const linkedLicense = /^https:\/\//i.test(licenseUrl)
          ? '<a class="pc-object-license" href="' + esc(licenseUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(license || (pt ? "Licença" : "Lisens")) + '</a>'
          : esc(license);
        return `<article class="pc-visual-round-item pc-object-member" data-visual-round-item="${esc(item.id)}" data-image-kind="${kind}"${pt ? ' data-object-locale="pt"' : ""}>
          ${item.image ? `<div class="pc-object-member-media"><img src="${esc(item.image)}" class="pc-person-img pc-object-member-image" alt="${esc(item.imageAlt)}" loading="${eagerObjectImages ? "eager" : "lazy"}" decoding="async">${kind === "illustration" ? (pt ? '<span class="pc-object-disclosure">Ilustração</span>' : '<span class="pc-object-disclosure">Illustrasjon</span>') : ""}</div>` : ""}
          <div class="pc-person-meta pc-object-member-copy">
            <strong class="pc-person-name">${esc(item.title)}</strong>
            ${item.description ? `<p class="pc-person-desc">${esc(item.description)}</p>` : ""}
            ${context ? `<p class="pc-object-context">${esc(context)}</p>` : ""}
            ${item.image && (credit || license) ? `<p class="pc-object-credit">${credit ? (pt ? "Imagem: " : "Bilde: ") + esc(credit) : ""}${credit && linkedLicense ? " · " : ""}${linkedLicense}</p>` : ""}
            ${item.image && s(item.imageTransformation) ? `<p class="pc-object-context">${esc(item.imageTransformation)}</p>` : ""}
            ${source ? `<a class="pc-object-source" href="${esc(source)}" target="_blank" rel="noopener noreferrer">${pt ? (kind === "illustration" ? "Fonte histórica do objeto" : "Ver fonte histórica e autoria da imagem") : (kind === "illustration" ? "Historisk kilde for gjenstanden" : "Se historisk kilde og bildeopphav")}</a>` : ""}
            ${additionalImageSourceHtml(item, source, "pc-object-source", pt)}
          </div>
        </article>`;
      }).join("");
    }
    return items.length
      ? items.map(item => item.locale === "pt" && PT_VISUAL_KINDS.has(def.id) ? visualMemberHtml(item) :
        (["historical_events", "productions"].includes(def.id) && item.image &&
          (item.imageCredit || item.imageCreator || item.imageLicense || item.imageSource || item.imageTransformation)) ? visualMemberHtml(item, true) : `<button type="button" class="pc-person pc-visual-round-item" data-visual-round-item="${esc(item.id)}">${item.image ? `<img src="${esc(item.image)}" class="pc-person-img" alt="${["flora", "fauna"].includes(def.id) ? esc(item.imageAlt) : ""}">` : ""}<span class="pc-person-meta"><span class="pc-person-name">${esc(item.title)}</span>${item.description ? `<span class="pc-person-desc">${esc(item.description)}</span>` : ""}</span></button>`).join("")
      : `<div class="pc-empty">Ingen ${esc(def.label.toLowerCase())} registrert ennå</div>`;
  }

  async function natureItems(place, kind) {
    const fromBridge = await global.HGNaturePlaceMap?.getForPlace?.(place).catch?.(() => null) || null;
    const bridged = kind === "flora" ? fromBridge?.floraItems : fromBridge?.faunaItems;
    // Display only: preserve the bridge/registry source and use the same
    // exact-source reviewed localization as the detailed nature card.
    const normalizeNature = (item, index) => normalizeItem(
      global.HG_I18N?.localizeNature?.(item) || item, index, kind);
    if (arr(bridged).length) return arr(bridged).map(normalizeNature).filter(Boolean);
    const registry = kind === "flora" ? arr(global.FLORA) : arr(global.FAUNA);
    return arr(place?.[kind]).map((id, index) => normalizeNature(registry.find(row => s(row?.id) === s(id)) || id, index)).filter(Boolean);
  }

  function fallbackCollectionHtml(def, count) {
    return `<div class="pc-round-label"><span class="pc-round-emoji">${def.fallbackIcon}</span><span class="pc-round-count">${count || ""}</span></div>`;
  }

  function renderCollectionPreview(icon, preview, def, count) {
    icon.dataset.collectionItemCount = String(Number(count) || 0);
    const fallback = fallbackCollectionHtml(def, count);
    const illustrated = (def.id === "objects" || def.id === "structures") && preview?.imageKind === "illustration";
    const visualPreviewSignature = preview?.image
      ? `member-image|${s(preview.id)}|${s(preview.image)}|${s(preview.title)}|${illustrated}`
      : `fallback|${s(def.id)}|${Number(count) || 0}`;
    const previewDomMatches = preview?.image
      ? Boolean(icon.querySelector(":scope > img.pc-person-img"))
          && Boolean(icon.querySelector(":scope > .pc-object-preview-disclosure")) === illustrated
      : Boolean(icon.querySelector(":scope > .pc-round-label"));
    if (icon.dataset.visualPreviewSignature === visualPreviewSignature && previewDomMatches) return;
    icon.dataset.visualPreviewSignature = visualPreviewSignature;
    if (!preview?.image) {
      icon.innerHTML = fallback;
      icon.dataset.previewStatus = "missing";
      return;
    }
    const alt = s(preview.imageAlt || preview.title);
    const previewDisclosure = illustrated
      ? (preview?.locale === "pt" ? '<span class="pc-object-preview-disclosure">Ilustração</span>' : '<span class="pc-object-preview-disclosure">Illustrasjon</span>')
      : "";
    icon.innerHTML = `<img src="${esc(preview.image)}" class="pc-person-img" alt="${esc(alt)}">${previewDisclosure}`;
    icon.dataset.previewStatus = "member-image";
    icon.querySelector("img")?.addEventListener("error", () => {
      icon.innerHTML = fallback;
      icon.dataset.previewStatus = "error";
      icon.dataset.visualPreviewSignature = `error|${visualPreviewSignature}`;
    }, { once:true });
  }

  function renderExistingCollectionPreview(place, def) {
    const icon = document.getElementById(def.iconId);
    if (!icon) return;
    const items = collectionItems(place, def.id);
    const previewCandidates = items.filter(item => item.image && !(def.id === "people" && (item.adjacentCredit || item.preserveFullImage)));
    const renderCandidate = (index) => {
      renderCollectionPreview(icon, previewCandidates[index], def, items.length);
      const image = icon.querySelector(":scope > img.pc-person-img");
      if (image && index + 1 < previewCandidates.length) {
        // An older person can reference an unavailable file. Try a different
        // registered person portrait, never an unrelated placeholder.
        image.addEventListener("error", () => {
          renderCandidate(index + 1);
          global.HGPlaceRoundsFillLayout?.scheduleLayout?.();
        }, { once:true });
      }
    };
    renderCandidate(0);
    if (def.id === "people" && icon.classList.contains("pc-title-people")) {
      icon.hidden = items.length === 0;
      icon.setAttribute("aria-hidden", items.length ? "false" : "true");
    }
  }

  async function renderFixed(place, def) {
    const icon = document.getElementById(def.iconId);
    const list = document.getElementById(def.listId);
    if (!icon || !list) return;
    if (def.id === "map") {
      const preview = await Promise.resolve(global.HGNatureDetailedMap?.getPreview?.(place)).catch(() => "");
      if (currentPlace()?.id !== place.id) return;
      icon.innerHTML = preview ? `<img src="${esc(preview)}" class="pc-person-img" style="object-fit:contain" alt="Turkart for ${esc(place.name || place.title || "naturstedet")}">` : `<div class="pc-round-label"><span class="pc-round-emoji">${def.fallbackIcon}</span></div>`;
      icon.dataset.previewStatus = preview ? "member-image" : "missing";
      icon.dataset.collectionItemCount = preview ? "1" : "0";
      if (preview) icon.querySelector("img")?.addEventListener("error", () => {
        if (currentPlace()?.id !== place.id) return;
        icon.innerHTML = `<div class="pc-round-label"><span class="pc-round-emoji">${def.fallbackIcon}</span></div>`;
        icon.dataset.previewStatus = "error";
        icon.dataset.collectionItemCount = "0";
      }, { once: true });
      list.innerHTML = '<div class="pc-empty">Tur- og naturkart åpnes fra Kart-samlingen.</div>';
      return;
    }
    const items = ["flora", "fauna"].includes(def.id) ? await natureItems(place, def.id) : collectionItems(place, def.id);
    // The canonical list is hidden behind the unified inline card. After the
    // user opens Objects, its backing images must load even while hidden.
    // Keep the initial preview lazy; retain eager loading only for this
    // already opened place during subsequent same-owner redraws.
    const eagerObjectImages = def.id === "objects" && list.dataset.objectsOpenedForPlace === s(place.id);
    list.innerHTML = renderRows(items, def, eagerObjectImages);
    const preview = items.find(item => item.image);
    renderCollectionPreview(icon, preview, def, items.length);
  }

  function renderCategoryCollection(place) {
    const id = compatibilityFourthId(place);
    const def = defFor(place, id);
    const icon = document.getElementById("pcCategoryCollectionIcon");
    const list = document.getElementById("pcCategoryCollectionList");
    if (!def || !icon || !list) return;
    const items = collectionItems(place, id);
    list.innerHTML = renderRows(items, def);
    const preview = items.find(item => item.image);
    icon.dataset.collectionId = id;
    icon.setAttribute("aria-label", def.label);
    icon.title = def.label;
    applyCollectionShape(icon, def);
    renderCollectionPreview(icon, preview, def, items.length);
  }

  function showMissingDetailedMap(place) {
    global.showPlaceCardRoundPopup?.({
      title:"Kart", subtitle:s(place?.name || place?.title), kind:"nature-map", place,
      html:'<div class="pc-empty">Tur-/naturkartet er ikke lastet for dette naturstedet. History GO bruker aldri det generelle hovedkartet som fallback for Kart-samlingen.</div>'
    });
  }

  async function openNatureMap(place) {
    if (typeof global.HGNatureDetailedMap?.openPlace === "function") return global.HGNatureDetailedMap.openPlace(place);
    showMissingDetailedMap(place);
  }

  function bindFixed(def) {
    const icon = document.getElementById(def.iconId);
    if (!icon || icon.dataset.canonicalRoundBound === "1") return;
    icon.dataset.canonicalRoundBound = "1";
    const open = async event => {
      if (event?.type === "keydown" && !["Enter", " "].includes(event.key)) return;
      event?.preventDefault?.();
      event?.stopPropagation?.();
      const place = currentPlace();
      if (!place) return;
      if (def.id === "map") return openNatureMap(place);
      if (def.id === "objects" && ptObjectScope(place)) await ensureObjectPortuguese(place);
      if (currentPlace()?.id !== place.id) return;
      if (def.id === "objects") {
        const backing = document.getElementById(def.listId);
        if (backing) backing.dataset.objectsOpenedForPlace = s(place.id);
      }
      await renderFixed(place, def);
      if (currentPlace()?.id !== place.id) return;
      const html = s(document.getElementById(def.listId)?.innerHTML) || '<div class="pc-empty">Ingen innhold ennå</div>';
      global.showPlaceCardRoundPopup?.({ title:collectionLabel(place,def.id), subtitle:s(place.name || place.title), html, place, kind:def.kind });
    };
    icon.addEventListener("click", open);
    icon.addEventListener("keydown", open);
  }

  function bindCategoryCollection() {
    if (categoryBound) return;
    const icon = document.getElementById("pcCategoryCollectionIcon");
    if (!icon) return;
    categoryBound = true;
    const open = async event => {
      if (event?.type === "keydown" && !["Enter", " "].includes(event.key)) return;
      event?.preventDefault?.();
      event?.stopPropagation?.();
      const place = currentPlace();
      if (!place) return;
      if (hasDirectVisual(place)) await ensureVisualPortuguese(place);
      if (currentPlace()?.id !== place.id) return;
      renderCategoryCollection(place);
      const id = compatibilityFourthId(place);
      const def = defFor(place, id);
      const html = s(document.getElementById("pcCategoryCollectionList")?.innerHTML) || '<div class="pc-empty">Ingen innhold ennå</div>';
      global.showPlaceCardRoundPopup?.({ title:compatibilityFourthLabel(place) || def?.label || "Samling", subtitle:s(place.name || place.title), html, place, kind:id });
    };
    icon.addEventListener("click", open);
    icon.addEventListener("keydown", open);
  }

  function bindBadge() {
    if (badgeBound) return;
    badgeBound = true;
    document.addEventListener("click", event => {
      const target = event.target instanceof Element ? event.target.closest("#pcBadgesIcon") : null;
      if (!target) return;
      const id = s(currentPlace()?.id);
      if (!id) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      global.location.href = `fagverk-sted.html?place=${encodeURIComponent(id)}`;
    }, true);
  }

  async function apply(place = currentPlace()) {
    const card = document.getElementById("placeCard");
    if (!card || !place) return;
    if (ptObjectScope(place) && (arr(place.objects).length || hasDirectVisual(place))) {
      await Promise.all([ensureObjectPortuguese(place),ensureVisualPortuguese(place)]);
      if (s(card.dataset.currentPlaceId) !== s(place.id)) return;
    }
    ensureDom();
    bindBadge();
    ensureTitleRoundPlacement();
    ensureQuizAction();
    for (const def of FIXED_DEFS.filter(item => ["people", "brands"].includes(item.id))) {
      renderExistingCollectionPreview(place, def);
    }
    for (const def of FIXED_DEFS.filter(item => ["objects", "map", "flora", "fauna"].includes(item.id))) {
      await renderFixed(place, def);
      bindFixed(def);
    }
    renderCategoryCollection(place);
    bindCategoryCollection();

    const selected = selectedIds(place);
    // People is independently available beside the heading badge; it does
    // not consume one of the portrait-media collection grid slots.
    const gridIds = selected.filter(id => id !== "people");
    const slotIconIds = gridIds.map(id => BY_ID.get(id)?.iconId).filter(Boolean);
    const allowed = new Set(slotIconIds);
    gridIds.forEach((id, index) => {
      const icon = document.getElementById(slotIconIds[index]);
      const def = defFor(place, id);
      if (!icon || !def) return;
      applyCollectionShape(icon, def);
      icon.setAttribute("aria-label", def.label);
      icon.setAttribute("role", "button");
      icon.setAttribute("tabindex", "0");
      icon.title = def.label;
    });
    const grid = card.querySelector(".pc-icons-quad");
    const source = profileSource(place);
    card.dataset.collectionMode = "place-card-collections-v2";
    card.dataset.collectionCount = String(selected.length);
    card.dataset.collectionGridCount = String(gridIds.length);
    card.dataset.collectionProfileSource = source;
    card.dataset.roundMode = "collections-v2";
    card.dataset.roundCount = String(selected.length);

    if (grid) {
      grid.querySelectorAll(".pc-round").forEach(icon => {
        const show = allowed.has(icon.id);
        icon.hidden = !show;
        icon.setAttribute("aria-hidden", show ? "false" : "true");
        if (show) {
          const position = slotIconIds.indexOf(icon.id);
          icon.style.order = String(position);
          icon.dataset.collectionPosition = String(position);
        } else {
          icon.style.order = "";
          delete icon.dataset.collectionPosition;
        }
      });
      for (const iconId of LEGACY_GRID_ICON_IDS) {
        const icon = document.getElementById(iconId);
        if (!icon || allowed.has(iconId)) continue;
        icon.hidden = true;
        icon.setAttribute("aria-hidden", "true");
        icon.style.order = "";
        delete icon.dataset.collectionPosition;
      }
      grid.dataset.collectionMode = "place-card-collections-v2";
      grid.dataset.collectionCount = String(gridIds.length);
      grid.dataset.collectionProfileSource = source;
      grid.dataset.roundMode = "collections-v2";
      grid.dataset.roundCount = String(gridIds.length);
      grid.style.removeProperty("grid-template-columns");
      grid.style.removeProperty("grid-template-rows");
    }

    // The async collection renderer may finish after the curated 1–3-item
    // layout (for example after a late image decode or Place-open hydration).
    // Reconcile its visibility and source markers *after* every core apply.
    // Otherwise a late core write flips a curated Place back to the generic
    // "place_card_profile_v2" state between consecutive browser assertions.
    if (s(card.dataset.currentPlaceId) === s(place.id)) {
      global.HGPlaceRoundsFillLayout?.applyCuratedVisibility?.();
    }
  }

  function scheduleApply() {
    if (scheduled) return;
    scheduled = true;
    const run = () => { scheduled = false; apply(); };
    if (typeof global.requestAnimationFrame === "function") global.requestAnimationFrame(run);
    else global.setTimeout(run, 0);
  }

  function patchOpenPlaceCard() {
    const original = global.openPlaceCard;
    if (typeof original !== "function") return false;
    if (original.__placeCardCollectionsV2Patched) return true;
    const patched = async function(...args) {
      const result = await original.apply(this, args);
      scheduleApply();
      return result;
    };
    patched.__placeCardCollectionsV2Patched = true;
    global.openPlaceCard = patched;
    return true;
  }

  function installApi() {
    const registry = [...FIXED_DEFS, ...Object.values(CATEGORY_DEFS)];
    const byId = Object.fromEntries(registry.map(def => [def.id, def]));
    const api = {
      registry, badge:BY_ID.get("badges"),
      base:{ standard:[...GENERAL_BASE], natur:[...NATURE_BASE] },
      categoryCollectionByCategory:CATEGORY_FOURTH,
      byId,
      getConfigured:configuredCollectionIds,
      isMicroPlace,
      getProfileSource:profileSource,
      get:place => selectedIds(place).map(id => defFor(place, id)).filter(Boolean),
      getCategoryCollection:compatibilityFourthId,
      getFourth:compatibilityFourthId,
      getFourthLabel:compatibilityFourthLabel,
      getItems:collectionItems,
      apply,
      __canonicalPlaceCardCollectionsV2:true
    };
    global.HGPlaceCardCollections = api;
    global.HGPlaceRounds = api;
    global.getPlaceRounds = api.get;
  }

  function init() {
    ensureDom();
    installApi();
    bindBadge();
    bindCategoryCollection();
    patchOpenPlaceCard();
    scheduleApply();
    if (typeof global.openPlaceCard !== "function") {
      let attempts = 0;
      const timer = global.setInterval(() => {
        attempts += 1;
        if (patchOpenPlaceCard() || attempts >= 80) global.clearInterval(timer);
      }, 100);
    }
  }

  const compatibilityApi = {
    ids:ALL_DEFS.map(def => def.id), registry:[...ALL_DEFS], badge:BY_ID.get("badges"),
    base:{ standard:[...GENERAL_BASE], natur:[...NATURE_BASE] },
    categoryCollectionByCategory:CATEGORY_FOURTH,
    getConfigured:configuredCollectionIds,
    getProfileSource:profileSource,
    get:selectedIds,
    getCategoryCollection:compatibilityFourthId,
    getFourth:compatibilityFourthId,
    getFourthLabel:compatibilityFourthLabel,
    getItems:collectionItems,
    apply
  };
  global.HGVisualPlaceRounds = compatibilityApi;
  global.HGVisualPlaceCardCollections = compatibilityApi;

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once:true });
  else init();
  ["hg:appReady", "hg:place-selected", "hg:place-open-ready", "hg:places-ready", "hg:placesUpdated", "updateProfile", "hg:nature-detailed-map-ready", "hg:langchange"].forEach(name => global.addEventListener?.(name, () => { patchOpenPlaceCard(); scheduleApply(); }));
})(window);
