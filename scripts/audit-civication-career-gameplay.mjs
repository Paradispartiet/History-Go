#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const POLICY_PATH = 'data/Civication/careerGameplayPolicy.json';
const CATEGORY_CONTRACT_PATH = 'data/categories/category_contract.json';
const MATRIX_PATH = 'data/Civication/careerGameplayMatrix.json';
const REPORT_PATH = 'reports/civication-career-gameplay-matrix.md';
const MAIL_TYPES = ['job', 'people', 'conflict', 'story', 'event', 'micro', 'followup', 'knowledge', 'consequence'];
const LEVEL_SCORE = { missing: 0, partial: 1, complete: 2 };

const roleAliases = new Map([
  ['by/arealplanlegger', 'by_radgiver_plan'],
  ['by/arkitekt', 'by_arkitekt'],
  ['by/prosjektleder_byutvikling', 'by_prosjektleder'],
  ['by/saksbehandler_plan_bygg', 'by_saksbehandler'],
  ['by/studentassistent', 'by_assistent'],
  ['naeringsliv/ekspeditor_butikkmedarbeider', 'ekspeditor'],
  ['naeringsliv/formann_arbeidsleder', 'formann'],
  ['naeringsliv/kapitalforvalter', 'mellomleder'],
  ['naeringsliv/okonomi_og_administrasjonsmedarbeider', 'administrasjonsmedarbeider'],
  ['sport/aktiv_utover', 'sport_utover'],
  ['sport/idrettslegende', 'sport_legende'],
  ['sport/kaptein', 'sport_kaptein'],
  ['sport/sportssjef', 'sport_sportsledelse'],
  ['sport/trener', 'sport_trener']
]);
const planAliases = new Map([
  ['naeringsliv/kapital_og_eierskap', 'mellomleder']
]);

function abs(rel) { return path.join(repoRoot, rel); }
function exists(rel) { return fs.existsSync(abs(rel)); }
function readJson(rel) { return JSON.parse(fs.readFileSync(abs(rel), 'utf8')); }
function walk(rel) {
  if (!exists(rel)) return [];
  return fs.readdirSync(abs(rel), { withFileTypes: true }).flatMap((entry) => {
    const next = path.posix.join(rel, entry.name);
    return entry.isDirectory() ? walk(next) : [next];
  });
}
function uniq(values) { return [...new Set(values.filter(Boolean).map(String))].sort((a, b) => a.localeCompare(b, 'nb')); }
function asArray(value) { return Array.isArray(value) ? value : (value ? [value] : []); }
function nonEmpty(value) {
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value && typeof value === 'object' && Object.keys(value).length);
}
function flattenObjects(value, out = []) {
  if (Array.isArray(value)) value.forEach((item) => flattenObjects(item, out));
  else if (value && typeof value === 'object') {
    out.push(value);
    Object.values(value).forEach((item) => flattenObjects(item, out));
  }
  return out;
}
function mailCount(rel) {
  if (!exists(rel)) return 0;
  const objects = flattenObjects(readJson(rel));
  return objects.filter((item) => item && item.id && (Array.isArray(item.choices) || item.subject || item.title)).length;
}
function evidence(level, paths = [], note = '') {
  return { level, evidence: uniq(paths), note };
}
function component(level, paths, note) {
  if (!Object.hasOwn(LEVEL_SCORE, level)) throw new Error(`Unknown component level: ${level}`);
  return evidence(level, paths, note);
}
function matchesRoleFileSlug(fileSlug, values) {
  const normalizedSlug = String(fileSlug || '').toLowerCase().replace(/_/g, '-');
  return values.some((value) => {
    const needle = String(value || '').toLowerCase().replace(/_/g, '-');
    if (!needle) return false;
    const escaped = needle.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
    return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(normalizedSlug);
  });
}

function matchesRoleText(text, values) {
  const lower = text.toLowerCase();
  return values.some((value) => {
    const needle = String(value || '').toLowerCase();
    if (!needle) return false;
    return lower.includes(`'${needle}'`) || lower.includes(`"${needle}"`) || lower.includes(`/${needle}`) || lower.includes(`${needle}_`);
  });
}
function normalizeCareerRules(raw) {
  return Array.isArray(raw) ? { careers: raw, global_rules: {} } : raw;
}
function applyOverlays(badges) {
  const indexPath = 'data/Civication/badgeCareerContracts/index.json';
  if (!exists(indexPath)) return;
  for (const rel of readJson(indexPath).files || []) {
    if (!exists(rel)) continue;
    const overlay = readJson(rel);
    const badge = badges.get(String(overlay.badge_id || ''));
    if (!badge) continue;
    for (const patch of overlay.tiers || []) {
      const tier = (badge.tiers || []).find((candidate) => candidate.label === patch.label);
      if (!tier) continue;
      for (const key of ['life_position', 'career_offer', 'career_unlock']) if (patch[key]) tier[key] = patch[key];
    }
  }
}

const policy = readJson(POLICY_PATH);
const categoryContract = readJson(CATEGORY_CONTRACT_PATH);
const canonicalCategories = new Set(categoryContract.runtimeCategories || []);
if (!canonicalCategories.size) throw new Error('Category contract exposes no canonical runtime categories.');
const contractComponents = policy.contract_components || [];
const careerExclusionRows = policy.career_exclusions || [];
const careerExclusions = new Map(careerExclusionRows.map((row) => [`${row.category}/${row.role_scope}`, row]));
if (careerExclusions.size !== careerExclusionRows.length) throw new Error('careerGameplayPolicy has duplicate career_exclusions.');
const worlds = new Map();
function upsert(category, roleScope, source, extra = {}) {
  category = String(category || '').trim();
  roleScope = String(roleScope || '').trim();
  if (!category || !roleScope) return null;
  const key = `${category}/${roleScope}`;
  if (!worlds.has(key)) worlds.set(key, { key, category, role_scope: roleScope, declared_by: [], badge_titles: [], role_ids: [] });
  const world = worlds.get(key);
  if (source) world.declared_by.push(source);
  world.badge_titles.push(...(extra.badge_titles || []));
  world.role_ids.push(...(extra.role_ids || []));
  return world;
}

