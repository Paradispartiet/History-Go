import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

// Keep Civication regression for changes to its behavior. Artwork-only
// replacements of already registered subbadge image paths are UI assets.
const artworkPath = /^bilder\/merker\/[a-zA-Z0-9_/-]+\.webp$/;

function affectsCivicationPath(path) {
  if (path.startsWith('data/badges/')) return true;
  if (path.startsWith('data/Civication/')) {
    if (path === 'data/Civication/historyPeople_index.json') return false;
    if (path === 'data/Civication/scenarioPeople_index.json') return false;
    if (path.startsWith('data/Civication/scenarioPeople/')) return false;
    return true;
  }
  if (path === 'docs/CIVICATION_FWG_GOVERNANCE.md') return true;
  if (path.startsWith('js/Civication/')) return true;
  if (/^tests\/civication-.*\.test\.js$/.test(path)) {
    return !['tests/civication-psychology-room-theory.test.js',
      'tests/civication-psychology-room-coverage.test.js'].includes(path);
  }
  if (/^tests\/acceptance-civication-.*\.test\.js$/.test(path)) return true;
  if (path === 'tests/run-civication-tests.mjs') return true;
  if (/^scripts\/audit-civication-.*\.mjs$/.test(path)) return true;
  if (/^scripts\/auditJob(LearningProfiles|KnowledgeRequirements)\..+$/.test(path)) return true;
  return ['package.json', 'package-lock.json', '.github/workflows/civication.yml',
    'scripts/ci-civication-scope.mjs', 'tests/ci-civication-scope.test.mjs',
    'tests/ci-civication-draft-gates.test.mjs'].includes(path);
}

export function artworkOnlyBadgeRegistryChange(before, after) {
  if (!before || !after || Array.isArray(before) || Array.isArray(after)) return false;
  const { subBadgeImages: oldImages, ...oldSemantics } = before;
  const { subBadgeImages: newImages, ...newSemantics } = after;
  if (!oldImages || !newImages ||
      Array.isArray(oldImages) || Array.isArray(newImages) ||
      typeof oldImages !== 'object' || typeof newImages !== 'object') return false;
  if (JSON.stringify(oldSemantics) !== JSON.stringify(newSemantics)) return false;
  const oldKeys = Object.keys(oldImages).sort();
  const newKeys = Object.keys(newImages).sort();
  if (JSON.stringify(oldKeys) !== JSON.stringify(newKeys) || oldKeys.length === 0) return false;
  let changed = false;
  for (const id of oldKeys) {
    if (typeof oldImages[id] !== 'string' || typeof newImages[id] !== 'string' ||
        !artworkPath.test(oldImages[id]) || !artworkPath.test(newImages[id])) return false;
    if (oldImages[id] !== newImages[id]) changed = true;
  }
  return changed;
}

// Only roles with dedicated playable tests can bypass the full PR regression.
// Shared code, unknown files, generated registries and new roles fail closed.
const supportedRoleFile = /^data\/Civication\/lifestory\/roles\/(renholder|ekspeditor)\/(role|threads|scenes)\.json$/;
const supportedRoleTest = /^tests\/civication-lifestory-(renholder(?:-uke2|-uke3)?|ekspeditor)\.test\.js$/;
function roleForFocusedPath(path) {
  const file = supportedRoleFile.exec(path);
  if (file) return file[1];
  const roleTest = supportedRoleTest.exec(path);
  if (!roleTest) return null;
  return roleTest[1].startsWith('renholder') ? 'renholder' : 'ekspeditor';
}

export function classifyCivicationChanges(paths, readBadgeVersion) {
  const roles = new Set();
  for (const path of paths) {
    if (!affectsCivicationPath(path)) continue;
    const role = roleForFocusedPath(path);
    if (role) {
      roles.add(role);
      continue;
    }
    if (path.startsWith('data/badges/')) {
      // Only verified art substitutions can bypass the full suite.
      if (!/^data\/badges\/[a-z0-9_-]+\.json$/.test(path)) {
        return { regression: true, focused: false, roles: [] };
      }
      try {
        const before = readBadgeVersion(path, 'base');
        const after = readBadgeVersion(path, 'head');
        if (artworkOnlyBadgeRegistryChange(before, after)) continue;
      } catch {
        // Missing/invalid or renamed manifest needs the full suite.
      }
    }
    return { regression: true, focused: false, roles: [] };
  }
  return { regression: false, focused: roles.size > 0, roles: [...roles].sort() };
}

export function needsCivicationRegression(paths, readBadgeVersion) {
  return classifyCivicationChanges(paths, readBadgeVersion).regression;
}

const audioUi = 'js/Civication/ui/CivicationLifestoryUI.js';
const audioTest = 'tests/civication-audio-letter-voice.test.js';

// Limit the fast path to presentation functions. Shared narration lifecycle,
// voice commands, scene rendering and game state still take the normal route.
const audioPresentation = /^  function (atmosphereProfile|startAtmosphere|updateAtmosphereGain|storyDelivery)\([^\n]+\{\n[\s\S]*?^  \}/gm;

export function audioOnlyCivicationChanges(paths, readSource) {
  if (!paths.length || paths.some(path => path !== audioUi && path !== audioTest)) return false;
  if (!paths.includes(audioUi)) return true;
  const normalize = source => {
    let functions = 0;
    const remaining = source.replace(audioPresentation, (body, name) => {
      functions++;
      return '  function ' + name;
    });
    return functions === 4 ? remaining : null;
  };
  try {
    const base = normalize(readSource(audioUi, 'base'));
    return base !== null && base === normalize(readSource(audioUi, 'head'));
  } catch {
    return false;
  }
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }).trim();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, head] = process.argv.slice(2);
  if (!/^[0-9a-f]{40}$/.test(base || '') || !/^[0-9a-f]{40}$/.test(head || '')) {
    throw new Error('Expected exact base/head commit SHAs');
  }
  const changedPaths = git(['diff', '--name-only', '--diff-filter=ACDMRT', base, head])
    .split('\n').filter(Boolean);
  const mergeBase = git(['merge-base', base, head]);
  const prPaths = git(['diff', '--name-only', '--no-renames', mergeBase, head]).split('\n').filter(Boolean);
  const audio = audioOnlyCivicationChanges(prPaths, (path, version) =>
    git(['show', (version === 'base' ? mergeBase : head) + ':' + path]));
  const scope = classifyCivicationChanges(changedPaths, (path, version) =>
    JSON.parse(git(['show', (version === 'base' ? base : head) + ':' + path])));
  process.stdout.write('audio=' + audio + '\n');
  process.stdout.write('regression=' + (scope.regression && !audio ? 'true' : 'false') + '\n');
  process.stdout.write('focused=' + (scope.focused ? 'true' : 'false') + '\n');
  process.stderr.write('Civication CI: ' + (audio ? 'focused audio' : scope.regression ? 'full regression' :
    scope.focused ? 'focused validation for ' + scope.roles.join(', ') : 'unrelated or artwork-only') + '\n');
}
