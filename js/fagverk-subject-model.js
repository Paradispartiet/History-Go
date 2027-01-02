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

  const RELIGION_COMPLETION = 'data/fag/religion/religion_university_completion_v1.json';
  const RELIGION_READINESS = 'data/fag/religion/religion_university_readiness_v1.json';
  const RELIGION_SOURCES = 'data/fag/religion/kilder_religion_canonical_v1.json';
  const RELIGION_ARTICLES = 'data/fagverk/religion/emneartikler';
  const relId = value => typeof value === 'string' && /^[a-z0-9_]+$/.test(value);
  const relRefId = value => typeof value === 'string' && /^[a-z0-9_-]+$/.test(value);
  const relRequire = (ok, message) => { if (!ok) throw new Error(`Religion: ${message}`); };
  async function loadReligionUniversity(model) {
    const [completion, readiness, registry] = await Promise.all([RELIGION_COMPLETION, RELIGION_READINESS, RELIGION_SOURCES].map(p => fetchJson(p)));
    const contract = readiness.topic_article_contract;
    relRequire(completion.schema === 'history_go_religion_university_completion_v1' && completion.subject_id === 'religion' && completion.status === 'complete' && completion.complete_ready === true && completion.readiness_matrix === RELIGION_READINESS, 'fordypningen er ikke godkjent');
    relRequire(readiness.schema === 'history_go_religion_university_readiness_v1' && readiness.subject_id === 'religion' && contract?.directory === RELIGION_ARTICLES && contract.article_schema === 'history_go_religion_topic_article_v1' && contract.article_status_required === 'complete', 'ugyldig artikkelkontrakt');
    relRequire(registry.schema === 'history_go_religion_source_registry_v1' && registry.subject_id === 'religion', 'ugyldig kilderegister');
    const methods = CORE.list(readiness.required_method_ids);
    relRequire(methods.length === completion.required_method_count && methods.every(id => model.methodsById.has(id)), 'ufullstendig metodekatalog');
    const areas = CORE.list(readiness.university_core_matrix).map(row => ({ id: row.area_id, label: row.label, description: row.completion_requirement, topicIds: CORE.list(readiness.required_topics_by_area?.[row.area_id]), status: row.current_status }));
    const areasById = new Map(), topicToArea = new Map();
    for (const area of areas) {
      relRequire(relId(area.id) && area.label && area.status === 'complete' && !areasById.has(area.id) && area.topicIds.length === 6, 'ugyldig fordypningsområde');
      areasById.set(area.id, area);
      for (const id of area.topicIds) { relRequire(relId(id) && !topicToArea.has(id), 'ugyldig eller duplisert emne'); topicToArea.set(id, area.id); }
    }
    relRequire(areas.length === 12 && areas.length === completion.university_area_count && topicToArea.size === 72 && topicToArea.size === completion.canonical_topic_count && topicToArea.size === completion.standalone_article_count && topicToArea.size === contract.canonical_topic_count, 'ufullstendig fordypningsmatrise');
    const sourcePaths = CORE.list(registry.source_documents);
    relRequire(sourcePaths.length === areas.length && new Set(sourcePaths).size === areas.length && sourcePaths.every(p => typeof p === 'string' && /^data\/fagverk\/religion\/[a-z0-9-]+\/claims\.json$/.test(p)), 'ugyldig kildepeker');
    let packetsPromise;
    function packets() { return packetsPromise ||= Promise.all(sourcePaths.map(p => fetchJson(p))).then(docs => {
      const result = new Map(); let claimCount = 0, sourceCount = 0; const claimIds = new Set();
      for (const doc of docs) {
        const area = areasById.get(doc.area_id);
        relRequire(doc.schema === 'history_go_religion_topic_claims_v1' && doc.subject_id === 'religion' && area && !result.has(area.id), 'ugyldig områdekilde');
        const sources = new Map(), claims = new Map();
        for (const source of CORE.list(doc.sources)) { relRequire(relRefId(source.id) && source.title && source.source_location && !sources.has(source.id) && /^https:\/\//i.test(source.url), 'ugyldig kilde'); sources.set(source.id, source); }
        for (const claim of CORE.list(doc.claims)) { relRequire(relRefId(claim.id) && claim.claim && area.topicIds.includes(claim.topic_id) && !claimIds.has(claim.id) && CORE.list(claim.source_ids).length && claim.source_ids.every(id => sources.has(id)), 'ugyldig kildebelagt påstand'); claimIds.add(claim.id); claims.set(claim.id, claim); }
        claimCount += claims.size; sourceCount += sources.size; result.set(area.id, {claims, sources});
      }
      relRequire(result.size === areas.length && claimCount === completion.registered_claim_count && sourceCount === completion.registered_source_count, 'ufullstendig kildedekning');
      return result;
    }).catch(error => { packetsPromise = null; throw error; }); }
    const articles = new Map();
    async function loadArticle(areaId, topicId) {
      relRequire(areasById.has(areaId) && topicToArea.get(topicId) === areaId && relId(topicId), 'ukjent fordypningsemne');
      if (!articles.has(topicId)) articles.set(topicId, (async () => {
        const [article, sourcePackets] = await Promise.all([fetchJson(`${RELIGION_ARTICLES}/${topicId}.json`), packets()]);
        const {claims, sources} = sourcePackets.get(areaId);
        relRequire(article.schema === contract.article_schema && article.article_status === contract.article_status_required && article.subject_id === 'religion' && article.area_id === areaId && article.topic_id === topicId && article.editorial_review?.status === 'approved' && article.quality_review?.status === 'high_quality' && CORE.list(article.quality_review.critical_flags).length === 0, 'artikkelidentitet eller redaksjonell status avviker');
        relRequire(CORE.list(contract.required_fields).every(key => article[key] !== undefined && article[key] !== null && (typeof article[key] !== 'string' || article[key].trim()) && (!Array.isArray(article[key]) || article[key].length)), 'manglende artikkelfelt');
        const claimSet = new Set(article.claim_ids), sourceSet = new Set(article.source_ids);
        relRequire(claimSet.size === article.claim_ids.length && sourceSet.size === article.source_ids.length && [...claimSet].every(id => claims.get(id)?.topic_id === topicId) && [...sourceSet].every(id => sources.has(id)), 'artikkelens påstands- eller kilde-ID avviker');
        for (const row of [...article.theories_researchers_and_findings, ...article.documented_cases_or_teaching_scenarios]) relRequire(CORE.list(row.claim_ids).every(id => claimSet.has(id)) && CORE.list(row.source_ids).every(id => sourceSet.has(id)), 'avsnittets påstands- eller kilde-ID avviker');
        relRequire(article.documented_cases_or_teaching_scenarios.every(row => ['documented_method_case','analytical_teaching_scenario'].includes(row.case_status)), 'ukjent casestatus');
        relRequire(article.methods_and_limitations.every(row => model.methodsById.has(row.method_id)), 'ukjent metode');
        return { article, claims: article.claim_ids.map(id => claims.get(id)), sources: [...new Set([...article.source_ids, ...article.claim_ids.flatMap(id=>claims.get(id).source_ids)])].map(id => sources.get(id)) };
      })().catch(error => { articles.delete(topicId); throw error; }));
      return articles.get(topicId);
    }
    return {areas, areasById, topicToArea, loadArticle, loadArea: async areaId => { const area = areasById.get(areaId); relRequire(area, 'ukjent fordypningsområde'); return Promise.all(area.topicIds.map(id => loadArticle(areaId, id))); }};
  }

  const PHILOSOPHY_DIR = 'data/fagverk/filosofi';
  const philosophyRequire=(ok,msg)=>{if(!ok)throw new Error(`Filosofi: ${msg}`);};
  const philosophySame=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  async function loadPhilosophyArticles(model) {
    const [registry,completion,sourceRegistry]=await Promise.all(['filosofi_article_registry_v1.json','filosofi_completion_v1.json','filosofi_sources_v1.json'].map(name=>fetchJson(`${PHILOSOPHY_DIR}/${name}`)));
    philosophyRequire(registry.schema==='history_go_fagverk_filosofi_article_registry_v1'&&registry.subject_id==='filosofi'&&registry.status==='complete'&&registry.editorial_quality==='university_depth_reviewed'&&registry.sources_file===`${PHILOSOPHY_DIR}/filosofi_sources_v1.json`, 'ugyldig artikkelregister');
    philosophyRequire(completion.schema==='history_go_fagverk_filosofi_completion_v1'&&completion.subject_id==='filosofi'&&completion.status==='complete'&&completion.complete_ready===true&&completion.editorial_quality==='university_depth_reviewed'&&completion.reviewed_article_count===68&&completion.remaining_university_review_count===0&&completion.standalone_article_count===68&&completion.chapter_count===20&&completion.canonical_domain_count===20&&completion.canonical_emne_count===68&&completion.canonical_method_count===34&&completion.canonical_concept_count===204&&completion.total_claim_count===428&&completion.source_registration_count===110,'sluttporten er ikke bestått');
    philosophyRequire(sourceRegistry.schema==='history_go_fagverk_filosofi_sources_v1'&&sourceRegistry.subject_id==='filosofi','ugyldig kilderegister');
    const sourceById=new Map();for(const s of CORE.list(sourceRegistry.sources)){philosophyRequire(typeof s.id==='string'&&/^[a-z0-9_-]+$/.test(s.id)&&s.title&&s.publisher&&s.use&&/^https:\/\//i.test(s.url)&&!sourceById.has(s.id),'ugyldig kilde-ID');sourceById.set(s.id,s);}
    philosophyRequire(sourceById.size===completion.source_registration_count&&model.emners.length===68&&model.domains.length===20&&model.chapters.length===20&&model.methods.length===34,'canonical dekning avviker');
    const byId=new Map();const conceptIds=new Set();
    for(const row of CORE.list(registry.articles)){
      const emne=model.emnersById.get(row.id);
      philosophyRequire(emne&&/^em_filosofi_[a-z0-9_]+$/.test(row.id)&&!byId.has(row.id)&&row.file===`${PHILOSOPHY_DIR}/articles/${row.id}.json`&&row.title===emne.title&&row.domain_id===emne.domainId&&row.editorial_quality==='university_depth_reviewed'&&philosophySame(row.concept_ids,emne.source.core_concepts)&&row.word_count>=completion.minimum_words_per_article&&row.claim_count>=5&&CORE.list(row.source_ids).length>=3&&row.source_ids.every(id=>sourceById.has(id)),'ugyldig artikkelpeker');
      byId.set(row.id,row);row.concept_ids.forEach(id=>conceptIds.add(id));
    }
    philosophyRequire(byId.size===68&&conceptIds.size===204&&[...byId.values()].reduce((n,r)=>n+r.word_count,0)===completion.total_word_count&&[...byId.values()].reduce((n,r)=>n+r.claim_count,0)===428,'ufullstendig artikkeldekning');
    const chapterArticleIds=new Map(),covered=new Set();
    for(const c of CORE.list(registry.chapters)){const ch=model.chaptersById.get(c.id);philosophyRequire(ch&&c.title===ch.title&&c.file===ch.file&&c.primary_domain_id===ch.primaryDomainId&&philosophySame(c.article_ids,ch.source.article_ids)&&philosophySame(c.emne_ids,ch.emneIds)&&philosophySame(c.article_ids,c.emne_ids)&&!chapterArticleIds.has(c.id),'ugyldig kapittelkobling');for(const id of c.article_ids){philosophyRequire(byId.get(id)?.domain_id===ch.primaryDomainId&&!covered.has(id),'ugyldig eller duplisert kapittelemne');covered.add(id);}chapterArticleIds.set(c.id,c.article_ids);}
    philosophyRequire(chapterArticleIds.size===20&&covered.size===68,'ufullstendig kapitteldekning');
    const cache=new Map();
    async function loadArticle(id){
      const meta=byId.get(id),emne=model.emnersById.get(id);philosophyRequire(meta&&emne,'ukjent emneartikkel');
      if(!cache.has(id))cache.set(id,(async()=>{
        const a=await fetchJson(meta.file);
        philosophyRequire(a.schema==='history_go_fagverk_filosofi_article_v1'&&a.subject_id==='filosofi'&&a.id===id&&a.domain_id===emne.domainId&&a.title===emne.title&&a.canonical_definition===emne.definition&&a.status==='complete'&&a.editorial_quality==='university_depth_reviewed'&&a.quality?.review_state==='university_depth_reviewed'&&a.quality?.reviewed_against_university_gate===true&&a.quality?.source_integrity?.state==='reviewed'&&a.university_quality?.review_status==='reviewed','artikkelidentitet eller faglig review avviker');
        philosophyRequire(philosophySame(a.concept_ids,meta.concept_ids)&&philosophySame(a.method_ids,emne.source.method_ids)&&a.method_ids.every(mid=>model.methodsById.has(mid))&&philosophySame(a.theory_hook_ids,emne.source.theory_hook_ids)&&philosophySame(a.source_ids,meta.source_ids),'artikkelens canonicale koblinger avviker');
        const sectionIds=['problem','begreper','argument','uenighet','teorihistorie','metode','case','kilder','avgrensning'];
        philosophyRequire(philosophySame(CORE.list(a.sections).map(s=>s.id),sectionIds)&&a.sections.every(s=>typeof s.title==='string'&&s.title&&Array.isArray(s.paragraphs)&&s.paragraphs.length&&s.paragraphs.every(p=>typeof p==='string'&&p.trim())),'ufullstendig artikkelprosa');
        const paragraphs=a.sections.flatMap(s=>s.paragraphs);philosophyRequire(paragraphs.join(' ').trim().split(/\s+/).length===meta.word_count,'artikkelens faktiske ordmengde avviker');
        const claimIds=new Set(),articleSources=new Set(a.source_ids);philosophyRequire(CORE.list(a.claims).length===meta.claim_count,'artikkelens claimantall avviker');
        for(const c of a.claims){philosophyRequire(typeof c.id==='string'&&c.id.startsWith(`${id}_claim_`)&&!claimIds.has(c.id)&&c.text&&c.type&&CORE.list(c.source_ids).length>=2&&c.source_ids.every(s=>articleSources.has(s)&&sourceById.has(s)),'ugyldig påstands- eller kildekobling');claimIds.add(c.id);}
        return {article:a,sources:a.source_ids.map(s=>sourceById.get(s))};
      })().catch(err=>{cache.delete(id);throw err;}));return cache.get(id);
    }
    return {byId,chapterArticleIds,loadArticle};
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

        const model = CORE.normalizeSubject({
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
        if (id === 'religion') { try { model.university = await loadReligionUniversity(model); } catch (error) { model.universityError = error.message; } }
        if(id==='filosofi'){try{model.philosophyArticles=await loadPhilosophyArticles(model);}catch(error){model.philosophyArticleError=error.message;}}
        return model;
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

  global.HGFagverkSubjectModel = {
    PATHS,
    PROJECT_ROOT,
    loadControls,
    load,
    readProgress,
    subjectUrl,
    domainUrl,
    emneUrl,
    chapterUrl,
    placePageUrl
  };
})(window);
