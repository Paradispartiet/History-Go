#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const workflowRoot = path.join(repoRoot, '.github', 'workflows');

const aggregatePaths = new Set([
  'data/fag/fag_manifest.json',
  'data/fag/**',
  'data/fagverk/**',
  'data/fagverk/fagverk_registry.json',
  'data/fagverk/subject_status.json',
  'data/fagverk/fagverk_release.json',
]);

const allowedAggregatePaths = new Map([
  ['fagverk-release.yml', new Set(['data/fag/**', 'data/fagverk/**'])],
  ['fagverk-inventory.yml', new Set(['data/fag/fag_manifest.json', 'data/fag/**', 'data/fagverk/subject_status.json'])],
  ['fagverk-general-engine.yml', new Set(['data/fag/fag_manifest.json'])],
  ['fagverk-phase3.yml', new Set(['data/fag/fag_manifest.json'])],
  ['fagverk.yml', new Set(['data/fag/fag_manifest.json'])],
  ['data-checks.yml', new Set(['data/fag/fag_manifest.json'])],
]);

const exclusivePathOwners = new Map([
  ['reports/fagverk/general-engine-audit.json', 'fagverk-general-engine.yml'],
  ['tests/fagverk-general-engine.test.mjs', 'fagverk-general-engine.yml'],
  ['scripts/audit-fagverk-general-engine.mjs', 'fagverk-general-engine.yml'],
  ['reports/fagverk/subject-inventory-audit.json', 'fagverk-inventory.yml'],
  ['tests/fagverk-subject-inventory.test.mjs', 'fagverk-inventory.yml'],
  ['scripts/audit-fagverk-subject-inventory.mjs', 'fagverk-inventory.yml'],
  ['scripts/build-fagverk-release-manifest.mjs', 'fagverk-release.yml'],
]);

const categoryContractOwners = new Set(['fagverk-general-engine.yml', 'vitenskap-teknologi-category.yml']);

const requiredDomainPaths = new Map([
  ['build-nature-place-candidates.yml', 'data/places/natur/**'],
  ['fagverk.yml', 'data/fagverk/*/**'],
  ['naeringsliv-subject-quality.yml', 'data/fagverk/naeringsliv/**'],
  ['natur-subject-quality.yml', 'data/fagverk/natur/**'],
  ['politikk-subject-quality.yml', 'data/fagverk/politikk/**'],
  ['teknologi-scientific-quality.yml', 'data/fag/teknologi/**'],
  ['vitenskap-teknologi-category.yml', 'data/fagverk/vitenskap/**'],
]);

const routingRules = new Map([
  ['knowledge-checks.yml', new Set(['scripts/knowledge-canonical-data.mts', 'data/knowledge/**', 'data/quiz/**'])],
  ['data-checks.yml', new Set(['data/fag/**'])],
  ['oslo-micro-places-governance.yml', new Set([
    'data/places/production/**',
    'data/places/manifest.json',
    'data/places/places_index.json',
    'data/places/place_image_backlog_summary.json',
    'data/runtime/place-open/**',
  ])],
  ['place-rounds-governance.yml', new Set([
    'data/stories/**',
    'data/people/manifest.json',
    'data/brands/**',
    'bilder/kort/people/**',
    'bilder/kort/brands/**',
    'bilder/brands/**',
    'data/places/places_index.json',
  ])],
]);

