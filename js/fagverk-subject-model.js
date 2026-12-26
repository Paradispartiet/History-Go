// @ts-nocheck
(function installFagverkSubjectModel(global) {
  'use strict';

  const CORE = global.HGFagverkSubjectCore;
  if (!CORE) throw new Error('HGFagverkSubjectCore må lastes før fagverk-subject-model.js');

  const PATHS = Object.freeze({
    categories: 'data/categories/category_contract.json',
    manifest: 'data/fag/fag_manifest.json',
    portal: 'data/fagverk/fagverk_portal.json',
    inventory: 'data/fagverk/subject_inventory.json',
    status: 'data/fagverk/subject_status.json',
    registry: 'data/fagverk/fagverk_registry.json'
  });
  const NATUR_FINAL_PATH = 'data/fag/natur/natur_final_phase_canonical_v1.json';

  function projectRoot() {
    const script = document.currentScript;
    const src = script instanceof HTMLScriptElement ? script.src : '';
    return src ? new URL('../', src).toString() : new URL('./', global.location.href).toString();
  }

  const PROJECT_ROOT = projectRoot();
  let controlsPromise = null;
  const subjectPromises = new Map();

  async function fetchJson(path, { optional = false } = {}) {
    const url = new URL(path, PROJECT_ROOT).toString();
    const response = await fetch(url, { cache: 'no-store' });
    if (optional && response.status === 404) return null;
    if (!response.ok) throw new Error(`${response.status} ${path}`);
    return response.json();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function unique(values) {
    return [...new Set((Array.isArray(values) ? values : []).filter(Boolean))];
  }

  function composeNaturFinal({ pensum, emners, fagkart, methods, registry, statusEntry, overlay }) {
    if (!overlay || overlay.status !== 'canonical_final_phase_overlay') {
      return { pensum, emners, fagkart, methods, registry, statusEntry };
    }

    const nextPensum = clone(pensum);
    const nextEmners = [...clone(emners), ...clone(overlay.emners || [])];
    const nextMethods = clone(methods);
    nextMethods.methods = [...CORE.list(nextMethods.methods), ...clone(overlay.methods || [])];
    nextMethods.version = 'v5.3-canonical-final-overlay';
    nextMethods.updated_at = overlay.updated_at;

    const patchByDomain = new Map(CORE.list(overlay.domain_patches).map((patch) => [patch.domain_id, patch]));
    for (const domain of CORE.list(nextPensum.domains)) {
      const patch = patchByDomain.get(domain.domain_id);
      if (!patch) continue;
      domain.coverage_status = patch.coverage_status;
      domain.status = patch.status;
      domain.chapter_status = patch.chapter_status;
      if (patch.definition) domain.definition = patch.definition;
      if (patch.question_role) domain.question_role = patch.question_role;
      if (patch.replace_emne_ids) domain.emne_ids = [...patch.replace_emne_ids];
      if (patch.replace_method_ids) domain.method_ids = [...patch.replace_method_ids];
      if (patch.replace_hook_ids) domain.hook_ids = [...patch.replace_hook_ids];
      if (patch.append_emne_ids) domain.emne_ids = unique([...(domain.emne_ids || []), ...patch.append_emne_ids]);
      if (patch.append_method_ids) domain.method_ids = unique([...(domain.method_ids || []), ...patch.append_method_ids]);
      if (patch.append_hook_ids) domain.hook_ids = unique([...(domain.hook_ids || []), ...patch.append_hook_ids]);
      domain.emne_count = CORE.list(domain.emne_ids).length;
      domain.method_count = CORE.list(domain.method_ids).length;
      domain.hook_count = CORE.list(domain.hook_ids).length;
    }
    nextPensum.version = 'v5.3-canonical-final-overlay';
    nextPensum.canonical_registry_version = 'naturpensum_v5_3';
    nextPensum.updated_at = overlay.updated_at;
    nextPensum.summary = {
      ...(nextPensum.summary || {}),
      materialized_domain_count: overlay.completion.materialized_domain_count,
      partial_domain_count: 0,
      required_gap_domain_count: 0,
      current_emne_count: overlay.completion.emne_count,
      current_method_count: overlay.completion.method_count,
      current_mapping_count: overlay.completion.mapping_count,
      current_topic_hook_count: overlay.completion.hook_count,
      all_current_emners_have_mapping: true,
      all_current_method_refs_valid: true,
      editorial_complete: true
    };

    const nextFagkart = clone(fagkart);
    const categories = [...CORE.list(nextFagkart.categories)];
    for (const categoryPatch of CORE.list(overlay.categories)) {
      const index = categories.findIndex((category) => category.id === categoryPatch.id);
      if (categoryPatch.mode === 'replace' || index < 0) {
        const replacement = {
          id: categoryPatch.id,
          title: categoryPatch.title,
          definition: patchByDomain.get(categoryPatch.id)?.definition || '',
          topic_hooks: clone(categoryPatch.topic_hooks || [])
        };
        if (index >= 0) categories[index] = replacement;
        else categories.push(replacement);
      } else {
        const existing = categories[index];
        const incoming = new Set(CORE.list(categoryPatch.topic_hooks).map((hook) => hook.id));
        existing.title = categoryPatch.title || existing.title;
        existing.definition = patchByDomain.get(categoryPatch.id)?.definition || existing.definition;
        existing.topic_hooks = [
          ...CORE.list(existing.topic_hooks).filter((hook) => !incoming.has(hook.id)),
          ...clone(categoryPatch.topic_hooks || [])
        ];
      }
    }
    const order = new Map(CORE.list(nextPensum.domain_order).map((id, index) => [id, index]));
    categories.sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
    nextFagkart.categories = categories;
    nextFagkart.version = 'v5.3-canonical-final-overlay';
    nextFagkart.updated_at = overlay.updated_at;
    nextFagkart.meta = {
      ...(nextFagkart.meta || {}),
      category_count: categories.length,
      hook_count: categories.reduce((sum, category) => sum + CORE.list(category.topic_hooks).length, 0),
      canonical_round: 'v5.3'
    };

    const nextRegistry = clone(registry);
    const naturRegistry = nextRegistry?.subjects?.natur;
    if (naturRegistry) {
      const overlayChapterIds = new Set(CORE.list(overlay.chapters).map((chapter) => chapter.id));
      naturRegistry.description = 'Et sammenhengende og universelt læreverk om økologi, artskunnskap, evolusjon, botanikk, zoologi, sopp, mikroorganismer, fysiologi, vann, klima, geologi, urban natur, miljøpåvirkning og forvaltning.';
      naturRegistry.canonicalModel = {
        ...(naturRegistry.canonicalModel || {}),
        note: 'Canonical Natur v5.3 komponerer den frosne fase-2-basisen med sluttfaseoverlayet. Registryet viser tolv redigerte lærekapitler og faget er redaksjonelt complete.'
      };
      naturRegistry.chapters = [
        ...CORE.list(naturRegistry.chapters).filter((chapter) => !overlayChapterIds.has(chapter.id)),
        ...clone(overlay.chapters || [])
      ].sort((a, b) => (order.get(a.primary_domain_id) ?? 99) - (order.get(b.primary_domain_id) ?? 99));
    }

    const nextStatusEntry = clone(statusEntry);
    nextStatusEntry.navigationStatus = 'materialized';
    nextStatusEntry.assessmentStatus = overlay.completion.assessmentStatus;
    nextStatusEntry.editorialStatus = overlay.completion.editorialStatus;
    nextStatusEntry.nextGate = overlay.completion.nextGate;
    nextStatusEntry.note = 'Natur komponerer fase-2-basisen med canonical v5.3-sluttfaseoverlayet: 12/12 fagområder, 77 emner, 51 metoder, 136 hooks og 12 redigerte kapitler.';

    return {
      pensum: nextPensum,
      emners: nextEmners,
      fagkart: nextFagkart,
      methods: nextMethods,
      registry: nextRegistry,
      statusEntry: nextStatusEntry
    };
  }

  function resolveRelativeFagPointer(basePath, pointer) {
    const base = CORE.text(basePath).replaceAll('\\', '/');
    const value = CORE.text(pointer).replaceAll('\\', '/');
    if (!base.startsWith('data/fag/') || !value || value.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(value)) {
      throw new Error(`Ugyldig vitenskapelig fagpeker: ${value}`);
    }
    const parts = base.split('/').slice(0, -1);
    for (const part of value.split('/')) {
      if (!part || part === '.') continue;
      if (part === '..') parts.pop();
      else parts.push(part);
    }
    const resolved = parts.join('/');
    if (!resolved.startsWith('data/fag/')) throw new Error(`Vitenskapelig fagpeker går utenfor data/fag: ${value}`);
    return resolved;
  }

  function buildScientificSource({ index, domainCatalog, modules, methodProtocols }) {
    const topics = modules.flatMap((module) => CORE.list(module?.topics));
    const topicByDomain = new Map();
    for (const topic of topics) {
      const domainId = CORE.text(topic?.domain_id);
      if (!topicByDomain.has(domainId)) topicByDomain.set(domainId, []);
      topicByDomain.get(domainId).push(topic);
    }

    const domains = CORE.list(domainCatalog?.domains).map((domain) => {
      const domainId = CORE.text(domain?.domain_id);
      const domainTopics = topicByDomain.get(domainId) || [];
      return {
        ...domain,
        emne_ids: domainTopics.map((topic) => topic.emne_id),
        method_ids: CORE.unique(domainTopics.flatMap((topic) => CORE.list(topic?.method_protocol_ids)))
      };
    });

    const emners = topics.map((topic) => ({
      ...topic,
      subject_id: index.subject_id,
      definition: topic.evidence_focus,
      why_it_matters: topic.research_question,
      key_questions: topic.research_question ? [topic.research_question] : [],
      method_ids: CORE.list(topic.method_protocol_ids),
      conflicts: topic.topic_specific_inference_limit ? [topic.topic_specific_inference_limit] : [],
      analysis_axes: CORE.list(topic.claim_type_ids),
      status: 'active'
    }));

    const methods = {
      methods: CORE.list(methodProtocols?.protocols).map((method) => ({
        ...method,
        title: method.label,
        data_forms: CORE.list(method.compatible_evidence),
        limitations: CORE.unique([
          ...CORE.list(method.validity_threats),
          method.forbidden_overreach
        ]),
        emne_ids: topics
          .filter((topic) => CORE.list(topic?.method_protocol_ids).includes(method.method_id))
          .map((topic) => topic.emne_id)
      }))
    };

    return {
      pensum: {
        subject_id: index.subject_id,
        subject_title: index.subject_title,
        scope: index.scope,
        purpose: 'Canonical vitenskapelig fagstruktur fra aktiv musikkvitenskapelig pakke.',
        domain_order: domains.map((domain) => domain.domain_id),
        domains
      },
      emners,
      fagkart: {
        subject_id: index.subject_id,
        subject_title: index.subject_title,
        status: index.status
      },
      methods
    };
  }

  async function loadScientificSource(manifestEntry) {
    const packagePath = CORE.resolveManifestPointer(manifestEntry.scientificPackage);
    const scientificPackage = await fetchJson(packagePath);
    const indexPath = resolveRelativeFagPointer(packagePath, scientificPackage.active_scientific_package);
    const index = await fetchJson(indexPath);
    const domainCatalogPath = resolveRelativeFagPointer(indexPath, index?.files?.domain_catalog);
    const methodProtocolsPath = resolveRelativeFagPointer(indexPath, index?.files?.method_protocols);
    const modulePaths = CORE.list(index?.files?.canonical_modules).map((pointer) => resolveRelativeFagPointer(indexPath, pointer));
    if (!modulePaths.length) throw new Error(`${indexPath}: mangler canonical_modules`);
    const [domainCatalog, methodProtocols, ...modules] = await Promise.all([
      fetchJson(domainCatalogPath),
      fetchJson(methodProtocolsPath),
      ...modulePaths.map((path) => fetchJson(path))
    ]);
    return buildScientificSource({ index, domainCatalog, modules, methodProtocols });
  }

  async function loadSubjectSource(manifestEntry) {
    if (CORE.text(manifestEntry?.scientificPackage)) {
      const packagePath = CORE.resolveManifestPointer(manifestEntry.scientificPackage);
      const scientificPackage = await fetchJson(packagePath);
      if (CORE.text(scientificPackage?.active_scientific_package)) return loadScientificSource(manifestEntry);
    }
    return loadLegacySource(manifestEntry);
  }

  async function loadLegacySource(manifestEntry) {
    const [pensum, emners, fagkart, methods, curriculum, concepts, periodGuides, periodModules, runtimeManifest] = await Promise.all([
      fetchJson(CORE.resolveManifestPointer(manifestEntry.pensum)),
      fetchJson(CORE.resolveManifestPointer(manifestEntry.emner)),
      fetchJson(CORE.resolveManifestPointer(manifestEntry.fagkart)),
      fetchJson(CORE.resolveManifestPointer(manifestEntry.methods)),
      CORE.text(manifestEntry.curriculumArchitecture || manifestEntry.curriculum)
        ? fetchJson(CORE.resolveManifestPointer(manifestEntry.curriculumArchitecture || manifestEntry.curriculum))
        : Promise.resolve(null),
      CORE.text(manifestEntry.concepts)
        ? fetchJson(CORE.resolveManifestPointer(manifestEntry.concepts))
        : Promise.resolve([]),
      CORE.text(manifestEntry.periodGuides)
        ? fetchJson(CORE.resolveManifestPointer(manifestEntry.periodGuides))
        : Promise.resolve(null),
      CORE.text(manifestEntry.periodModules)
        ? fetchJson(CORE.resolveManifestPointer(manifestEntry.periodModules))
        : Promise.resolve(null),
      CORE.text(manifestEntry.runtimeManifest)
        ? fetchJson(CORE.resolveManifestPointer(manifestEntry.runtimeManifest))
        : Promise.resolve(null)
    ]);
    return { pensum, emners, fagkart, methods, curriculum, concepts, periodGuides, periodModules, runtimeManifest };
  }

  function loadControls() {
    if (!controlsPromise) {
      controlsPromise = Promise.all(Object.values(PATHS).map((path) => fetchJson(path)))
        .then(([categories, manifest, portal, inventory, status, registry]) => ({
          categories,
          manifest,
          portal,
          inventory,
          status,
          registry,
          portalById: new Map(CORE.list(portal?.categories).map((item) => [CORE.text(item?.id), item])),
          inventoryById: new Map(CORE.list(inventory?.subjects).map((item) => [CORE.text(item?.id), item])),
          statusById: new Map(CORE.list(status?.subjects).map((item) => [CORE.text(item?.id), item]))
        }))
        .catch((error) => {
          controlsPromise = null;
          throw error;
        });
    }
    return controlsPromise;
  }

  function load(subjectId, { allowPlanned = false } = {}) {
    const cacheKey = `${CORE.text(subjectId)}:${allowPlanned ? 'planned-ok' : 'materialized'}`;
    if (!subjectPromises.has(cacheKey)) {
      subjectPromises.set(cacheKey, (async () => {
        const controls = await loadControls();
        const id = CORE.resolveCanonicalSubjectId(subjectId, controls.categories, controls.manifest);
        const portalEntry = controls.portalById.get(id);
        const inventoryEntry = controls.inventoryById.get(id);
        const baseStatusEntry = controls.statusById.get(id);
        if (!portalEntry || !inventoryEntry || !baseStatusEntry) throw new Error(`${id}: mangler portal-, inventory- eller statusoppføring`);
        if (!allowPlanned && portalEntry.subjectStatus !== 'materialized') throw new Error(`Faget ${id} er ikke teknisk materialisert ennå.`);
        if (portalEntry.subjectStatus !== baseStatusEntry.navigationStatus) throw new Error(`${id}: portal- og statusregister er usynkronisert`);

        const manifestEntry = controls.manifest[id];
        const required = CORE.list(inventoryEntry.requiredManifestFields);
        const coreFields = ['pensum', 'emner', 'fagkart', 'methods'];
        for (const field of coreFields) {
          if (!required.includes(field) || !CORE.text(manifestEntry?.[field])) throw new Error(`${id}: mangler required manifestfelt ${field}`);
        }

        const [source, badge, finalOverlay] = await Promise.all([
          loadSubjectSource(manifestEntry),
          fetchJson(`data/badges/${encodeURIComponent(id)}.json`, { optional: true }),
          id === 'natur' ? fetchJson(NATUR_FINAL_PATH, { optional: true }) : Promise.resolve(null)
        ]);
        const composed = id === 'natur'
          ? composeNaturFinal({ ...source, registry: controls.registry, statusEntry: baseStatusEntry, overlay: finalOverlay })
          : { ...source, registry: controls.registry, statusEntry: baseStatusEntry };

        return CORE.normalizeSubject({
          subjectId: id,
          categoryLabel: controls.categories?.labels?.[id],
          categoryDescription: controls.categories?.decisions?.[id],
          schemaFamily: inventoryEntry.schemaFamily,
          manifestEntry,
          portalEntry,
          inventoryEntry,
          statusEntry: composed.statusEntry,
          registry: composed.registry,
          badge,
          source: { pensum: composed.pensum, emners: composed.emners, fagkart: composed.fagkart, methods: composed.methods, curriculum: composed.curriculum, concepts: composed.concepts, periodGuides: composed.periodGuides, periodModules: composed.periodModules, runtimeManifest: composed.runtimeManifest }
        });
      })().catch((error) => {
        subjectPromises.delete(cacheKey);
        throw error;
      }));
    }
    return subjectPromises.get(cacheKey);
  }

  function storageJson(key, fallback) {
    try {
      const parsed = JSON.parse(global.localStorage?.getItem(key) || '');
      return parsed == null ? fallback : parsed;
    } catch {
      return fallback;
    }
  }

  function readLearningSignals() {
    const userId = global.getCurrentUserId?.() || 'anon';
    const concepts = global.getUserConceptsFromLearningLog?.()
      || global.HGInsights?.getUserConcepts?.(userId)
      || [];
    const emneHits = global.getUserEmneHitsFromLearningLog?.() || new Set();
    return {
      concepts: CORE.unique(CORE.list(concepts)),
      emneHits: emneHits instanceof Set ? emneHits : new Set(CORE.list(emneHits).map(CORE.text))
    };
  }

  function manualCoverage(model, signals) {
    const conceptSet = new Set(signals.concepts.map((value) => CORE.text(value).toLocaleLowerCase('nb-NO')));
    return model.emners.map((emne) => {
      const matched = emne.concepts.filter((concept) => conceptSet.has(concept.toLocaleLowerCase('nb-NO')));
      const direct = signals.emneHits.has(emne.id);
      const matchCount = direct ? emne.concepts.length : matched.length;
      const total = emne.concepts.length;
      return { emne_id: emne.id, title: emne.title, total, matchCount, percent: total ? Math.round((matchCount / total) * 100) : 0 };
    });
  }

  function coverageFor(model, signals = readLearningSignals()) {
    if (typeof global.computeEmneDekningV2 === 'function') {
      try {
        return global.computeEmneDekningV2(signals.concepts, model.source.emners, { emneHits: signals.emneHits });
      } catch {}
    }
    return manualCoverage(model, signals);
  }

  function quizHistory() {
    const fromRuntime = global.HGLearningLog?.getQuizHistory?.();
    if (Array.isArray(fromRuntime)) return fromRuntime;
    const log = storageJson('hg_learning_log_v1', {});
    if (Array.isArray(log?.quizHistory)) return log.quizHistory;
    const legacy = storageJson('quiz_history', []);
    return Array.isArray(legacy) ? legacy : [];
  }

  function visitedPlaceIds() {
    const raw = storageJson('visited_places', {});
    if (Array.isArray(raw)) return new Set(raw.map(CORE.text).filter(Boolean));
    return new Set(Object.entries(raw || {}).filter(([, value]) => Boolean(value)).map(([id]) => CORE.text(id)).filter(Boolean));
  }

  function readProgress(model) {
    const merits = storageJson('merits_by_category', {});
    const merit = merits?.[model.subject.id] || merits?.[model.subject.badge.title] || {};
    const points = Number(merit?.points || 0);
    const tier = CORE.deriveTier(model.subject.badge, points);
    const coverage = coverageFor(model);
    const coverageById = new Map(coverage.map((row) => [CORE.text(row?.emne_id || row?.id), row]));
    const domainProgress = model.domains.map((domain) => {
      const rows = domain.emneIds.map((id) => coverageById.get(id)).filter(Boolean);
      const percent = rows.length ? Math.round(rows.reduce((sum, row) => sum + Number(row?.percent || 0), 0) / rows.length) : 0;
      return { domainId: domain.id, percent, emneCount: rows.length };
    });
    const subjectQuizHistory = quizHistory().filter((entry) => {
      const category = CORE.text(entry?.categoryId || entry?.category || entry?.subjectId || entry?.subject);
      return category === model.subject.id;
    });
    const visited = visitedPlaceIds();
    const visitedPlaces = model.places.filter((place) => visited.has(place.id)).length;
    return { points, tier, coverage, coverageById, domainProgress, quizHistory: subjectQuizHistory, visited, visitedPlaces };
  }

  function subjectUrl(subjectId, extras = {}) {
    const params = new URLSearchParams({ subject: CORE.text(subjectId) });
    for (const [key, value] of Object.entries(extras)) {
      const normalized = CORE.text(value);
      if (normalized) params.set(key, normalized);
    }
    return `fagverk.html?${params.toString()}`;
  }

  function domainUrl(subjectId, domainId, extras = {}) {
    return subjectUrl(subjectId, { domain: domainId, ...extras });
  }

  function emneUrl(subjectId, domainId, emneId, extras = {}) {
    return subjectUrl(subjectId, { domain: domainId, emne: emneId, ...extras });
  }

  function chapterUrl(subjectId, chapterId, extras = {}) {
    return subjectUrl(subjectId, { chapter: chapterId, ...extras });
  }

  function placePageUrl(placeId) {
    return `fagverk-sted.html?place=${encodeURIComponent(CORE.text(placeId))}`;
  }

  // Read the existing academic collections via their authoritative manifests.
  // These are reading projections only: no new Knowledge or quiz identities,
  // status promotion, or duplicated article bodies.
  const academicPromises = new Map();

  function academicPath(pointer, prefix, relativeTo = '') {
    const raw = CORE.text(pointer);
    if (!raw || raw.includes('\\') || raw.includes('?') || raw.includes('#') || /^[a-z]+:/i.test(raw)) throw new Error('Ugyldig fagbibliotek-peker');
    const p = raw.startsWith('data/') ? raw : new URL(raw, new URL(relativeTo, PROJECT_ROOT)).pathname.slice(new URL(PROJECT_ROOT).pathname.length);
    if (!p.startsWith(prefix) || p.split('/').includes('..')) throw new Error('Fagbibliotek-peker er utenfor canonical eier');
    return p;
  }

  function academicLibraryUrl(subjectId, placeId='') {
    if (subjectId==='religion'||subjectId==='litteratur') return subjectUrl(subjectId,{academic:'1',place:placeId});
    if (subjectId==='vitenskap') return subjectUrl(subjectId,{academic:'1',specialization:'teknologi',place:placeId});
    return '';
  }

  function uniqueEntries(entries) {
    const ids = new Set();
    for (const e of entries) {
      if (!e.id || ids.has(e.id) || !e.title) throw new Error('Duplikat eller ugyldig fagbibliotek-ID');
      ids.add(e.id);
    }
    return entries;
  }

  async function loadAcademicLibrary(subjectId, { specialization = '' } = {}) {
    const key = subjectId + ':' + specialization;
    if (!academicPromises.has(key)) academicPromises.set(key, (async () => {
      const controls = await loadControls();
      const m = controls.manifest[subjectId];
      if (!m) throw new Error('Ukjent fag');
      if (specialization && !(subjectId === 'vitenskap' && specialization === 'teknologi')) throw new Error('Ukjent faglig spesialisering');
      if (subjectId === 'religion' && !specialization) {
        const prefix = 'data/fag/religion/';
        // These pre-existing completion and source registries own the book collection.
        // Do not change the quiz-production manifest or repeat claim paths.
        const [completion, sourceRegistry] = await Promise.all([
          fetchJson(prefix + 'religion_university_completion_v1.json'),
          fetchJson(prefix + 'kilder_religion_canonical_v1.json')
        ]);
        const status = controls.statusById.get(subjectId);
        if (completion.schema !== 'history_go_religion_university_completion_v1' ||
            completion.status !== 'complete' || completion.complete_ready !== true ||
            status?.editorialStatus !== 'complete' || status?.navigationStatus !== 'materialized' ||
            status?.assessmentStatus !== 'audited' ||
            sourceRegistry.schema !== 'history_go_religion_source_registry_v1' ||
            sourceRegistry.subject_id !== subjectId) throw new Error('Religionsbiblioteket har ikke bestått sluttporten');
        const readiness = await fetchJson(academicPath(completion.readiness_matrix, prefix));
        if (completion.subject_id !== subjectId || readiness.subject_id !== subjectId) throw new Error('Blandet faglig eierskap');
        const contract = readiness.topic_article_contract;
        const directory = academicPath(contract.directory + '/', 'data/fagverk/religion/emneartikler/');
        const matrix = CORE.list(readiness.university_core_matrix);
        const announced = new Set(CORE.list(readiness.production_progress?.materialized_topic_ids));
        const requests = matrix.flatMap(area => CORE.list(readiness.required_topics_by_area[area.area_id]).map(id => ({id,area})));
        if (requests.length !== 72 || completion.standalone_article_count !== 72 || matrix.length !== 12 || completion.university_area_count !== 12 || new Set(requests.map(x=>x.id)).size !== 72 || announced.size !== 72 || requests.some(x => !announced.has(x.id))) throw new Error('Uavklart omfang for religionsbiblioteket');
        const claimsByArea = Object.create(null);
        const packets = await Promise.all(CORE.list(sourceRegistry.source_documents).map(async pointer => {
          const sourcePath = academicPath(pointer,'data/fagverk/religion/');
          if (!/^data\/fagverk\/religion\/[a-z0-9-]+\/claims\.json$/.test(sourcePath)) throw new Error('Ugyldig religionskildesti');
          return {sourcePath,pack:await fetchJson(sourcePath)};
        }));
        for (const {sourcePath,pack} of packets) {
          if (pack.schema !== 'history_go_religion_topic_claims_v1' || pack.subject_id !== subjectId ||
              !matrix.some(area=>area.area_id===pack.area_id) || claimsByArea[pack.area_id]) throw new Error('Ugyldig eller duplisert områdeledger');
          claimsByArea[pack.area_id]=sourcePath;
        }
        if (Object.keys(claimsByArea).length !== matrix.length) throw new Error('Mangler religionsområdets ledger');
        const entries = [];
        for (let i = 0; i < requests.length; i += 8) {
          entries.push(...await Promise.all(requests.slice(i,i+8).map(async ({id,area}) => {
            if (!/^[a-z0-9_]+$/.test(id)) throw new Error('Ugyldig emneidentitet');
            const article = await fetchJson(academicPath(directory + id + '.json',directory));
            if (article.topic_id !== id || article.area_id !== area.area_id || article.subject_id !== subjectId || article.schema !== contract.article_schema || article.article_status !== contract.article_status_required) throw new Error('Ugyldig canonical religionsartikkel: '+id);
            return {id,title:article.title,group:area.label,area_id:area.area_id,article};
          })));
        }
        return {kind:'religion',title:'Religionsvitenskap – fagartikler',entries:uniqueEntries(entries),scope:'Artiklene er eksisterende fagstoff. Læringsprogresjonen i grunnfaget endres ikke.',claimsByArea};
      }
      if (subjectId === 'litteratur' && !specialization) {
        const prefix = 'data/fag/litteratur/litteraturvitenskap_canonical_v1/';
        const indexPath = academicPath(CORE.resolveManifestPointer(m.scientificPackage),prefix);
        const index = await fetchJson(indexPath);
        if (index.subject_id !== subjectId || index.schema !== 'history_go_literature_scientific_package_v1') throw new Error('Ugyldig litteraturpakke');
        const pointers = CORE.list(index.files?.foundation_chapters);
        const entries = [];
        for (let i = 0; i < pointers.length; i += 8) {
          entries.push(...await Promise.all(pointers.slice(i,i+8).map(async pointer => {
            const chapter = await fetchJson(academicPath(pointer,prefix,indexPath));
            if (chapter.subject !== subjectId || chapter.schema !== 'history_go_literature_foundation_chapter_v1') throw new Error('Ugyldig litteraturkapittel');
            return {id:chapter.id,title:chapter.title,group:'Litteraturvitenskap',chapter};
          })));
        }
        if (entries.length !== index.summary?.materialized_foundation_chapter_count) throw new Error('Uavklart kapitteldekning');
        return {kind:'literature',title:'Litteraturvitenskap – lærebøker',entries:uniqueEntries(entries),scope:'Eksisterende vitenskapelig fagpakke, ikke en ny bokserie.'};
      }
      if (subjectId === 'vitenskap' && specialization === 'teknologi') {
        const prefix = 'data/fag/teknologi/teknologi_scientific_v2/';
        const spec = m.specializations?.teknologi;
        const index = await fetchJson(academicPath(CORE.resolveManifestPointer(spec.scientificPackage),prefix));
        if (index.subject_id !== 'teknologi' || index.schema !== 'teknologi_scientific_subject_index_v2') throw new Error('Ugyldig teknologipakke');
        const entries = [];
        for (let i=0;i<index.area_files.length;i+=8) entries.push(...await Promise.all(index.area_files.slice(i,i+8).map(async p=>{
          const area=await fetchJson(academicPath(p,prefix));
          if (area.subject_id !== 'teknologi' || area.schema !== 'teknologi_scientific_area_v2') throw new Error('Ugyldig teknologiområde');
          return {id:area.area_id,title:area.title,group:'Teknologi',area};
        })));
        if(entries.length !== spec.universalCoverage.areas || entries.reduce((n,e)=>n+CORE.list(e.area.topics).length,0)!==spec.universalCoverage.topics) throw new Error('Uavklart teknologiomfang');
        return {kind:'technology',title:'Teknologi – faglig fordypning',entries:uniqueEntries(entries),sourceRegistry:academicPath(index.evidence_layer.source_registry,prefix),scope:'Lesetilgang til eksisterende teknologipakke. Dette aktiverer ikke vurdering, Knowledge eller spesialiseringens produksjonsstatus.'};
      }
      throw new Error('Faget har ingen registrert fagbibliotekinngang');
    })().catch(error => {academicPromises.delete(key);throw error;}));
    return academicPromises.get(key);
  }

  function resolveAcademicSources(pack, claimIds, extraIds = []) {
    const claims=new Map(CORE.list(pack.claims).map(c=>[c.id,c]));
    const src=new Map(CORE.list(pack.sources).map(s=>[s.id,s]));
    const ids=new Set(extraIds);
    for(const id of claimIds) {
      const claim=claims.get(id);if(!claim)throw new Error('Ukjent påstands-ID: '+id);
      for(const sourceId of CORE.list(claim.source_ids))ids.add(sourceId);
    }
    return [...ids].map(id=>{const s=src.get(id);if(!s)throw new Error('Ukjent kilde-ID: '+id);return {id,title:s.title||s.label||id,url:s.url,location:s.source_location||''};});
  }

  async function loadAcademicEntry(subjectId, entryId, options = {}) {
    const library=await loadAcademicLibrary(subjectId,options);
    const entry=library.entries.find(e=>e.id===entryId);
    if(!entry)throw new Error('Ukjent lærestoff-ID');
    if(library.kind==='religion') {
      const pack=await fetchJson(academicPath(library.claimsByArea[entry.area_id],'data/fagverk/religion/'));
      if(pack.area_id!==entry.area_id||pack.subject_id!==subjectId)throw new Error('Ugyldig kilderegister for religionsområde');
      const a=entry.article;
      const claims=new Set(CORE.list(pack.claims).filter(c=>c.topic_id===a.topic_id).map(c=>c.id));
      if(CORE.list(a.claim_ids).some(c=>!claims.has(c)))throw new Error('Påstand tilhører annet religionsemne');
      const subjectModel=await load(subjectId);
      const methods=CORE.list(a.methods_and_limitations).map(x=>({title:subjectModel.methodsById.get(x.method_id)?.title || x.method_id,text:[x.application,x.limitations]}));
      const blocks=[
        {title:'Historisk og faglig bakgrunn',paragraphs:CORE.list(a.historical_or_systemic_background)},
        ...CORE.list(a.theories_researchers_and_findings).map(x=>({title:x.title,paragraphs:[x.content],sources:resolveAcademicSources(pack,CORE.list(x.claim_ids),CORE.list(x.source_ids))})),
        ...methods.map(x=>({title:'Metode: '+x.title,paragraphs:x.text})),
        ...CORE.list(a.boundaries_and_disagreements).map(x=>({title:x.question,paragraphs:[...CORE.list(x.positions),x.evidence_needed]})),
        ...CORE.list(a.documented_cases_or_teaching_scenarios).map(x=>({title:x.title,paragraphs:[x.analysis],sources:resolveAcademicSources(pack,CORE.list(x.claim_ids),CORE.list(x.source_ids))})),
        {title:'Spørsmål til faglig refleksjon',paragraphs:CORE.list(a.key_questions)},
        {title:'Avgrensning og representasjon',paragraphs:[a.representation_guard]}
      ];
      return {title:a.title,lead:a.definition,blocks,sources:resolveAcademicSources(pack,CORE.list(a.claim_ids),CORE.list(a.source_ids)),kind:library.kind};
    }
    if(library.kind==='literature') {
      const prefix='data/fag/litteratur/litteraturvitenskap_canonical_v1/';
      const chapter=entry.chapter;
      const [pack,...modules]=await Promise.all([fetchJson(academicPath(chapter.claimsFile,prefix)),...CORE.list(chapter.moduleFiles).map(p=>fetchJson(academicPath(p,prefix)))]);
      if(pack.chapter_id!==chapter.id||pack.subject_id!==subjectId)throw new Error('Ugyldig kilderegister for litteraturkapittel');
      const blocks=[];
      for(const module of modules) for(const s of CORE.list(module.sections)){
        if(!CORE.list(chapter.coverage_topics).includes(s.coverageTopic)||s.paragraphs.length!==s.paragraphClaimIds.length)throw new Error('Ugyldig kapittel- eller avsnittskobling');
        for(let i=0;i<s.paragraphs.length;i++)blocks.push({title:i===0?s.title:'',paragraphs:[s.paragraphs[i]],sources:resolveAcademicSources(pack,CORE.list(s.paragraphClaimIds[i]))});
      }
      if(!blocks.length)throw new Error('Kapittelet mangler fagavsnitt');
      return {title:chapter.title,lead:chapter.lead,blocks,sources:[],kind:library.kind};
    }
    const area=entry.area;
    const registry=await fetchJson(library.sourceRegistry);
    if(registry.subject_id!=='teknologi')throw new Error('Ugyldig teknologikilderegister');
    const sources=new Map(CORE.list(registry.sources).map(s=>[s.id,s]));
    const scoped=(ids)=>CORE.list(ids).map(id=>{
      const s=sources.get(id);if(!s)throw new Error('Ukjent teknologikilde: '+id);
      return {id,title:s.title,url:s.url,location:s.locator || ''};
    });
    const bindings=(rows,key,id)=>CORE.list(rows).find(b=>b.area_id===area.area_id&&b[key]===id);
    const concepts=CORE.list(area.concepts).map(c=>({title:c.label,paragraphs:[c.definition,c.distinction],sources:scoped(bindings(registry.concept_bindings,'concept_id',c.id)?.source_ids)}));
    const theories=CORE.list(area.theory_objects).map(t=>({title:t.label,paragraphs:[t.definition],sources:scoped(bindings(registry.knowledge_object_bindings,'knowledge_object_id',t.id)?.source_ids)}));
    const areaPolicy=CORE.list(registry.area_source_policies).find(p=>p.area_id===area.area_id);
    const blocks=[...CORE.list(area.topics).map(t=>({title:t.title,paragraphs:[t.definition]})),{title:'Forskningsspørsmål',paragraphs:CORE.list(area.research_questions)},...CORE.list(area.methods).map(m=>({title:m.label,paragraphs:[m.purpose]})),...concepts,...theories,{title:'Fagområdets referanser',paragraphs:['Dette er områdets registrerte referansegrunnlag, ikke i seg selv dokumentasjon av alle enkeltpåstander.'],sources:scoped(areaPolicy?.source_ids)}];
    return {title:area.title,lead:area.definition,blocks,sources:[],kind:library.kind};
  }

  global.HGFagverkSubjectModel = {
    PATHS,
    PROJECT_ROOT,
    loadControls,
    loadAcademicLibrary,
    loadAcademicEntry,
    academicLibraryUrl,
    load,
    readProgress,
    subjectUrl,
    domainUrl,
    emneUrl,
    chapterUrl,
    placePageUrl
  };
})(window);