const mappingData = readJson('data/Civication/badgeRoleMappings.json');
for (const [category, career] of Object.entries(mappingData.careers || {})) {
  for (const [scope, role] of Object.entries(career.roles || {})) {
    upsert(category, scope, 'badgeRoleMappings', { badge_titles: role.badge_titles, role_ids: [role.role_id] });
  }
}

const grammarFiles = walk('data/Civication/workGrammars').filter((rel) => rel.endsWith('.json'));
const grammars = new Map();
const grammarRows = [];
for (const rel of grammarFiles) {
  const json = readJson(rel);
  const category = String(json.category || rel.split('/').at(-2));
  const scope = String(json.role_scope || path.basename(rel, '.json'));
  const binding = json.badge_binding || {};
  grammarRows.push({
    key: `${category}/${scope}`,
    category,
    scope,
    rel,
    json,
    badge_titles: [...(binding.badge_titles || []), binding.tier_label],
    role_ids: [json.role_id].filter(Boolean)
  });
}

const plans = new Map();
for (const rel of walk('data/Civication/mailPlans').filter((file) => file.endsWith('.json'))) {
  const json = readJson(rel);
  const category = String(json.category || rel.split('/').at(-2));
  const rawScope = String(json.role_scope || path.basename(rel, '.json').replace(/_plan$/, ''));
  const scope = planAliases.get(`${category}/${rawScope}`) || rawScope;
  const key = `${category}/${scope}`;
  plans.set(key, { rel, json });
  upsert(category, scope, 'mailPlan', { role_ids: [json.role_id] });
}

const practiceRegistry = readJson('data/Civication/praksisfortellinger_registry.json');
const practiceByKey = new Map();
for (const role of practiceRegistry.roles || []) {
  const category = String(role.domain || role.category || '');
  const scope = String(role.role_scope || role.role_id || '');
  const key = `${category}/${scope}`;
  practiceByKey.set(key, role);
  upsert(category, scope, 'practiceRegistry', { role_ids: [role.role_id] });
}

const lifeManifest = readJson('data/Civication/lifestory/manifest.json');
const lifeByKey = new Map();
for (const [lifeId, role] of Object.entries(lifeManifest.roles || {})) {
  if (role.system_role === true) continue;
  const category = String(role.badge_id || role.legacy_namespace || '');
  const scope = String(role.role_scope || lifeId);
  const key = `${category}/${scope}`;
  lifeByKey.set(key, { id: lifeId, ...role });
  upsert(category, scope, role.content_only ? 'lifeStoryContentOnly' : 'lifeStory', { badge_titles: role.badge_titles, role_ids: [lifeId] });
}

// FWG scopes can be broader production blueprints than the runtime scopes that
// already own mail plans. Attach those blueprints to matching runtime worlds by
// exact Badge-title overlap instead of counting the same work twice.
const sharedGrammarsByKey = new Map();
for (const row of grammarRows) {
  if (worlds.has(row.key)) {
    grammars.set(row.key, row);
    const world = worlds.get(row.key);
    world.declared_by.push('workGrammar');
    world.badge_titles.push(...row.badge_titles);
    world.role_ids.push(...row.role_ids);
    continue;
  }
  const rowTitles = new Set(row.badge_titles.filter(Boolean).map(String));
  const matches = [...worlds.values()].filter((world) => world.category === row.category && world.badge_titles.some((title) => rowTitles.has(String(title))));
  if (matches.length) {
    for (const world of matches) {
      if (!sharedGrammarsByKey.has(world.key)) sharedGrammarsByKey.set(world.key, []);
      sharedGrammarsByKey.get(world.key).push(row);
      world.declared_by.push('sharedWorkGrammar');
    }
    continue;
  }
  grammars.set(row.key, row);
  upsert(row.category, row.scope, 'workGrammar', { badge_titles: row.badge_titles, role_ids: row.role_ids });
}

const modelManifest = readJson('data/Civication/roleModels/manifest.json');
const missingModelFiles = (modelManifest.files || []).filter((rel) => !exists(rel));
if (missingModelFiles.length) throw new Error(`roleModels manifest has missing files: ${missingModelFiles.join(', ')}`);
const models = (modelManifest.files || []).map((rel) => ({ rel, json: readJson(rel) }));

