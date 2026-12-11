(function () {
  "use strict";

  const LS_KEY = "hg_civi_people_v1";
  let peopleMapCache = null;
  const rolePeopleCache = new Map();
  const categoryPeopleCache = new Map();
  // Dedupe samtidige lastinger: uten dette utløste ett svar 8 parallelle
  // fetches av samme person-fil (cachene lagret bare ferdige resultater).
  let peopleMapPromise = null;
  const rolePeopleInflight = new Map();
  const categoryPeopleInflight = new Map();

  async function loadPeopleMap() {
    if (Array.isArray(peopleMapCache)) return peopleMapCache;
    if (peopleMapPromise) return peopleMapPromise;
    peopleMapPromise = loadPeopleMapUncached();
    try {
      return await peopleMapPromise;
    } finally {
      peopleMapPromise = null;
    }
  }

  async function loadPeopleMapUncached() {
    const sharedStore = window.CivicationJsonStore;
    if (sharedStore?.fetchJson) {
      const json = await sharedStore.fetchJson("data/Civication/people_access_map.json");
      peopleMapCache = Array.isArray(json?.people) ? json.people : [];
      return peopleMapCache;
    }
    try {
      const res = await fetch("data/Civication/people_access_map.json", { cache: "no-store" });
      if (!res.ok) {
        peopleMapCache = [];
        return peopleMapCache;
      }
      const json = await res.json();
      peopleMapCache = Array.isArray(json?.people) ? json.people : [];
      return peopleMapCache;
    } catch {
      peopleMapCache = [];
      return peopleMapCache;
    }
  }

  async function loadCategoryPeople(active) {
    const careerId = String(active?.career_id || "").trim();
    if (!careerId) return [];

    if (categoryPeopleCache.has(careerId)) {
      return categoryPeopleCache.get(careerId) || [];
    }
    if (categoryPeopleInflight.has(careerId)) {
      return categoryPeopleInflight.get(careerId);
    }
    const promise = loadCategoryPeopleUncached(careerId);
    categoryPeopleInflight.set(careerId, promise);
    try {
      return await promise;
    } finally {
      categoryPeopleInflight.delete(careerId);
    }
  }

  async function loadCategoryPeopleUncached(careerId) {
    const path = `data/people/people_${careerId}.json`;

    const sharedStore = window.CivicationJsonStore;
    if (sharedStore?.fetchJson) {
      const json = await sharedStore.fetchJson(path);
      const people = Array.isArray(json) ? json : Array.isArray(json?.people) ? json.people : [];
      categoryPeopleCache.set(careerId, people);
      return people;
    }

    try {
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) {
        categoryPeopleCache.set(careerId, []);
        return [];
      }
      const json = await res.json();
      const people = Array.isArray(json) ? json : Array.isArray(json?.people) ? json.people : [];
      categoryPeopleCache.set(careerId, people);
      return people;
    } catch {
      categoryPeopleCache.set(careerId, []);
      return [];
    }
  }

  async function loadRolePeopleBase(active) {
    const careerId = String(active?.career_id || "").trim();
    const roleScope = normalizeRoleScope(active);
    if (!careerId || !roleScope) return [];

    const cacheKey = `${careerId}:${roleScope}`;
    if (rolePeopleCache.has(cacheKey)) {
      return rolePeopleCache.get(cacheKey) || [];
    }
    if (rolePeopleInflight.has(cacheKey)) {
      return rolePeopleInflight.get(cacheKey);
    }
    const promise = loadRolePeopleBaseUncached(careerId, roleScope, cacheKey);
    rolePeopleInflight.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      rolePeopleInflight.delete(cacheKey);
    }
  }

  async function loadRolePeopleBaseUncached(careerId, roleScope, cacheKey) {
    const path = `data/Civication/people/${careerId}/${roleScope}_people_base.json`;

    const sharedStore = window.CivicationJsonStore;
    if (sharedStore?.fetchJson) {
      const json = await sharedStore.fetchJson(path);
      const people = Array.isArray(json?.people) ? json.people : [];
      rolePeopleCache.set(cacheKey, people);
      return people;
    }

    try {
      const res = await fetch(path, { cache: "no-store" });
      if (!res.ok) {
        rolePeopleCache.set(cacheKey, []);
        return [];
      }
      const json = await res.json();
      const people = Array.isArray(json?.people) ? json.people : [];
      rolePeopleCache.set(cacheKey, people);
      return people;
    } catch {
      rolePeopleCache.set(cacheKey, []);
      return [];
    }
  }

  function stripLegacyHistoryIdentity(row) {
    if (!row || row.source !== "access_map" || !row.hg_person) return row;
    const { hg_person: person, ...fictional } = row;
    // Old local saves replaced the fictive name AND description with the
    // historical person's biography. Restore a neutral fictional identity on
    // read; preserve the collection as a separate knowledge reference only.
    return {
      ...fictional,
      name: String(row.archetype_name || "Fiktiv miljøfigur"),
      description: "",
      history_go_learning_reference: {
        id: String(person.id || ""),
        name: String(person.name || ""),
        category: String(person.category || ""),
        description: String(person.desc || ""),
        place_id: String(person.placeId || ""),
        kind: "historical_knowledge_only"
      }
    };
  }

  function readState() {
    const fallback = {
      updated_at: null, role_scope: null, career_id: null, available_people: []
    };
    try {
      const parsed = JSON.parse(localStorage.getItem(LS_KEY) || "{}");
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
      return {
        ...parsed,
        available_people: Array.isArray(parsed.available_people)
          ? parsed.available_people.map(stripLegacyHistoryIdentity)
          : []
      };
    } catch {
      return fallback;
    }
  }

  function writeState(state) {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    } catch {}
    return state;
  }

  function normalizeRoleScope(active) {
    const raw = String(
      active?.role_scope || active?.role_key || active?.title || ""
    )
      .trim()
      .toLowerCase();

    if (!raw) return null;

    return raw
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
  }

  function getIdentityProfile() {
    return window.HG_IdentityCore?.getProfile?.() || { dominant: null, focus: {} };
  }

  function getPeopleAccess() {
    const bridge = window.CivicationPlaceAccessBridge;
    return bridge?.getBucket ? bridge.getBucket("people") : [];
  }

  function getPlaceAccess() {
    const bridge = window.CivicationPlaceAccessBridge;
    const buckets = ["places", "work", "people", "leisure"];
    const out = [];
    buckets.forEach((bucket) => {
      const rows = bridge?.getBucket ? bridge.getBucket(bucket) : [];
      if (Array.isArray(rows)) out.push(...rows.map(String));
    });
    return Array.from(new Set(out));
  }

  function getLeisureAccess() {
    const bridge = window.CivicationPlaceAccessBridge;
    return bridge?.getBucket ? bridge.getBucket("leisure") : [];
  }

  function getWorkAccess() {
    const bridge = window.CivicationPlaceAccessBridge;
    return bridge?.getBucket ? bridge.getBucket("work") : [];
  }

  function matchesAccess(entry, peopleAccess) {
    const required = Array.isArray(entry?.required_people_access)
      ? entry.required_people_access.map(String)
      : [];

    if (!required.length) return true;

    const accessSet = new Set((peopleAccess || []).map(String));
    return required.some((id) => accessSet.has(id));
  }

  function matchesPlaceAccess(entry, placeAccess) {
    const sourcePlaceId = String(entry?.source_place_id || "").trim();
    const unlockRequiresPlace = String(entry?.unlock_requires_place || "").trim();
    const requiredPlaces = Array.isArray(entry?.required_place_access)
      ? entry.required_place_access.map(String).filter(Boolean)
      : [];

    const required = [sourcePlaceId, unlockRequiresPlace, ...requiredPlaces].filter(Boolean);
    if (!required.length) return true;

    const accessSet = new Set((placeAccess || []).map(String));
    return required.some((id) => accessSet.has(id));
  }

  function matchesRoleBase(entry, active) {
    const careerId = String(active?.career_id || "").trim();
    const roleScope = normalizeRoleScope(active);
    const categories = [String(entry?.category || "").trim()].filter(Boolean);
    const scopes = Array.isArray(entry?.role_scopes) ? entry.role_scopes.map(String) : [];

    if (categories.length && !categories.includes(careerId)) return false;
    if (scopes.length && roleScope && !scopes.includes(roleScope)) return false;
    return true;
  }

  function scoreEntry(entry, active, identity, peopleAccess, leisureAccess, workAccess) {
    let score = 0;

    const careerId = String(active?.career_id || "").trim();
    const roleScope = normalizeRoleScope(active);

    const preferredRoles = Array.isArray(entry?.preferred_roles)
      ? entry.preferred_roles.map(String)
      : [];

    const roleScopes = Array.isArray(entry?.role_scopes)
      ? entry.role_scopes.map(String)
      : [];

    if (careerId && preferredRoles.includes(careerId)) score += 4;
    if (roleScope && roleScopes.includes(roleScope)) score += 6;
    if (String(entry?.category || "").trim() === careerId) score += 5;

    const socialStyle = String(entry?.social_style || "").trim();
    if (socialStyle && String(identity?.dominant || "") === socialStyle) score += 3;

    const required = Array.isArray(entry?.required_people_access)
      ? entry.required_people_access.map(String)
      : [];
    required.forEach((id) => {
      if ((peopleAccess || []).includes(id)) score += 2;
    });

    if (Array.isArray(entry?.badge_scope) && entry.badge_scope.length) {
      score += 2;
    }

    if (String(entry?.character_potential || "") === "high") score += 3;
    if (String(entry?.character_potential || "") === "medium") score += 1;

    if (socialStyle === "social" && (leisureAccess || []).length) score += 1;
    if ((socialStyle === "economic" || socialStyle === "political" || socialStyle === "institutional") && (workAccess || []).length) score += 1;
    if ((socialStyle === "cultural" || socialStyle === "subculture") && (leisureAccess || []).length) score += 1;

    return score;
  }

  function shapeEntry(entry, score, source) {
    return {
      id: entry.id,
      type: entry.type || "person",
      name: entry.name,
      description: entry.description || "",
      source_place_id: entry.source_place_id,
      unlock_requires_place: entry.unlock_requires_place,
      role_function: entry.role_function,
      historical_title: entry.historical_title,
      social_style: entry.social_style,
      score,
      preferred_roles: entry.preferred_roles,
      required_people_access: entry.required_people_access,
      required_place_access: entry.required_place_access,
      role_scopes: entry.role_scopes,
      hg_categories: entry.hg_categories,
      badge_scope: entry.badge_scope,
      knowledge_tags: entry.knowledge_tags,
      teaches: entry.teaches,
      character_potential: entry.character_potential,
      character_roles: entry.character_roles,
      event_affinity: entry.event_affinity,
      source
    };
  }

  async function rebuildPeopleState(activeArg) {
    const active = activeArg || window.CivicationState?.getActivePosition?.() || null;
    if (!active) {
      return writeState({
        updated_at: new Date().toISOString(),
        role_scope: null,
        career_id: null,
        available_people: []
      });
    }

    const mapEntries = await loadPeopleMap();
    const roleEntries = await loadRolePeopleBase(active);
    // Reuse the canonical fictional NPC catalog; no new identity or contact
    // ledger, and no actual character encounter is recorded by this projection.
    let professionalCandidates = [];
    try {
      const npcs = window.CivicationNPCs;
      if (npcs?.getProfessionalCandidates) {
        await npcs.load?.();
        professionalCandidates = npcs.getProfessionalCandidates(active.career_id, normalizeRoleScope(active));
      }
    } catch {}
    const categoryEntries = await loadCategoryPeople(active);
    const peopleAccess = getPeopleAccess();
    const placeAccess = getPlaceAccess();
    const leisureAccess = getLeisureAccess();
    const workAccess = getWorkAccess();
    const identity = getIdentityProfile();

    const scoredCategoryEntries = categoryEntries
      .filter((entry) => matchesRoleBase(entry, active))
      .filter((entry) => matchesPlaceAccess(entry, placeAccess))
      .map((entry) => ({
        entry,
        source: "category_people",
        score: scoreEntry(entry, active, identity, peopleAccess, leisureAccess, workAccess) + 14
      }));

    const categoryIds = new Set(scoredCategoryEntries.map((row) => String(row.entry?.id || "").trim()).filter(Boolean));

    const legacyRoleIds = new Set(roleEntries.map(entry => String(entry?.id || "").trim()));
    const scoredRoleEntries = [...roleEntries, ...professionalCandidates.filter(entry => !legacyRoleIds.has(entry.id))]
      .filter((entry) => matchesRoleBase(entry, active))
      .filter((entry) => !categoryIds.has(String(entry?.id || "").trim()))
      .map((entry) => ({
        entry,
        source: "role_base",
        score: scoreEntry(entry, active, identity, peopleAccess, leisureAccess, workAccess) + 10
      }));

    const roleIds = new Set(scoredRoleEntries.map((row) => String(row.entry?.id || "").trim()).filter(Boolean));
    const existingIds = new Set([...categoryIds, ...roleIds]);

    const scoredMapEntries = mapEntries
      .filter((entry) => matchesAccess(entry, peopleAccess))
      .filter((entry) => !existingIds.has(String(entry?.id || "").trim()))
      .map((entry) => ({
        entry,
        source: "access_map",
        score: scoreEntry(entry, active, identity, peopleAccess, leisureAccess, workAccess)
      }));

    let scored = [...scoredCategoryEntries, ...scoredRoleEntries, ...scoredMapEntries]
      .sort((a, b) => Number(b.score || 0) - Number(a.score || 0))
      .slice(0, 8)
      .map(({ entry, source, score }) => shapeEntry(entry, score, source));

    // Hybrid: samlede History Go-personer legemliggjør access_map-arketypene
    // (identitetsbytte, samme mekanikk). Mangler broen eller feiler den,
    // beholdes de konstruerte arketypene uendret.
    const historyBridge = window.CivicationHistoryPeopleBridge;
    if (historyBridge?.decorateAvailablePeople) {
      try {
        scored = await historyBridge.decorateAvailablePeople(scored);
      } catch {}
    }

    return writeState({
      updated_at: new Date().toISOString(),
      role_scope: normalizeRoleScope(active),
      career_id: String(active?.career_id || "").trim(),
      available_people: scored
    });
  }

  function getPeopleState() {
    return readState();
  }

  function getAvailablePeople() {
    const state = readState();
    return Array.isArray(state?.available_people) ? state.available_people : [];
  }

  window.CivicationPeopleEngine = {
    rebuildPeopleState,
    getPeopleState,
    getAvailablePeople
  };

  document.addEventListener("DOMContentLoaded", function () {
    window.CivicationPeopleEngine?.rebuildPeopleState?.().then(function () {
      window.dispatchEvent(new Event("updateProfile"));
    });
  });

  window.addEventListener("updateProfile", function () {
    window.CivicationPeopleEngine?.rebuildPeopleState?.();
  });
})();