const routingScenarios = [
  {
    name: 'full place production',
    maxWorkflows: 16,
    forbidden: new Set(['knowledge-checks.yml', 'oslo-micro-places-governance.yml', 'place-rounds-governance.yml']),
    paths: [
      'data/places/industri/oslo/places_industri/freia.json',
      'data/places/production/freia.json',
      'data/people/industri/oslo/freia/people_freia.json',
      'data/quiz/production_context/industri/freia.json',
      'data/knowledge/places/oslo/freia.json',
      'data/stories/oslo/freia.json',
      'data/leksikon/places/oslo/industri/leksikon_freia.json',
      'data/lesespor/oslo/lesespor_oslo_industri.json',
      'data/places/manifest.json',
      'data/places/places_index.json',
      'data/places/place_image_backlog_summary.json',
      'data/runtime/place-open/freia.json',
      'reports/place-production/freia-industri-v1.json',
    ],
  },
  {
    name: 'Utdanning subject production',
    maxWorkflows: 12,
    forbidden: new Set(['fagverk-film-tv-phase3.yml', 'fagverk-musikk.yml', 'fagverk-natur-pilot.yml']),
    paths: [
      'data/fag/utdanning/emner_utdanning_canonical_v1.json',
      'data/fagverk/utdanning/subject.json',
      'data/fagverk/fagverk_registry.json',
      'data/fagverk/subject_status.json',
      'data/fagverk/fagverk_release.json',
      'data/fagverk/subject_inventory.json',
      'reports/fagverk/utdanning-quality-audit.json',
      'reports/fagverk/general-engine-audit.json',
      'reports/fagverk/subject-inventory-audit.json',
      'scripts/audit-fagverk-utdanning.mjs',
      'scripts/audit-fagverk-general-engine.mjs',
      'scripts/audit-fagverk-subject-inventory.mjs',
      'scripts/build-fagverk-release-manifest.mjs',
      'tests/utdanning-quality.test.mjs',
      'tests/fagverk-general-engine.test.mjs',
      'tests/fagverk-subject-inventory.test.mjs',
    ],
  },
  {
    name: 'Oslo Micro Place production',
    maxWorkflows: 16,
    forbidden: new Set(['place-rounds-governance.yml']),
    paths: [
      'data/places/natur/oslo/miljo_gjenbruk/reparasjon.json',
      'data/places/production/reparasjon.json',
      'data/categories/category_contract.json',
      'data/places/manifest.json',
      'data/places/places_index.json',
      'data/places/place_image_backlog_summary.json',
      'data/runtime/place-open/reparasjon.json',
      'reports/oslo-micro-place-expansion-2026/review-audit.json',
    ],
  },
];

function eventBlock(source, eventName) {
  const lines = source.split('\n');
  const start = lines.findIndex((line) => line.match(new RegExp(`^  ${eventName}:`)));
  if (start < 0) return null;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (/^  [A-Za-z_][A-Za-z0-9_-]*:/.test(lines[index]) || /^[A-Za-z_][A-Za-z0-9_-]*:/.test(lines[index])) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join('\n');
}

function declaredPaths(source) {
  const lines = source.split('\n');
  const start = lines.findIndex((line) => /^\s{4}paths:\s*$/.test(line));
  if (start < 0) return [];
  const paths = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^\s{4}\S/.test(line)) break;
    const match = line.match(/^\s{6,}-\s*(.+?)\s*$/);
    if (match) {
      const value = match[1];
      paths.push((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))
        ? value.slice(1, -1)
        : value);
    }
  }
  return paths;
}

function activePullRequest(source) {
  const block = eventBlock(source, 'pull_request');
  return Boolean(block && !/^\s*types:\s*\[closed\]\s*$/m.test(block));
}

function globRegex(glob) {
  let regex = '^';
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index];
    if (char === '*' && glob[index + 1] === '*') {
      if (glob[index + 2] === '/') {
        regex += '(?:.*/)?';
        index += 2;
      } else {
        regex += '.*';
        index += 1;
      }
    } else if (char === '*') {
      regex += '[^/]*';
    } else if (char === '?') {
      regex += '[^/]';
    } else {
      regex += char.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
    }
  }
  return new RegExp(`${regex}$`);
}

function workflowMatches(paths, changedPaths) {
  if (!paths.length) return true;
  return changedPaths.some((changedPath) => {
    let matched = false;
    for (const pattern of paths) {
      const negative = pattern.startsWith('!');
      const regex = globRegex(negative ? pattern.slice(1) : pattern);
      if (regex.test(changedPath)) matched = !negative;
    }
    return matched;
  });
}

function scenarioRoutes(workflows, changedPaths) {
  return workflows
    .filter(({ source }) => activePullRequest(source))
    .filter(({ source }) => workflowMatches(declaredPaths(eventBlock(source, 'pull_request')), changedPaths))
    .map(({ file }) => file)
    .sort();
}