// Psykologrommet is a read-only learning surface, not a playable career role.
// Its quizzes/theory/tools tests must never count as evidence that a career work world
// has runtime coverage, even when text mentions the psychology badge/role ID.
const testFiles = walk('tests').filter((rel) =>
  /^tests\/civication-.*\.test\.js$/.test(rel) &&
  !/^tests\/civication-psychology-room-/.test(rel) &&
  // Commute address/route tests are private logistics, not career gameplay evidence.
  rel !== 'tests/civication-personal-routes.test.js' &&
  // ORS routing contract exercises private logistics, never career progression.
  rel !== 'tests/civication-road-router.test.js' &&
  // Routing to an external restaurant does not prove career role gameplay.
  rel !== 'tests/civication-restaurant-detours.test.js' &&
  // Geometric Fysen dining corridor screening is not career competency evidence.
  rel !== 'tests/civication-fysen-route-corridor.test.js' &&
  // Public Fysen menu discovery is retail browsing, not role gameplay evidence.
  rel !== 'tests/civication-fysen-public-menus.test.js' &&
  // City-only public restaurant lookup and its UI are not career progression.
  rel !== 'tests/civication-fysen-live-restaurants.test.js' &&
  rel !== 'tests/civication-fysen-nearby-ui.test.js' &&
  // Wave-A narrative integration verifies the shared inbox and historical
  // personal choices. Mentions of a career in its fixture are not evidence
  // that the career's workday or competency gameplay is implemented.
  !/^tests\/civication-wave-a-(inbox-integration|transition-safety)\.test\.js$/.test(rel) &&
  // Life Story UI recovery exercises narrative saves and job selection,
  // not the role's workday/competency engine. Keep that boundary explicit.
  rel !== 'tests/civication-lifestory-player-journey.test.js' &&
  // These unemployed-story chronology tests mention other roles only as negative-scope
  // controls; they do not prove any employed role's workday or competence.
  !/^tests\/civication-authored-(life-phase-mail|phase-elapsed)\.test\.js$/.test(rel) &&
  // Narrative ending tests cover epilogues, not a role's daily career gameplay.
  // Incidental role mentions must not become career-test evidence.
  rel !== 'tests/civication-lifestory-endings.test.js' &&
  // Cross-role portrait rights and fallback rendering do not prove career gameplay.
  rel !== 'tests/civication-portrait-rights.test.js' &&
  // Audiobook playback does not demonstrate independent career gameplay.
  rel !== 'tests/civication-audio-letter-voice.test.js' &&
  // NOK salary/tax projections are finance tests, not authored role gameplay.
  rel !== 'tests/civication-nok-multiple-jobs.test.js' &&
  // Vitality narrative tests are not proof of independent career workday gameplay.
  !/^tests\/civication-lifestory-vitality-/.test(rel)
);
const testTexts = testFiles.map((rel) => ({ rel, text: fs.readFileSync(abs(rel), 'utf8') }));
const globalRuntimeTests = [
  'tests/civication-job-offer-eligibility-ui.test.js',
  'tests/civication-daily-gameplay-loop.test.js',
  'tests/civication-day-roll-new-day.test.js',
  'tests/civication-day-progression-day-end.test.js',
  'tests/civication-economy-snapshot.test.js',
  'tests/civication-career-outcomes.test.js'
].filter(exists);

const badgeIndex = readJson('data/badges/index.json');
const badges = new Map();
for (const rel of badgeIndex.files || []) {
  const badge = readJson(rel);
  badges.set(String(badge.id || ''), badge);
}
applyOverlays(badges);
const careerAuditPolicy = readJson('data/Civication/badgeCareerAuditPolicy.json');
const careerPolicies = new Map();
for (const [badgeId, rows] of Object.entries(careerAuditPolicy.badges || {})) {
  for (const raw of rows || []) {
    const [title, kind, offer_policy, action, qualification_ids = []] = raw;
    careerPolicies.set(`${badgeId}/${title}`, { kind, offer_policy, action, qualification_ids });
  }
}
const careerRulesRaw = normalizeCareerRules(readJson('data/Civication/hg_careers.json'));
const careerRules = new Map((careerRulesRaw.careers || []).map((career) => [String(career.career_id || ''), career]));
const knowledgeRequirements = readJson('data/Civication/jobKnowledgeRequirements.json');

