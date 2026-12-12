// js/Civication/systems/civicationHistoryPeopleBridge.js
// CivicationHistoryPeopleBridge — History Go-samlingen → ekte personer i Civication.
//
// Prinsipp (hybridmodellen):
// - Fiktive access_map-arketyper beholder navn, beskrivelse og sosial identitet.
// - Faglige referanser kan følge fiktive aktører uten å endre dem.
// - Begge simuleringer bruker den samme kanoniske hg-sim:-identiteten.
//   En simulering er ingen historisk uttalelse eller ekte spillerkonto.
// - Hverdags-NPC-ene i mailflyten (data/Civication/npcs/**) forblir fiktive.
// - RoleModelRuntime bruker samme oppslag til å legge samlede personer som
//   faglige forbilder (`history_people`) på role_model_meta.
//
// Datakilder:
// - localStorage `people_collected` ({ personId: true }) — eies av History Go
//   (js/state/persistence.js). Leses kun; skrives aldri herfra.
// - data/Civication/historyPeople_index.json — generert kategoriindeks over
//   personene (npm run civication:history-people:build).
//
// Alle valg er deterministiske: samme samling gir samme person per arketype.
(function () {
  "use strict";

  if (window.CivicationHistoryPeopleBridge) return;

  const INDEX_PATH = "data/Civication/historyPeople_index.json";

  let categoriesCache = null; // { [category]: LightPerson[] } eller null før load
  let loadPromise = null;
  let peopleById = null;

  async function load() {
    if (categoriesCache) return categoriesCache;
    if (loadPromise) return loadPromise;

    loadPromise = (async () => {
      let json = null;
      const sharedStore = window.CivicationJsonStore;
      if (sharedStore?.fetchJson) {
        json = await sharedStore.fetchJson(INDEX_PATH);
      } else {
        try {
          const res = await fetch(INDEX_PATH, { cache: "no-store" });
          if (res.ok) json = await res.json();
        } catch {}
      }
      const categories = json?.categories;
      categoriesCache = categories && typeof categories === "object" ? categories : {};
      peopleById = new Map();
      for (const rows of Object.values(categoriesCache)) {
        for (const person of Array.isArray(rows) ? rows : []) {
          const id = String(person?.id || "").trim();
          if (id) peopleById.set(id, person);
        }
      }
      return categoriesCache;
    })();

    try {
      return await loadPromise;
    } finally {
      loadPromise = null;
    }
  }

  function getCollectedIds() {
    try {
      const raw = JSON.parse(localStorage.getItem("people_collected") || "{}");
      if (!raw || typeof raw !== "object") return [];
      return Object.keys(raw).filter((id) => raw[id]);
    } catch {
      return [];
    }
  }

  // Samlede personer i én kategori, sortert på id (deterministisk).
  // Krever at load() har fullført; før det returneres tom liste.
  function getCollectedByCategory(category) {
    const cat = String(category || "").trim();
    if (!cat || !categoriesCache) return [];
    const rows = Array.isArray(categoriesCache[cat]) ? categoriesCache[cat] : [];
    const collected = new Set(getCollectedIds());
    return rows
      .filter((p) => collected.has(String(p?.id || "")))
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  // Eksakt ID-oppslag for eksplisitt mailrelevans. Samlingen leses ved hvert
  // kall; nye innsamlinger krever ikke at indekscachen lastes på nytt.
  function getPersonById(id) {
    return peopleById?.get(String(id || "").trim()) || null;
  }

  function getCollectedByIds(ids) {
    const collected = new Set(getCollectedIds());
    return [...new Set((Array.isArray(ids) ? ids : []).map(id => String(id || "").trim()))]
      .filter(id => id && collected.has(id))
      .map(getPersonById)
      .filter(Boolean)
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  // No duck-typed person objects from the UI. Both the canonical index and
  // the current collection must agree. Removing a person from the collection
  // cannot mutate the original source row or any existing save.
  function projectCollectedActor(personId) {
    if (typeof personId !== "string" || !getCollectedIds().includes(personId)
        || !peopleById?.has(personId)) return null;
    return window.CivicationActorRoleContract?.projectHistoryGoSimulation?.(personId) || null;
  }

  function stableHash(str) {
    let h = 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    }
    return Math.abs(h);
  }

  // Velger en faglig referanse til arketypens kunnskapsområde. Dette er
  // ikke en relasjon eller en ny identitet for arketypen. Hashen gir et
  // deterministisk, variert oppslag uten å endre noen spillrelasjon.
  function pickForArchetype(archetypeId, hgCategories, usedIds) {
    const seen = new Set();
    const candidates = [];
    (Array.isArray(hgCategories) ? hgCategories : []).forEach((cat) => {
      getCollectedByCategory(cat).forEach((p) => {
        const id = String(p?.id || "");
        if (id && !seen.has(id)) {
          seen.add(id);
          candidates.push(p);
        }
      });
    });
    if (!candidates.length) return null;

    const start = stableHash(archetypeId) % candidates.length;
    for (let i = 0; i < candidates.length; i++) {
      const person = candidates[(start + i) % candidates.length];
      if (!usedIds || !usedIds.has(String(person.id))) return person;
    }
    return null; // alle kandidatene er alt i bruk – behold arketypen
  }

  // Dekorerer bare med en kildeforankret History Go-læringsreferanse.
  // Fiktiv person forblir fiktiv: navn, beskrivelse, ID og bilde erstattes aldri.
  async function decorateAvailablePeople(rows) {
    if (!Array.isArray(rows) || !rows.length) return rows;
    const relevant = rows.some(
      (r) => r?.source === "access_map" && Array.isArray(r?.hg_categories) && r.hg_categories.length
    );
    if (!relevant) return rows;

    await load();
    const usedIds = new Set();

    return rows.map((row) => {
      if (!row || row.source !== "access_map") return row;
      const cats = Array.isArray(row.hg_categories) ? row.hg_categories : [];
      if (!cats.length) return row;

      const person = pickForArchetype(row.id, cats, usedIds);
      if (!person) return row;
      usedIds.add(String(person.id));

      return {
        ...row,
        history_go_learning_reference: {
          id: person.id,
          name: person.name,
          category: person.category,
          description: person.desc || "",
          place_id: person.placeId || "",
          kind: "historical_knowledge_only"
        }
      };
    });
  }

  // Candidate only: never an activated friend, historical fact or remote player.
  function resolveSimulationCandidate(personId) {
    if (typeof personId !== "string" || !personId || personId !== personId.trim()) return null;
    const actor = projectCollectedActor(personId);
    const person = getPersonById(personId);
    if (!actor || !person || typeof person.name !== "string" || !person.name.trim()) return null;
    return Object.freeze({
      actor_id: actor.actor_id,
      actor_type: actor.actor_type,
      source_person_id: personId,
      display_name: person.name,
      display_label: person.name + " (simulert versjon)",
      control_mode: actor.control_mode,
      fictionalized: true,
      status: "candidate"
    });
  }

  async function listSimulationCandidates() {
    await load();
    return getCollectedIds().sort().map(resolveSimulationCandidate).filter(Boolean);
  }

  function inspect() {
    return {
      index_loaded: !!categoriesCache,
      categories: categoriesCache ? Object.keys(categoriesCache).sort() : [],
      collected_ids: getCollectedIds()
    };
  }

  window.CivicationHistoryPeopleBridge = {
    load,
    getCollectedIds,
    getCollectedByCategory,
    getPersonById,
    getCollectedByIds,
    projectCollectedActor,
    pickForArchetype,
    decorateAvailablePeople,
    resolveSimulationCandidate,
    listSimulationCandidates,
    inspect
  };
})();
