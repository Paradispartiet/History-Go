import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ROUTES = {
  "aker": [
    "data/places/by/oslo/places/aker_brygge.json",
    "data/runtime/place-open/aker_brygge.json",
    "data/people/by/oslo/aker_brygge/niels_torp.json",
    "bilder/kort/people/niels_torp.jpg",
    "tests/aker-brygge-niels-torp-portrait.test.mjs",
    "data/brands/brands_by_place.json",
    "data/brands/brands_master.json",
    "data/brands/aker_brygge_asset_attributions.json",
    "bilder/kort/brands/*.webp",
    "js/ui/popup-utils.js",
    "css/person-popup-v2.css",
    "js/ui/person-popup-v2.js",
    "js/ui/interactions.js",
    "tests/person-popup-root-placement.test.mjs",
    "css/popups.css",
    "tests/aker-brygge-brand-publication.test.mjs",
    "tests/aker-brygge-brand-place-boundaries.test.mjs",
    "bilder/kort/structures/aker_brygge_*.webp",
    "tests/aker-brygge-structures-real-browser.test.mjs",
    "tests/aker-brygge-structures-placecard-real-browser.test.mjs",
    "js/ui/place-rounds-visual-collections.js",
    "css/place-rounds-fill-layout.css",
    "css/place-sheet.css",
    ".github/workflows/aker-brygge-structures-placecard-browser.yml"
  ],
  "tjuv": [
    "data/places/by/oslo/places/tjuvholmen.json",
    "data/runtime/place-open/tjuvholmen.json",
    "data/runtime/place-open/astrup_fearnley.json",
    "data/people/kunst/oslo/people_kunst_oslo.json",
    "data/people/subkultur/oslo/people_subkultur_oslo.json",
    "data/people/filantroper/oslo/people_filantroper_oslo.json",
    "reports/place-production/tjuvholmen-people-portrait-rights-20261112.json",
    "reports/place-production/tjuvholmen-objects-artworks-audit-20261112.json",
    "tests/tjuvholmen-objects-artworks-source-audit.test.mjs",
    "tests/tjuvholmen-people-portrait-rights.test.mjs",
    "tests/tjuvholmen-generated-people-illustrations-candidates.test.mjs",
    "reports/place-production/tjuvholmen-generated-people-illustration-candidates-20261112.json",
    "reports/place-production/tjuvholmen-people-illustration-visual-qa-20261113.json",
    "tests/tjuvholmen-people-illustration-visual-qa.test.mjs",
    "tests/tjuvholmen-people-illustration-ui-disclosure.test.mjs",
    "js/ui/person-popup-v2.js",
    "js/ui/place-card.js",
    "js/ui/place-rounds-visual-collections.js",
    "css/person-popup-v2.css",
    "css/placeCard.css",
    "scripts/stage-tjuvholmen-people-illustrations.py",
    "tests/tjuvholmen-people-illustration-importer.test.mjs",
    "docs/TJUVHOLMEN_ILLUSTRATION_STAGING.md",
    "bilder/kort/structures/**",
    "bilder/kort/people/candidates/tjuvholmen/**",
    "reports/place-production/tjuvholmen-generated-people-illustration-import.json",
    "tests/tjuvholmen-structures-placecard-real-browser.test.mjs",
    ".github/workflows/tjuvholmen-structures-placecard-browser.yml"
  ],
  "akerselva": [
    "tests/akerselva-placecard-real-browser.test.mjs",
    "tests/akerselva-fagverk-people-contract.test.mjs",
    "data/people/naeringsliv/oslo/people_naeringsliv_oslo.json",
    "data/people/natur/oslo/people_natur_oslo.json",
    "data/people/naeringsliv/oslo/ovre_foss/halvor_schou.json",
    "data/people/claims/naeringsliv/oslo/ovre_foss/halvor_schou.claims.json",
    "data/people/claims/natur/oslo/knud_graah_voyenfallene.claims.json",
    "data/runtime/place-open/akerselva.json",
    "data/runtime/people-all/part-003.json",
    "data/runtime/people-all/part-007.json",
    "data/i18n/content/places/en.json",
    "data/i18n/content/places/es.json",
    "data/i18n/content/places/pt.json",
    "data/places/by/oslo/places/akerselva.json",
    "data/quizcards/naeringsliv/akerselva_quizcard_v1.json",
    ".github/workflows/akerselva-placecard-browser.yml"
  ]
};
export const SHARED = [".github/workflows/placecard-oslo-browser.yml","scripts/placecard-oslo-browser-routing.mjs","tests/placecard-oslo-browser-routing.test.mjs"];
const keys = Object.keys(ROUTES);

export function matches(path, pattern) {
  if (pattern.endsWith('/**')) return path.startsWith(pattern.slice(0,-2));
  if (!pattern.includes('*')) return path === pattern;
  const parts = pattern.split('*');
  if (parts.length !== 2) throw new Error('Unsupported path pattern: ' + pattern);
  const [prefix,suffix] = parts;
  return path.length >= prefix.length + suffix.length && path.startsWith(prefix) &&
    path.endsWith(suffix) && !path.slice(prefix.length,path.length-suffix.length).includes('/');
}

export function selectRoutes(changed) {
  if (!Array.isArray(changed) || changed.length === 0 || changed.some(p=>SHARED.includes(p))) return keys;
  const selected = keys.filter(key=>changed.some(p=>ROUTES[key].some(pattern=>matches(p,pattern))));
  return selected.length ? selected : keys;
}

export function manualRoutes(target) {
  if (target === 'all') return keys;
  if (keys.includes(target)) return [target];
  throw new Error('Unknown dispatch target: ' + target);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let selected;
  if (process.env.EVENT_NAME === 'workflow_dispatch') {
    selected = manualRoutes(process.env.DISPATCH_TARGET || 'akerselva');
  } else {
    try {
      const {BASE_SHA,HEAD_SHA} = process.env;
      if (![BASE_SHA,HEAD_SHA].every(s=>/^[a-f0-9]{40}$/.test(s || ''))) throw new Error('Missing PR SHA');
      const changed = execFileSync('git',['diff','--no-renames','--name-only','-z',BASE_SHA+'...'+HEAD_SHA],{maxBuffer:32*1024*1024}).toString().split('\0').filter(Boolean);
      selected = selectRoutes(changed);
    } catch (error) {
      console.warn('Unable to route exact changes; run all suites:', error.message);
      selected = keys;
    }
  }
  appendFileSync(process.env.GITHUB_OUTPUT,keys.map(k=>k+'='+selected.includes(k)).join('\n')+'\n');
  console.log('Selected PlaceCard browser suites:', selected.join(', '));
}