for (const world of worlds.values()) {
  world.declared_by = uniq(world.declared_by);
  world.badge_titles = uniq(world.badge_titles);
  world.role_ids = uniq(world.role_ids);
  const grammar = grammars.get(world.key) || null;
  const sharedGrammars = sharedGrammarsByKey.get(world.key) || [];
  const grammarEvidence = grammar ? [grammar] : sharedGrammars;
  const grammarPaths = grammarEvidence.map((item) => item.rel);
  const plan = plans.get(world.key) || null;
  const practice = practiceByKey.get(world.key) || null;
  const life = lifeByKey.get(world.key) || null;
  const lifePaths = life ? uniq([life.role, life.threads, life.scenes]).filter(exists) : [];
  const lifeObjects = lifePaths.flatMap((rel) => flattenObjects(readJson(rel)));

  const matchingModels = models.filter(({ rel, json }) => {
    const category = String(json.category || rel.split('/').at(-2));
    if (category !== world.category) return false;
    const slug = path.basename(rel, '.json');
    const scope = roleAliases.get(`${category}/${slug}`) || String(json.role_scope || slug);
    return scope === world.role_scope || world.role_ids.includes(String(json.role_id || ''));
  });
  for (const model of matchingModels) {
    world.role_ids.push(model.json.role_id);
    const title = String(model.json.title || '');
    if ((badges.get(world.category)?.tiers || []).some((tier) => tier.label === title)) world.badge_titles.push(title);
  }
  world.role_ids = uniq(world.role_ids);
  world.badge_titles = uniq(world.badge_titles);
  const roleTests = testTexts.filter(({ rel, text }) => {
    const fileSlug = path.basename(rel).toLowerCase();
    if (fileSlug.endsWith('-life-position-readiness.test.js') || fileSlug.endsWith('-authored-depth.test.js')) return false;
    const values = [world.role_scope, ...world.role_ids];
    return matchesRoleFileSlug(fileSlug, values) || matchesRoleText(text, values);
  }).map(({ rel }) => rel);

  const mailFamilies = {};
  for (const type of MAIL_TYPES) {
    const rel = `data/Civication/mailFamilies/${world.category}/${type}/${world.role_scope}_${type}.json`;
    const count = mailCount(rel);
    mailFamilies[type] = { path: exists(rel) ? rel : null, count };
  }
  const availableMailTypes = MAIL_TYPES.filter((type) => mailFamilies[type].count > 0);
  const grammarJson = grammar?.json || sharedGrammars[0]?.json || {};
  const planJson = plan?.json || {};
  const modelJsons = matchingModels.map((model) => model.json);
  const modelPaths = matchingModels.map((model) => model.rel);
  const practiceWeeks = uniq((practice?.packages || []).map((item) => item.week).filter(Number.isFinite));
  const practiceTests = uniq([...(practice?.flow_tests || []), ...(practice?.packages || []).map((item) => item.test_file)]).filter(exists);
  const allRoleTests = uniq([...roleTests, ...practiceTests]);
  const allObjects = flattenObjects({ grammar: grammarJson, plan: planJson, models: modelJsons });
  const hasChoiceAxes = allObjects.some((item) => item.choice_axis || item.consequence_axis || item.required_axes || item.quality_axes || item.competence_axes);
  const storyCount = Array.isArray(grammarJson.practice_stories) ? grammarJson.practice_stories.length : 0;
  const storyWorld = grammarJson.story_world || grammarJson.work_world || {};
  const relatedPeople = [
    ...(grammarJson.actor_grammar || []),
    ...(storyWorld.relationship_web || []),
    ...modelJsons.flatMap((model) => model.related_people || model.person_map || []),
    ...lifeObjects.filter((item) => item.person_id || item.personer || item.people || item.npc_id)
  ];
  const relatedPlaces = [
    ...(grammarJson.place_grammar || []),
    ...modelJsons.flatMap((model) => model.related_places || []),
    ...modelJsons.flatMap((model) => asArray(model.work_life?.workplaces || model.work_life?.workplace_types || model.work_life?.places)),
    ...(grammarJson.practice_stories || []).filter((story) => story.place_id),
    ...lifeObjects.filter((item) => item.place_id || item.workplace || item.location_id || item.sted)
  ];
  const knowledgeContent = nonEmpty(grammarJson.knowledge_dependencies) || nonEmpty(grammarJson.fag_bindings) || modelJsons.some((model) => nonEmpty(model.required_knowledge));
  const qualityContent = nonEmpty(grammarJson.quality_axes) || nonEmpty(grammarJson.mail_generation_contract?.required_axes) || modelJsons.some((model) => nonEmpty(model.competence_axes)) || nonEmpty(practice?.expected_signals);
  const authorityContent = nonEmpty(grammarJson.authority_boundary) || modelJsons.some((model) => nonEmpty(model.authority_boundary));
  const careerPaths = modelJsons.map((model) => model.career_path).filter(Boolean);
  const hasProgressionContent = nonEmpty(grammarJson.badge_binding?.progression_to) || careerPaths.some((item) => nonEmpty(item.progression_to) || nonEmpty(item.possible_promotions));
  const hasExitContent = careerPaths.some((item) => nonEmpty(item.possible_exits)) || nonEmpty(grammarJson.badge_binding?.exit_to);
  const outcomes = planJson.outcome_rules || {};
  const outcomeKeys = Object.keys(outcomes);
  const hasPositiveOutcome = outcomeKeys.some((key) => /promot|master|success|advance/i.test(key));
  const hasNegativeOutcome = outcomeKeys.some((key) => /fire|risk|stagn|fail|collapse/i.test(key));

  const badge = badges.get(world.category);
  const badgeTiers = badge?.tiers || [];
  const tierRows = world.badge_titles.map((title) => {
    let index = badgeTiers.findIndex((tier) => String(tier.label || '') === title);
    if (index < 0) {
      index = badgeTiers.findIndex((tier) => {
        const candidate = tier?.career_unlock || tier?.career_offer || null;
        return String(candidate?.title || '') === title &&
          (!candidate?.role_scope || String(candidate.role_scope) === world.role_scope);
      });
    }
    const tier = index >= 0 ? badgeTiers[index] : null;
    const contract = tier?.career_unlock || tier?.career_offer || null;
    const audit = careerPolicies.get(`${world.category}/${title}`) || null;
    const policyName = String(contract?.policy || audit?.offer_policy || '');
    const salaryBand = Number(contract?.salary_tier);
    const salaryKey = String(Number.isInteger(salaryBand) && salaryBand > 0 ? salaryBand : index + 1);
    const salaryMap = careerRules.get(world.category)?.economy?.salary_by_tier || {};
    return {
      title,
      tier_index: index >= 0 ? index + 1 : null,
      offer_policy: policyName || null,
      entry_valid: index >= 0 && !['not_job', 'review_required'].includes(policyName),
      gate_explicit: ['direct', ''].includes(policyName) || Boolean(contract && contract.policy === policyName),
      salary_key: index >= 0 ? salaryKey : null,
      salary_defined: index >= 0 && Object.hasOwn(salaryMap, salaryKey)
    };
  });
  const validEntryRows = tierRows.filter((row) => row.entry_valid);
  const exactSalaryRows = validEntryRows.filter((row) => row.salary_defined);
  const categorySalary = nonEmpty(careerRules.get(world.category)?.economy?.salary_by_tier);
  const categoryKnowledge = knowledgeRequirements.categories?.[world.category] || null;
  const hasPlan = Boolean(plan && Array.isArray(planJson.sequence) && planJson.sequence.length);
  const hasJobMails = mailFamilies.job.count > 0;
  const hasRoleRuntimeTest = allRoleTests.length > 0;
  const twoWeek = practiceWeeks.includes('1') && practiceWeeks.includes('2');

  const components = {};
  components.entry = validEntryRows.length && validEntryRows.every((row) => row.gate_explicit)
    ? component('complete', ['data/Civication/badgeCareerAuditPolicy.json', 'data/Civication/badgeRoleMappings.json', ...globalRuntimeTests.slice(0, 1)], `${validEntryRows.length} linked career title(s) have an offer policy and gate.`)
    : (world.badge_titles.length ? component('partial', ['data/Civication/badgeCareerAuditPolicy.json'], 'Badge binding exists, but a complete offer/gate path is not proven for every linked title.') : component('missing', [], 'No canonical career title binding.'));
  components.day_one = hasPlan && hasRoleRuntimeTest && (nonEmpty(grammarJson.day_one_contract) || planJson.sequence.length >= 4)
    ? component('complete', [plan.rel, ...allRoleTests], 'Role plan and role-specific test prove a first playable day.')
    : (hasPlan || nonEmpty(grammarJson.day_one_contract) ? component('partial', [plan?.rel, ...grammarPaths], 'Day-one structure exists without a complete role-specific runtime proof.') : component('missing', [], 'No day-one structure.'));
  const loopContent = nonEmpty(grammarJson.work_loops) || nonEmpty(grammarJson.task_grammar) || nonEmpty(grammarJson.task_families);
  components.workday_loop = hasPlan && hasJobMails && hasRoleRuntimeTest && (loopContent || twoWeek)
    ? component('complete', [...grammarPaths, plan?.rel, mailFamilies.job.path, ...allRoleTests], 'Repeatable work content is connected to a tested plan.')
    : (hasPlan || hasJobMails || loopContent ? component('partial', [...grammarPaths, plan?.rel, mailFamilies.job.path], 'Work-loop content exists, but the complete repeatable runtime path is not proven.') : component('missing', [], 'No repeatable work loop.'));
  components.practice_stories = twoWeek
    ? component('complete', ['data/Civication/praksisfortellinger_registry.json', ...practiceTests], `${practiceWeeks.length} registered and tested practice weeks.`)
    : (storyCount || practiceWeeks.length ? component('partial', [...grammarPaths, 'data/Civication/praksisfortellinger_registry.json'], `${storyCount} FWG stories and ${practiceWeeks.length} registered practice week(s).`) : component('missing', [], 'No structured practice stories.'));
  components.people = relatedPeople.length && mailFamilies.people.count
    ? component('complete', [...grammarPaths, ...modelPaths, ...lifePaths, mailFamilies.people.path], 'Named/typed work relationships are used by people mails.')
    : (relatedPeople.length || mailFamilies.people.count ? component('partial', [...grammarPaths, ...modelPaths, ...lifePaths, mailFamilies.people.path], 'People content exists on only one side of the content/runtime boundary.') : component('missing', [], 'No work-world people layer.'));
  components.places = relatedPlaces.length
    ? component('complete', [...grammarPaths, ...modelPaths, ...lifePaths], `${relatedPlaces.length} place/working-surface declarations.`)
    : component('missing', [], 'No concrete workplace or work surface declaration.');
  const requiredTypes = grammarJson.mail_generation_contract?.required_mail_types || MAIL_TYPES;
  const requiredMailComplete = hasPlan && requiredTypes.every((type) => mailFamilies[type]?.count > 0);
  const practiceMailComplete = hasPlan && twoWeek && ['job', 'people', 'conflict', 'story', 'event'].every((type) => mailFamilies[type]?.count > 0);
  components.mail = requiredMailComplete || practiceMailComplete
    ? component('complete', [plan?.rel, ...availableMailTypes.map((type) => mailFamilies[type].path), ...practiceTests], `${availableMailTypes.length}/${MAIL_TYPES.length} standard mail types plus tested plan/practice coverage.`)
    : (hasPlan || availableMailTypes.length ? component('partial', [plan?.rel, ...availableMailTypes.map((type) => mailFamilies[type].path)], `${availableMailTypes.length}/${MAIL_TYPES.length} standard mail types.`) : component('missing', [], 'No role mail/event generation.'));
  components.knowledge = knowledgeContent && (mailFamilies.knowledge.count || categoryKnowledge)
    ? component('complete', [...grammarPaths, ...modelPaths, mailFamilies.knowledge.path, categoryKnowledge ? 'data/Civication/jobKnowledgeRequirements.json' : null], 'Knowledge content is connected to a mail or job-gate surface.')
    : (knowledgeContent || mailFamilies.knowledge.count || categoryKnowledge ? component('partial', [...grammarPaths, ...modelPaths, mailFamilies.knowledge.path, categoryKnowledge ? 'data/Civication/jobKnowledgeRequirements.json' : null], 'Knowledge exists, but its gameplay application is incomplete.') : component('missing', [], 'No functional knowledge layer.'));
  components.quality_axes = qualityContent && hasChoiceAxes
    ? component('complete', [...grammarPaths, ...modelPaths, practice ? 'data/Civication/praksisfortellinger_registry.json' : null], 'Quality/competence axes are declared and connected to choice/consequence fields.')
    : (qualityContent || hasChoiceAxes ? component('partial', [...grammarPaths, ...modelPaths], 'Quality axes exist without a complete choice/consequence binding.') : component('missing', [], 'No quality axes.'));
  components.authority = authorityContent
    ? component('complete', [...grammarPaths, ...modelPaths], 'Explicit authority boundary exists.')
    : (grammarEvidence.length || matchingModels.length ? component('partial', [...grammarPaths, ...modelPaths], 'Role content exists, but authority is not an explicit machine-auditable boundary.') : component('missing', [], 'No authority/mandate model.'));
  const consequenceRuntime = (mailFamilies.consequence.count && mailFamilies.followup.count) || (twoWeek && practiceTests.length);
  components.consequences = consequenceRuntime && hasRoleRuntimeTest
    ? component('complete', [mailFamilies.consequence.path, mailFamilies.followup.path, ...allRoleTests], 'Later consequence/follow-up path is role-tested.')
    : (mailFamilies.consequence.count || mailFamilies.followup.count || twoWeek || outcomeKeys.length ? component('partial', [mailFamilies.consequence.path, mailFamilies.followup.path, plan?.rel, ...practiceTests], 'Consequence content exists without the full role-specific follow-up proof.') : component('missing', [], 'No consequence model.'));
  components.performance = hasPositiveOutcome && hasNegativeOutcome && hasRoleRuntimeTest
    ? component('complete', [plan?.rel, ...allRoleTests, 'tests/civication-career-outcomes.test.js'], 'Positive and negative outcomes are defined and role-tested.')
    : (outcomeKeys.length || nonEmpty(practice?.expected_signals) ? component('partial', [plan?.rel, practice ? 'data/Civication/praksisfortellinger_registry.json' : null], 'Performance signals/outcomes exist without a complete tested evaluation.') : component('missing', [], 'No performance evaluation.'));
  components.economy = validEntryRows.length && exactSalaryRows.length === validEntryRows.length
    ? component('complete', ['data/Civication/hg_careers.json', 'data/badges/index.json', 'tests/civication-economy-snapshot.test.js'], `Exact salary exists for all ${validEntryRows.length} linked career title(s).`)
    : (categorySalary ? component('partial', ['data/Civication/hg_careers.json'], `Category salary exists, but ${validEntryRows.length - exactSalaryRows.length} linked title(s) lack an exact salary entry.`) : component('missing', [], 'No salary rule.'));
  components.progression = hasProgressionContent && hasPositiveOutcome && hasRoleRuntimeTest
    ? component('complete', [...grammarPaths, ...modelPaths, plan?.rel, 'tests/civication-career-outcomes.test.js'], 'Career path and positive runtime outcome are both present.')
    : (hasProgressionContent || hasPositiveOutcome ? component('partial', [...grammarPaths, ...modelPaths, plan?.rel], 'Progression exists as content or outcome, not a complete transition path.') : component('missing', [], 'No progression path.'));
  components.exit = hasExitContent && hasNegativeOutcome && hasRoleRuntimeTest
    ? component('complete', [...modelPaths, plan?.rel, 'tests/civication-career-outcomes.test.js'], 'Exit destinations and negative runtime outcome are both present.')
    : (hasExitContent || hasNegativeOutcome ? component('partial', [...modelPaths, plan?.rel], 'Exit exists as content or outcome, not a complete transition path.') : component('missing', [], 'No exit/job-change path.'));

  const runtimeRequirements = policy.playable_requirements.runtime_gate_components || [];
  const runtimeGate = runtimeRequirements.every((name) => components[name]?.level === 'complete');
  const missingComponents = contractComponents.filter((name) => components[name]?.level === 'missing');
  const allComplete = contractComponents.every((name) => components[name]?.level === 'complete');
  const lifeComplete = Boolean(life && life.content_only !== true);
  const referenceDepth = Math.max(storyCount, twoWeek ? (practice?.packages || []).reduce((sum, item) => sum + Number(item.expected_job_threads || 0) + Number(item.expected_private_threads || 0), 0) : 0);
  let status;
  if (!hasPlan && !availableMailTypes.length) status = 'architecture_only';
  else if (runtimeGate && !missingComponents.length) status = 'playable';
  else status = 'partial';
  if (allComplete && lifeComplete && twoWeek && referenceDepth >= Number(policy.reference_requirements.minimum_practice_story_count || 12)) status = 'reference_complete';

  world.status = status;
  world.role_ids = uniq(world.role_ids);
  world.badge_titles = uniq(world.badge_titles);
  world.artifacts = {
    role_models: modelPaths,
    work_grammar: grammar?.rel || null,
    shared_work_grammars: sharedGrammars.map((item) => item.rel),
    mail_plan: plan?.rel || null,
    mail_families: Object.fromEntries(MAIL_TYPES.map((type) => [type, mailFamilies[type]])),
    role_tests: allRoleTests,
    life_story: life ? { id: life.id, content_only: life.content_only === true, paths: lifePaths } : null
  };
  world.audit = {
    components,
    runtime_gate: runtimeGate,
    missing_components: missingComponents,
    complete_components: contractComponents.filter((name) => components[name]?.level === 'complete'),
    practice_story_count: storyCount,
    practice_weeks: practiceWeeks,
    reference_depth: referenceDepth,
    life_story_complete: lifeComplete,
    salary: { linked_titles: validEntryRows.length, exact_titles: exactSalaryRows.length, rows: tierRows }
  };
}