export function auditWorkflowRouting() {
  const failures = [];
  const workflows = fs.readdirSync(workflowRoot)
    .filter((name) => name.endsWith('.yml'))
    .sort()
    .map((file) => ({ file, source: fs.readFileSync(path.join(workflowRoot, file), 'utf8') }));

  let activePullRequestWorkflows = 0;
  for (const { file, source } of workflows) {
    if (file.startsWith('split-') || file === 'audit-unsplit-place-manifest-files.yml') {
      failures.push(`${file}: completed one-shot split workflows must not remain in the permanent workflow inventory`);
    }
    const pullRequest = eventBlock(source, 'pull_request');
    if (!pullRequest) continue;
    const paths = new Set(declaredPaths(pullRequest));

    if (activePullRequest(source)) {
      activePullRequestWorkflows += 1;
      const topLevelPermissions = source.match(/^permissions:\s*\n((?:  [^\n]+\n?)*)/m)?.[1] ?? '';
      if (!/^  contents:\s*read\s*$/m.test(topLevelPermissions)) {
        failures.push(`${file}: active pull-request validation must declare top-level contents-read permission`);
      }
      if (/\bwrite\b/.test(topLevelPermissions)) {
        failures.push(`${file}: active pull-request validation must not have top-level write permission`);
      }
      if (!/^concurrency:\s*$/m.test(source)) failures.push(`${file}: missing top-level concurrency policy`);
      if (!/^\s{2}cancel-in-progress:\s*true\s*$/m.test(source)) {
        failures.push(`${file}: stale pull-request runs are not cancelled`);
      }
    }

    if (activePullRequest(source) && eventBlock(source, 'push')) {
      failures.push(`${file}: duplicates pull-request validation on push; use main-integrity.yml`);
    }

    const allowedAggregates = allowedAggregatePaths.get(file) ?? new Set();
    for (const declaredPath of paths) {
      if (aggregatePaths.has(declaredPath) && !allowedAggregates.has(declaredPath)) {
        failures.push(`${file}: broad aggregate trigger is not routed: ${declaredPath}`);
      }
      const owner = exclusivePathOwners.get(declaredPath);
      if (owner && owner !== file) failures.push(`${file}: shared trigger ${declaredPath} is owned by ${owner}`);
      if (declaredPath === 'reports/fagverk/**') failures.push(`${file}: reports/fagverk/** must be domain-routed`);
      if (declaredPath === 'data/categories/category_contract.json' && file.startsWith('fagverk-') && !categoryContractOwners.has(file)) {
        failures.push(`${file}: category contract belongs to the central/category gates`);
      }
    }

    const forbiddenPaths = routingRules.get(file) ?? new Set();
    for (const forbiddenPath of forbiddenPaths) {
      if (paths.has(forbiddenPath)) failures.push(`${file}: trigger belongs to another gate: ${forbiddenPath}`);
    }

    if (file.startsWith('fagverk-') && file !== 'fagverk-release.yml') {
      const hasDomainInput = [...paths].some((declaredPath) =>
        (declaredPath.startsWith('data/fag/') || declaredPath.startsWith('data/fagverk/'))
        && !aggregatePaths.has(declaredPath));
      if (!hasDomainInput) failures.push(`${file}: domain-specific Fagverk input is missing`);
    }

    const requiredDomainPath = requiredDomainPaths.get(file);
    if (requiredDomainPath && !paths.has(requiredDomainPath)) {
      failures.push(`${file}: required routed input is missing: ${requiredDomainPath}`);
    }

    if ((file.startsWith('fagverk-') || file === 'fagverk.yml') && /\bgit\s+(?:commit|push)\b/.test(source)) {
      failures.push(`${file}: Fagverk validation must not commit or push`);
    }
  }

  for (const [ownedPath, owner] of exclusivePathOwners) {
    const workflow = workflows.find(({ file }) => file === owner);
    const paths = new Set(declaredPaths(eventBlock(workflow.source, 'pull_request')));
    if (!paths.has(ownedPath)) failures.push(`${owner}: owned trigger is missing: ${ownedPath}`);
  }

  const civicationPaths = new Set(declaredPaths(eventBlock(
    workflows.find(({ file }) => file === 'civication.yml').source,
    'pull_request',
  )));
  for (const exclusion of [
    '!data/Civication/historyPeople_index.json',
    '!data/Civication/scenarioPeople/**',
    '!data/Civication/scenarioPeople_index.json',
  ]) {
    if (!civicationPaths.has(exclusion)) failures.push(`civication.yml: specialized exclusion is missing: ${exclusion}`);
  }

  const dataCheckPaths = new Set(declaredPaths(eventBlock(
    workflows.find(({ file }) => file === 'data-checks.yml').source,
    'pull_request',
  )));
  for (const knowledgeInput of ['data/fag/fag_manifest.json', 'data/fag/*/emner*.json']) {
    if (!dataCheckPaths.has(knowledgeInput)) failures.push(`data-checks.yml: canonical Knowledge input is missing: ${knowledgeInput}`);
  }

  // An unrelated SHA refresh under quiz production_context must not launch four
  // 45-minute browser shards for the fixed Oslo batch04 QuizCard matrix.
  const osloQuizWorkflow = workflows.find(({ file }) => file === 'oslo-batch04-quiz-parity.yml');
  const osloQuizPaths = declaredPaths(eventBlock(osloQuizWorkflow.source, 'pull_request'));
  for (const [changed, expected] of [
    ['data/quiz/production_context/naeringsliv/freia_fabrikken.json', false],
    ['data/quiz/manifest.json', true],
    ['data/quiz/naeringsliv/freia_fabrikken_sets.json', true],
    ['data/quizcards/naeringsliv/topp10_naeringsliv_oslo_v1_batch02.json', true],
    ['tests/oslo-batch04-v1-quiz-parity.test.mjs', true],
    ['.github/workflows/oslo-batch04-quiz-parity.yml', true],
  ]) {
    if (workflowMatches(osloQuizPaths, [changed]) !== expected) {
      failures.push(`oslo-batch04-quiz-parity.yml: unexpected routing for ${changed}; expected ${expected}`);
    }
  }
  if (!workflowMatches(osloQuizPaths, [
    'data/quiz/production_context/naeringsliv/freia_fabrikken.json',
    'data/quiz/manifest.json',
  ])) {
    failures.push('oslo-batch04-quiz-parity.yml: canonical quiz changes must not be hidden by production_context exclusion');
  }

  // Keep the 17-Place static parity gate on every routed draft/ready PR.
  // Native-browser acceptance is deferred, never removed, on draft PRs.
  const osloBatchSource = osloQuizWorkflow.source;
  const osloBatchTrigger = eventBlock(osloBatchSource, 'pull_request') ?? '';
  if (!osloBatchTrigger.includes('types: [opened, synchronize, reopened, ready_for_review, converted_to_draft]')) {
    failures.push('oslo-batch04-quiz-parity.yml: readiness transition triggers are missing');
  }
  if (!/^  quiz-parity:\s*\n    runs-on:/m.test(osloBatchSource)
      || !osloBatchSource.includes('node --test tests/oslo-batch04-v1-quiz-parity.test.mjs')
      || !osloBatchSource.includes('node --test tests/vinmonopolet-lager-v1-parity.test.mjs')) {
    failures.push('oslo-batch04-quiz-parity.yml: unconditional static parity gate is missing');
  }
  for (const [job, condition] of [
    ['real-browser', "(github.event_name == 'pull_request' && github.event.pull_request.draft == false && github.event.pull_request.head.ref != 'content/vinmonopolet-lager-fagverk-v1-20261027') || (github.event_name == 'workflow_dispatch' && inputs.full_browser == true)"],
    ['vinmonopolet-browser', "github.event_name == 'pull_request' && github.event.pull_request.draft == false && github.event.pull_request.head.ref == 'content/vinmonopolet-lager-fagverk-v1-20261027'"],
  ]) {
    if (!osloBatchSource.includes('  ' + job + ':\n    if: ' + condition + '\n')) {
      failures.push('oslo-batch04-quiz-parity.yml: final-head browser gate changed for ' + job);
    }
  }
  if (!osloBatchSource.includes('shard: [0, 1, 2, 3]')
      || !osloBatchSource.includes('node tests/oslo-batch04-v1-real-browser.mjs')
      || !osloBatchSource.includes('node scripts/verify-place-quiz-browser.mjs vinmonopolet_lager')) {
    failures.push('oslo-batch04-quiz-parity.yml: full or focused browser acceptance is missing');
  }
  if (!eventBlock(osloBatchSource, 'workflow_dispatch')?.includes('full_browser:')) {
    failures.push('oslo-batch04-quiz-parity.yml: manual full-browser option is missing');
  }

  const releaseSource = workflows.find(({ file }) => file === 'fagverk-release.yml').source;
  if (!/^permissions:\s*\n\s{2}contents:\s*read\s*$/m.test(releaseSource)) {
    failures.push('fagverk-release.yml: release validation must be contents-read-only');
  }
  if (!/build-fagverk-release-manifest\.mjs --check/.test(releaseSource)) {
    failures.push('fagverk-release.yml: deterministic release check is missing');
  }
  const releasePullRequest = eventBlock(releaseSource, 'pull_request') ?? '';
  if (!/types:\s*\[[^\]]*\bclosed\b[^\]]*\]/.test(releasePullRequest)) {
    failures.push('fagverk-release.yml: merged-PR release dispatch trigger is missing');
  }
  if (eventBlock(releaseSource, 'push')) {
    failures.push('fagverk-release.yml: release dispatch must use the merged PR SHA instead of a push fallback');
  }
  if (!/github\.event\.pull_request\.merged == true/.test(releaseSource)
      || !/github\.event\.pull_request\.merge_commit_sha/.test(releaseSource)) {
    failures.push('fagverk-release.yml: release dispatch is not locked to a confirmed merge SHA');
  }

  const coordinateSource = workflows.find(({ file }) => file === 'coordinate-branch-runner.yml')?.source ?? '';
  if (eventBlock(coordinateSource, 'pull_request')) {
    failures.push('coordinate-branch-runner.yml: write-capable runner must not execute pull-request code');
  }
  if (!eventBlock(coordinateSource, 'push')) {
    failures.push('coordinate-branch-runner.yml: dedicated branch push trigger is missing');
  }
  if (!/^permissions:\s*\n\s{2}contents:\s*write\s*$/m.test(coordinateSource)) {
    failures.push('coordinate-branch-runner.yml: dedicated branch writer needs explicit contents-write permission');
  }

  const branchCleanupSource = workflows.find(({ file }) => file === 'cleanup-merged-agent-branch.yml')?.source ?? '';
  for (const prefix of ['agent/', 'automation/', 'codex/', 'data/audit-unsplit-', 'data/split-']) {
    if (!branchCleanupSource.includes(`'${prefix}'`)) {
      failures.push(`cleanup-merged-agent-branch.yml: disposable prefix is not governed: ${prefix}`);
    }
  }
  for (const safetyContract of ['pull.merged_at', 'pull.head?.repo?.full_name', 'existing.has(ref)', 'safetyCutoff']) {
    if (!branchCleanupSource.includes(safetyContract)) {
      failures.push(`cleanup-merged-agent-branch.yml: branch backfill safety contract is missing: ${safetyContract}`);
    }
  }

  const domainRegistrySource = workflows.find(({ file }) => file === 'fagverk-domain-registry.yml')?.source ?? '';
  for (const legacyWorkflow of ['fagverk-helse.yml', 'fagverk-utdanning.yml']) {
    if (workflows.some(({ file }) => file === legacyWorkflow)) {
      failures.push(`${legacyWorkflow}: duplicated domain gate must use fagverk-domain-registry.yml`);
    }
  }
  for (const registryPath of [
    '.github/ci/fagverk-helse-domain-registry-v1.json',
    '.github/ci/fagverk-utdanning-domain-registry-v1.json',
    '.github/ci/fagverk-fysikk-domain-registry-v1.json',
    '.github/ci/fagverk-kjemi-domain-registry-v1.json',
    '.github/ci/fagverk-matematikk-domain-registry-v1.json',
  ]) {
    if (!domainRegistrySource.includes(registryPath)) {
      failures.push(`fagverk-domain-registry.yml: registry trigger is missing: ${registryPath}`);
    }
  }
  if (!domainRegistrySource.includes('node scripts/run-fagverk-domain-ci-v1.mjs')) {
    failures.push('fagverk-domain-registry.yml: shared registry runner is missing');
  }

  const natureCandidatesSource = workflows.find(({ file }) => file === 'build-nature-place-candidates.yml')?.source ?? '';
  if (!/^permissions:\s*\n\s{2}contents:\s*read\s*$/m.test(natureCandidatesSource)) {
    failures.push('build-nature-place-candidates.yml: pull-request validation must be contents-read-only');
  }
  for (const publishContract of [
    /^\s{2}publish:\s*$/m,
    /github\.event_name == 'workflow_dispatch' && inputs\.commit_output == true/,
    /^\s{4}needs:\s*validate\s*$/m,
    /^\s{4}permissions:\s*\n\s{6}contents:\s*write\s*$/m,
    /actions\/download-artifact@v4/,
  ]) {
    if (!publishContract.test(natureCandidatesSource)) {
      failures.push(`build-nature-place-candidates.yml: isolated publish contract is missing: ${publishContract}`);
    }
  }

  const routingSource = workflows.find(({ file }) => file === 'ci-workflow-routing.yml').source;
  if (!declaredPaths(eventBlock(routingSource, 'pull_request')).includes('.github/workflows/**')) {
    failures.push('ci-workflow-routing.yml: must audit every workflow change');
  }

  const mainIntegritySource = workflows.find(({ file }) => file === 'main-integrity.yml')?.source ?? '';
  for (const required of [
    'node scripts/audit-ci-workflow-routing.mjs',
    'npm run build:web:check',
    'npm run places:index:check',
    'npm run knowledge:canonical:check',
    'node scripts/build-fagverk-release-manifest.mjs --check',
  ]) {
    if (!mainIntegritySource.includes(required)) failures.push(`main-integrity.yml: missing composed check: ${required}`);
  }
  if (!/^permissions:\s*\n\s{2}contents:\s*read\s*$/m.test(mainIntegritySource)) {
    failures.push('main-integrity.yml: must be contents-read-only');
  }
  const mainIntegrityPullRequest = eventBlock(mainIntegritySource, 'pull_request') ?? '';
  if (!/^\s*types:\s*\[closed\]\s*$/m.test(mainIntegrityPullRequest)) {
    failures.push('main-integrity.yml: merged-PR fallback trigger is missing');
  }
  if (!/github\.event\.pull_request\.merged == true/.test(mainIntegritySource)
      || !/github\.event\.pull_request\.merge_commit_sha/.test(mainIntegritySource)) {
    failures.push('main-integrity.yml: merged-PR fallback is not locked to the merge SHA');
  }

  // Guard the two draft-gated heavy suites: final browser acceptance must
  // always rerun on ready-for-review and on subsequent ready-PR commits.
  for (const [file, fullJob, focusedTest] of [
    ['placecard-media-browser-audit.yml', 'placecard-media-browser', 'tests/oslo-v1-quizcard-manifest-binding.test.mjs'],
    ['by-v1-twenty-app-qa.yml', 'browser', 'tests/by-v1-twenty-fullquiz-contract.test.mjs'],
  ]) {
    const source = workflows.find((workflow) => workflow.file === file)?.source ?? '';
    const trigger = eventBlock(source, 'pull_request') ?? '';
    const eol = String.fromCharCode(10);
    if (!trigger.includes('types: [opened, synchronize, reopened, ready_for_review, converted_to_draft]')) {
      failures.push(`${file}: ready_for_review and subsequent-push triggers are required`);
    }
    if (!source.includes(['  draft-focused:', "    if: github.event_name == 'pull_request' && github.event.pull_request.draft == true"].join(eol))) {
      failures.push(`${file}: focused draft validation is missing`);
    }
    if (!source.includes([`  ${fullJob}:`, "    if: github.event_name != 'pull_request' || github.event.pull_request.draft == false"].join(eol))) {
      failures.push(`${file}: browser acceptance must run for ready PRs and manual dispatch`);
    }
    if (!source.includes(focusedTest)) failures.push(`${file}: focused draft contract check is missing`);
    if (!eventBlock(source, 'workflow_dispatch')) failures.push(`${file}: manual full acceptance entrypoint is missing`);
  }

  // Heavy production browser matrices retain their complete ready-PR jobs.
  // Draft checks must not be mistaken for final browser evidence.
  for (const [file, browserJob, staticJob, requiredStatic] of [
  [
    "by03-regional-real-app-qa.yml",
    "regional-app-qa",
    "draft-focused",
    "node --test tests/by-bolk03-quizcard-source-contract.test.mjs tests/by-bolk04-regional-source-contract.test.mjs"
  ],
  [
    "oslo-fagverk-rapid-batch.yml",
    "five-oslo-real-app",
    "validate-batch",
    "node --test tests/oslo-next-six-quiz-parity.test.mjs"
  ],
  [
    "oslo-bolk05-real-app-qa.yml",
    "browser",
    "static",
    "node --test tests/oslo-bolk05-v42-knowledge-regression.test.mjs"
  ],
  [
    "oslo-sentrum-six-v1-6586-qa.yml",
    "browser",
    "static",
    "node --test tests/oslo-sentrum-six-6586-integrity.test.mjs"
  ]
]) {
    const source = workflows.find(w => w.file === file)?.source ?? '';
    const trigger = eventBlock(source, 'pull_request') ?? '';
    if (!trigger.includes('types: [opened, synchronize, reopened, ready_for_review, converted_to_draft]')) {
      failures.push(file + ': draft/ready transition triggers missing');
    }
    const browserCondition = "github.event_name != 'pull_request' || github.event.pull_request.draft == false";
    if (!source.includes('  ' + browserJob + ':\n    if: ' + browserCondition + '\n')) {
      failures.push(file + ': final browser gate condition missing');
    }
    const jobStart = source.indexOf('\n  ' + staticJob + ':\n');
    const rest = jobStart < 0 ? '' : source.slice(jobStart + 1);
    const next = rest.indexOf('\n  ' + browserJob + ':\n');
    const staticSource = next < 0 ? rest : rest.slice(0,next);
    if (jobStart < 0 || !staticSource.includes(requiredStatic)) failures.push(file + ': static draft contract missing');
  }

  // Place-open retains its generated-data and runtime contract checks during
  // drafts. The existing four-place browser job is deferred, never removed.
  const placeOpenSource = workflows.find((workflow) => workflow.file === 'place-open-payloads.yml')?.source ?? '';
  const placeOpenTrigger = eventBlock(placeOpenSource, 'pull_request') ?? '';
  if (!placeOpenTrigger.includes('types: [opened, synchronize, reopened, ready_for_review, converted_to_draft]')) {
    failures.push('place-open-payloads.yml: final browser proof must rerun when ready and on later pushes');
  }
  if (!placeOpenSource.includes(['  oslo_four_browser:', '    # Generated payload and runtime contract checks above still run on drafts.', '    # Full browser evidence is required on the final ready head.', "    if: github.event_name != 'pull_request' || github.event.pull_request.draft == false"].join('\n'))) {
    failures.push('place-open-payloads.yml: final browser job is not correctly draft-gated');
  }
  if (!/^  verify:\s*\n    name: Verify generated place-open data\s*\n    runs-on:/m.test(placeOpenSource)) {
    failures.push('place-open-payloads.yml: always-on generated data gate is missing');
  }
  for (const required of ['npm run place-open:check', 'npm run test:place-open', 'npm run typecheck:web', 'npm run build:web:check', 'node tests/oslo-four-canonical-app-browser.mjs']) {
    if (!placeOpenSource.includes(required)) failures.push('place-open-payloads.yml: missing existing check ' + required);
  }
  if (!eventBlock(placeOpenSource, 'workflow_dispatch')) failures.push('place-open-payloads.yml: manual full proof is missing');

  // Reconciled #7670/#7693: one scoped owner, static on draft, browser on ready.
  const osloOwner = workflows.find(w => w.file === 'placecard-oslo-browser.yml')?.source ?? '';
  const readiness = 'types: [opened, synchronize, reopened, ready_for_review, converted_to_draft]';
  if (!(eventBlock(osloOwner, 'pull_request') ?? '').includes(readiness)
      || !eventBlock(osloOwner, 'workflow_dispatch')) {
    failures.push('placecard-oslo-browser.yml: readiness or dispatch trigger missing');
  }
  const ownerSteps = [
  [
    "aker",
    "!cancelled() && steps.route.outputs.aker == 'true' && steps.dependencies.outcome == 'success'",
    "!cancelled() && (github.event_name != 'pull_request' || github.event.pull_request.draft == false) && steps.route.outputs.aker == 'true' && steps.static_aker.outcome == 'success' && steps.chromium.outcome == 'success'",
    [
      "npm run place-open:check",
      "node --test tests/aker-brygge-niels-torp-portrait.test.mjs tests/person-popup-root-placement.test.mjs",
      "node --test tests/aker-brygge-brand-publication.test.mjs tests/aker-brygge-brand-place-boundaries.test.mjs tests/aker-brygge-brand-logo-candidates.test.mjs tests/aker-brygge-inline-svg-candidates.test.mjs tests/aker-brygge-svw-pdf-wordmark.test.mjs tests/aker-brygge-tiger-press-wordmark.test.mjs tests/aker-brygge-v1-contract.test.mjs"
    ],
    "node tests/aker-brygge-structures-real-browser.test.mjs"
  ],
  [
    "tjuv",
    "!cancelled() && steps.route.outputs.tjuv == 'true' && steps.dependencies.outcome == 'success'",
    "!cancelled() && (github.event_name != 'pull_request' || github.event.pull_request.draft == false) && steps.route.outputs.tjuv == 'true' && steps.static_tjuv.outcome == 'success' && steps.chromium.outcome == 'success'",
    [
      "npm run place-open:check",
      "node --test tests/tjuvholmen-people-portrait-rights.test.mjs",
      "node tests/tjuvholmen-generated-people-illustrations-candidates.test.mjs",
      "node tests/tjuvholmen-people-illustration-visual-qa.test.mjs",
      "node tests/tjuvholmen-people-illustration-ui-disclosure.test.mjs",
      "node tests/tjuvholmen-people-illustration-importer.test.mjs",
      "node tests/tjuvholmen-objects-artworks-source-audit.test.mjs"
    ],
    "node tests/tjuvholmen-structures-placecard-real-browser.test.mjs"
  ],
  [
    "akerselva",
    "!cancelled() && steps.route.outputs.akerselva == 'true' && steps.dependencies.outcome == 'success'",
    "!cancelled() && (github.event_name != 'pull_request' || github.event.pull_request.draft == false) && steps.route.outputs.akerselva == 'true' && steps.static_akerselva.outcome == 'success'",
    [
      "node --test tests/akerselva-vferdig-existing-quiz-contract.test.mjs tests/akerselva-quizcard-v1-contract.test.mjs tests/akerselva-fagverk-people-contract.test.mjs tests/akerselva-i18n-media-contract.test.mjs"
    ],
    "node tests/akerselva-placecard-real-browser.test.mjs"
  ]
];
  const getOwnerStep = (name) => {
    const start = osloOwner.indexOf('      - name: ' + name + '\n');
    if (start < 0) return '';
    const end = osloOwner.indexOf('\n      - ', start + 1);
    return end < 0 ? osloOwner.slice(start) : osloOwner.slice(start,end);
  };
  for (const [key, staticGuard, browserGuard, staticCommands, browserCommand] of ownerSteps) {
    const staticStep = getOwnerStep(key + ' static acceptance');
    const browserStep = getOwnerStep(key + ' final browser acceptance');
    if (!staticStep.includes('id: static_' + key)
        || !staticStep.includes('if: ${{ ' + staticGuard + ' }}')
        || staticCommands.some(command => !staticStep.includes(command))) {
      failures.push('placecard-oslo-browser.yml: missing draft-safe static gate for ' + key);
    }
    if (!browserStep.includes('if: ${{ ' + browserGuard + ' }}')
        || !browserStep.includes(browserCommand)) {
      failures.push('placecard-oslo-browser.yml: missing final browser gate for ' + key);
    }
    if (!osloOwner.includes("if: ${{ always() && (github.event_name != 'pull_request' || github.event.pull_request.draft == false) && steps.route.outputs." + key + " == 'true' }}")) {
      failures.push('placecard-oslo-browser.yml: missing final artifact guard for ' + key);
    }
  }
  const sharedChromium = getOwnerStep('Install shared Playwright Chromium');
  if (!sharedChromium.includes("if: ${{ !cancelled() && (github.event_name != 'pull_request' || github.event.pull_request.draft == false) && (steps.static_aker.outcome == 'success' || steps.static_tjuv.outcome == 'success') }}")
      || !sharedChromium.includes('npx playwright install --with-deps chromium')) {
    failures.push('placecard-oslo-browser.yml: missing shared final Chromium guard');
  }
  const rockefellerSource = workflows.find(w => w.file === 'rockefeller-v1-browser.yml')?.source ?? '';
  if (!(eventBlock(rockefellerSource, 'pull_request') ?? '').includes(readiness)
      || !rockefellerSource.includes("  browser:\n    if: github.event_name != 'pull_request' || github.event.pull_request.draft == false")) {
    failures.push('rockefeller-v1-browser.yml: missing final browser gate');
  }

  const scenarios = [];
  for (const scenario of routingScenarios) {
    const routes = scenarioRoutes(workflows, scenario.paths);
    scenarios.push({ name: scenario.name, workflows: routes.length, routes });
    if (routes.length > scenario.maxWorkflows) {
      failures.push(`${scenario.name}: ${routes.length} workflows exceed budget ${scenario.maxWorkflows}`);
    }
    for (const forbidden of scenario.forbidden) {
      if (routes.includes(forbidden)) failures.push(`${scenario.name}: unrelated workflow routed: ${forbidden}`);
    }
  }

  return { failures, activePullRequestWorkflows, scenarios };
}

const { failures, activePullRequestWorkflows, scenarios } = auditWorkflowRouting();
for (const scenario of scenarios) console.log(`${scenario.name}: ${scenario.workflows} workflow(s)`);
if (failures.length) {
  console.error(`CI workflow routing audit failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`CI workflow routing audit passed for ${activePullRequestWorkflows} active pull-request workflows.`);
}