const auditedWorlds = [...worlds.values()].sort((a, b) => a.category.localeCompare(b.category) || a.role_scope.localeCompare(b.role_scope));
const duplicateKeys = auditedWorlds.map((world) => world.key).filter((key, index, all) => all.indexOf(key) !== index);
if (duplicateKeys.length) throw new Error(`Duplicate work worlds: ${uniq(duplicateKeys).join(', ')}`);

const supportWorlds = auditedWorlds.filter((world) => !canonicalCategories.has(world.category));
const sortedWorlds = auditedWorlds.filter((world) => canonicalCategories.has(world.category));
const excludedWorlds = sortedWorlds.filter((world) => careerExclusions.has(world.key));
const careerWorlds = sortedWorlds.filter((world) => !careerExclusions.has(world.key));
for (const exclusion of careerExclusionRows) {
  const key = `${exclusion.category}/${exclusion.role_scope}`;
  const world = sortedWorlds.find((candidate) => candidate.key === key);
  if (!world) throw new Error(`${key}: career_exclusion points to an undiscovered world`);
  if (!canonicalCategories.has(world.category)) throw new Error(`${key}: noncanonical category belongs in support_worlds, not career_exclusions`);
  if ((policy.reference_roles || []).some((row) => `${row.category}/${row.role_scope}` === key)) throw new Error(`${key}: reference role cannot be career-excluded`);
  if ((policy.pilot_worlds || []).some((row) => `${row.category}/${row.role_scope}` === key)) throw new Error(`${key}: pilot world cannot be career-excluded`);
  if (!Array.isArray(exclusion.authority_refs) || !exclusion.authority_refs.length || exclusion.authority_refs.some((rel) => !exists(rel))) throw new Error(`${key}: career_exclusion must have existing authority_refs`);
  if (exclusion.classification === 'life_position_not_job') {
    if (!world.badge_titles.length || world.audit.salary.rows.some((row) => row.offer_policy !== 'not_job' || row.entry_valid)) throw new Error(`${key}: life_position_not_job contradicts Badge career policy`);
    const badge = badges.get(world.category);
    for (const title of world.badge_titles) {
      const tier = (badge?.tiers || []).find((candidate) => String(candidate.label || '') === title);
      if (!tier?.life_position || tier.life_position.employment_independent !== true || tier.career_offer || tier.career_unlock) throw new Error(`${key}: ${title} is not a pure employment-independent life position`);
    }
  } else if (exclusion.classification === 'unbound_legacy_role') {
    if (world.badge_titles.length || world.audit.salary.rows.length) throw new Error(`${key}: unbound_legacy_role unexpectedly owns a career title`);
  } else {
    throw new Error(`${key}: unknown career_exclusion classification ${exclusion.classification}`);
  }
  const contentStatus = world.status;
  world.status = 'not_applicable';
  world.career_exclusion = {
    classification: exclusion.classification,
    reason: exclusion.reason,
    authority_refs: uniq(exclusion.authority_refs),
    content_status_before_exclusion: contentStatus
  };
}
for (const world of supportWorlds) {
  if (world.declared_by.includes('badgeRoleMappings')) throw new Error(`${world.key}: noncanonical category cannot own a Badge career mapping`);
}
for (const world of careerWorlds) {
  if (world.status === 'playable' && !world.audit.runtime_gate) throw new Error(`${world.key}: playable without runtime gate`);
  if (world.status === 'reference_complete' && (!world.audit.runtime_gate || !world.audit.life_story_complete || world.audit.complete_components.length !== contractComponents.length)) throw new Error(`${world.key}: invalid reference_complete classification`);
}
const supportRows = supportWorlds.map((world) => ({
  key: world.key,
  category: world.category,
  role_scope: world.role_scope,
  declared_by: world.declared_by,
  role_ids: world.role_ids,
  career_status: 'not_applicable',
  reason: world.artifacts.life_story?.content_only ? 'content_only_legacy_namespace' : 'noncanonical_category',
  content_only_life_story: Boolean(world.artifacts.life_story?.content_only)
}));
const noncareerRows = excludedWorlds.map((world) => ({
  key: world.key,
  category: world.category,
  role_scope: world.role_scope,
  declared_by: world.declared_by,
  badge_titles: world.badge_titles,
  role_ids: world.role_ids,
  career_status: 'not_applicable',
  classification: world.career_exclusion.classification,
  reason: world.career_exclusion.reason,
  authority_refs: world.career_exclusion.authority_refs,
  content_status_before_exclusion: world.career_exclusion.content_status_before_exclusion
}));

const counts = Object.fromEntries((policy.status_order || []).map((status) => [status, careerWorlds.filter((world) => world.status === status).length]));
const componentDebt = Object.fromEntries(contractComponents.map((name) => [name, {
  complete: careerWorlds.filter((world) => world.audit.components[name].level === 'complete').length,
  partial: careerWorlds.filter((world) => world.audit.components[name].level === 'partial').length,
  missing: careerWorlds.filter((world) => world.audit.components[name].level === 'missing').length
}]));
const matrix = {
  schema: 'civication_career_gameplay_matrix_v1',
  version: 1,
  generated_by: 'scripts/audit-civication-career-gameplay.mjs',
  policy: POLICY_PATH,
  summary: {
    discovered_worlds: auditedWorlds.length,
    work_worlds: sortedWorlds.length,
    career_worlds: careerWorlds.length,
    noncareer_worlds: noncareerRows.length,
    support_worlds: supportRows.length,
    statuses: counts,
    runtime_gate_pass: careerWorlds.filter((world) => world.audit.runtime_gate).length,
    life_story_complete: careerWorlds.filter((world) => world.audit.life_story_complete).length,
    component_debt: componentDebt
  },
  worlds: sortedWorlds,
  noncareer_worlds: noncareerRows,
  support_worlds: supportRows
};

function esc(value) { return String(value ?? '—').replaceAll('|', '\\|').replaceAll('\n', '<br>'); }
function mdReport() {
  const lines = ['# Civication Career Gameplay Matrix', '', 'Generated by `node scripts/audit-civication-career-gameplay.mjs --write`. Canonical intent lives in `data/Civication/careerGameplayPolicy.json`.', '', '## Summary', ''];
  lines.push(`- Discovered work/support worlds: **${matrix.summary.discovered_worlds}**`);
  lines.push(`- Canonical-category world inventory: **${matrix.summary.work_worlds}**`);
  lines.push(`- Career gameplay worlds eligible for rollout: **${matrix.summary.career_worlds}**`);
  lines.push(`- Canonical non-career worlds excluded from rollout: **${matrix.summary.noncareer_worlds}**`);
  lines.push(`- Noncanonical support worlds excluded from rollout: **${matrix.summary.support_worlds}**`);
  for (const status of policy.status_order || []) lines.push(`- ${status}: **${counts[status] || 0}**`);
  lines.push(`- Runtime gameplay gate passed: **${matrix.summary.runtime_gate_pass}**`);
  lines.push(`- Active Life Story bindings: **${matrix.summary.life_story_complete}**`);
  lines.push('', '## Component debt', '', '| component | complete | partial | missing |', '| --- | ---: | ---: | ---: |');
  for (const name of contractComponents) {
    const debt = componentDebt[name];
    lines.push(`| ${name} | ${debt.complete} | ${debt.partial} | ${debt.missing} |`);
  }
  lines.push('', '## Pilot wave', '', '| work world | work type | current status | missing components |', '| --- | --- | --- | --- |');
  for (const pilot of policy.pilot_worlds || []) {
    const key = `${pilot.category}/${pilot.role_scope}`;
    const world = worlds.get(key);
    lines.push(`| ${esc(key)} | ${esc(pilot.work_type)} | ${esc(world?.status || 'missing_from_matrix')} | ${esc(world?.audit?.missing_components?.join(', ') || '—')} |`);
  }
  lines.push('', '## Reference-role audit', '', '| work world | status | runtime gate | components | practice weeks | Life Story |', '| --- | --- | --- | ---: | --- | --- |');
  for (const ref of policy.reference_roles || []) {
    const key = `${ref.category}/${ref.role_scope}`;
    const world = worlds.get(key);
    lines.push(`| ${esc(key)} | ${esc(world?.status || 'missing')} | ${world?.audit?.runtime_gate ? 'pass' : 'fail'} | ${world?.audit?.complete_components?.length || 0}/${contractComponents.length} | ${esc(world?.audit?.practice_weeks?.join(', ') || '—')} | ${world?.audit?.life_story_complete ? 'ja' : 'nei'} |`);
  }
  lines.push('', '## Canonical non-career worlds', '', '| world | career status | classification | reason | authority |', '| --- | --- | --- | --- | --- |');
  for (const world of noncareerRows) {
    lines.push(`| ${esc(world.key)} | ${world.career_status} | ${esc(world.classification)} | ${esc(world.reason)} | ${esc(world.authority_refs.join('<br>'))} |`);
  }
  lines.push('', '## Noncanonical support worlds', '', '| work world | career status | reason | content-only Life Story |', '| --- | --- | --- | --- |');
  for (const world of supportRows) {
    lines.push(`| ${esc(world.key)} | ${world.career_status} | ${esc(world.reason)} | ${world.content_only_life_story ? 'ja' : 'nei'} |`);
  }
  lines.push('', '## Global matrix', '', '| category | role_scope | status | gate | roleModel | FWG | plan | mail types | complete | partial | missing | Life Story |', '| --- | --- | --- | --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |');
  for (const world of careerWorlds) {
    const levels = contractComponents.map((name) => world.audit.components[name].level);
    lines.push(`| ${esc(world.category)} | ${esc(world.role_scope)} | ${world.status} | ${world.audit.runtime_gate ? 'pass' : 'fail'} | ${world.artifacts.role_models.length ? 'ja' : 'nei'} | ${world.artifacts.work_grammar || world.artifacts.shared_work_grammars.length ? 'ja' : 'nei'} | ${world.artifacts.mail_plan ? 'ja' : 'nei'} | ${Object.values(world.artifacts.mail_families).filter((item) => item.count > 0).length}/${MAIL_TYPES.length} | ${levels.filter((level) => level === 'complete').length} | ${levels.filter((level) => level === 'partial').length} | ${esc(world.audit.missing_components.join(', ') || '—')} | ${world.audit.life_story_complete ? 'ja' : 'nei'} |`);
  }
  lines.push('', '## Interpretation', '', '- `architecture_only` is not an error: it names career-eligible work worlds that have been designed but cannot yet drive a workday.', '- `partial` is intentionally broad and includes career-eligible content packages whose full offer/day/consequence/salary path is not yet proven.', '- Canonical `noncareer` worlds retain gameplay content but have `career_status: not_applicable`; they are excluded from status counts, component debt and rollout planning.', '- Noncanonical namespaces are retained as support content and are likewise excluded from career statuses and rollout planning.', '- Only the generated career status may be used in planning. A Badge tier, roleModel, mailPlan or FWG must not be called playable on its own.', '');
  return lines.join('\n');
}

const matrixText = `${JSON.stringify(matrix, null, 2)}\n`;
const reportText = mdReport();
const write = process.argv.includes('--write');
const check = process.argv.includes('--check');
if (write && check) throw new Error('Choose either --write or --check.');
if (write) {
  fs.writeFileSync(abs(MATRIX_PATH), matrixText);
  fs.writeFileSync(abs(REPORT_PATH), reportText);
  console.log(`Wrote ${careerWorlds.length} career-eligible worlds, ${noncareerRows.length} canonical non-career worlds and ${supportRows.length} support worlds to ${MATRIX_PATH} and ${REPORT_PATH}.`);
} else if (check) {
  for (const [rel, expected] of [[MATRIX_PATH, matrixText], [REPORT_PATH, reportText]]) {
    if (!exists(rel) || fs.readFileSync(abs(rel), 'utf8') !== expected) {
      console.error(`${rel} is stale. Run node scripts/audit-civication-career-gameplay.mjs --write.`);
      if (rel === MATRIX_PATH && exists(rel)) {
        const changes = [];
        function showDiff(before, after, prefix) {
          if (changes.length >= 70 || JSON.stringify(before) === JSON.stringify(after)) return;
          if (Array.isArray(before) && Array.isArray(after)) {
            if (before.every((x) => x === null || typeof x !== 'object') &&
                after.every((x) => x === null || typeof x !== 'object')) {
              changes.push({
                path: prefix, from: before.length, to: after.length,
                removed: before.filter((item) => !after.includes(item)).slice(0, 6),
                added: after.filter((item) => !before.includes(item)).slice(0, 6)
              });
            } else {
              if (before.length !== after.length) changes.push({ path: prefix + '.length', from: before.length, to: after.length });
              for (let i = 0; i < Math.max(before.length, after.length); i++)
                showDiff(before[i], after[i], prefix + '[' + i + ']');
            }
          } else if (before && after && typeof before === 'object' && typeof after === 'object') {
            for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
              showDiff(before[key], after[key], prefix ? prefix + '.' + key : key);
            }
          } else changes.push({ path: prefix, from: before, to: after });
        }
        showDiff(JSON.parse(fs.readFileSync(abs(rel), 'utf8')), matrix, '');
        console.error('Generated matrix differences:', JSON.stringify(changes));
      }
      process.exit(1);
    }
  }
  console.log(`Career Gameplay Matrix check passed: ${careerWorlds.length} career-eligible worlds; ${noncareerRows.length} canonical non-career worlds; ${supportRows.length} support worlds; ${counts.reference_complete || 0} reference_complete; ${counts.playable || 0} playable; ${counts.partial || 0} partial; ${counts.architecture_only || 0} architecture_only.`);
} else {
  console.log(JSON.stringify(matrix.summary, null, 2));
}

