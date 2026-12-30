import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const safeId = id => typeof id === 'string' && /^[a-zA-Z0-9_]+$/.test(id);
const sourcePath = file => typeof file === 'string' && /^data\/people\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\.json$/.test(file) && !file.split('/').includes('..');
const imageFields = new Set(['image', 'cardImage', 'imageMeta', 'wikidataId']);
const withoutPortrait = p => Object.fromEntries(Object.entries(p).filter(([k]) => !imageFields.has(k)));
const index = (people, label) => {
  const map = new Map();
  for (const p of people) {
    assert.ok(p.id && !map.has(p.id), 'Duplicate or missing person ID in ' + label);
    map.set(p.id, p);
  }
  return map;
};

export function resolveSelections(selections, candidates) {
  assert.ok(Array.isArray(selections) && selections.length >= 1 && selections.length <= 20, 'Select 1–20 reviewed candidates');
  const seen = new Set();
  return selections.map(s => {
    assert.ok(safeId(s.personId) && typeof s.candidateId === 'string' && s.candidateId.length > 0, 'Invalid selection');
    assert.ok(!seen.has(s.personId), 'Duplicate selection: ' + s.personId);
    seen.add(s.personId);
    assert.ok(['normal', 'best_available'].includes(s.approvalMode), 'Invalid approval mode');
    if (s.approvalMode === 'best_available') assert.ok((s.bestAvailableReason || '').trim().length >= 20, 'Missing best available reason');
    const matches = candidates.filter(c => c.personId === s.personId && c.candidateId === s.candidateId);
    assert.equal(matches.length, 1, 'Unknown or duplicate candidate: ' + s.candidateId);
    assert.ok(sourcePath(matches[0].sourceFile), 'Unsafe canonical source path');
    return { selection: s, candidate: matches[0] };
  });
}

export function verifyPeople(before, after, selected, label) {
  const a = index(before, label), b = index(after, label);
  assert.deepEqual([...a.keys()].sort(), [...b.keys()].sort(), 'Person identities changed in ' + label);
  for (const [id, p] of a) {
    const q = b.get(id), expected = selected.get(id);
    if (!expected) { assert.deepEqual(q, p, 'Unselected person changed: ' + id + ' in ' + label); continue; }
    assert.deepEqual(withoutPortrait(q), withoutPortrait(p), 'Non-portrait fields changed: ' + id);
    assert.ok(!p.image && !p.cardImage, 'Existing portrait: ' + id);
    assert.ok(q.image?.startsWith('bilder/kort/people/') && q.cardImage === q.image, 'Missing portrait: ' + id);
    assert.equal(q.imageMeta?.candidateId, expected.candidateId, 'Wrong candidate: ' + id);
    assert.equal(q.imageMeta?.sourcePage, expected.commonsPage, 'Wrong source: ' + id);
  }
}

// Civication is a lighter view of the same canonical People registry. Verify
// the complete index, not just its selected rows, to prevent unrelated drift.
export function verifyCivication(before, after, selected, global) {
  const expected = structuredClone(before);
  const seen = new Set();
  let linked = 0;
  for (const rows of Object.values(expected.categories)) {
    for (const row of rows) {
      assert.ok(!seen.has(row.id), 'Duplicate Civication identity: ' + row.id);
      seen.add(row.id);
      if (!selected.has(row.id)) continue;
      const person = global.get(row.id);
      assert.ok(person?.image && person.cardImage === person.image, 'Missing global portrait: ' + row.id);
      assert.ok(!row.image && !row.cardImage, 'Existing Civication portrait: ' + row.id);
      row.image = person.image;
      row.cardImage = person.cardImage;
      linked++;
    }
  }
  for (const id of selected.keys()) {
    const person = global.get(id);
    if (person?.category?.trim() && person.name?.trim()) {
      assert.ok(seen.has(id), 'Categorized selected person missing from Civication: ' + id);
    }
  }
  assert.deepEqual(after, expected, 'Civication index changed outside the selected portraits');
  return linked;
}

function snapshot() {
  const people = read('data/runtime/people-all.json').files.flatMap(read);
  const places = Object.fromEntries(fs.readdirSync('data/runtime/place-open').filter(f => f.endsWith('.json')).sort().map(f => [f, read(path.join('data/runtime/place-open', f)).people || []]));
  return { people, places, civication: read('data/Civication/historyPeople_index.json') };
}

function prepare() {
  const candidates = read('data/people/people_image_candidates.json');
  let selections, placeId = null;
  if (process.env.GITHUB_EVENT_NAME === 'push') {
    const request = read('data/people/portrait_image_apply_request.json');
    assert.equal(request.schema, 'history_go_people_portrait_apply_request_v1');
    assert.equal(request.status, 'APPROVED_FOR_DRAFT_APPLY_ONLY');
    assert.ok(safeId(request.place_id), 'Invalid place ID');
    placeId = request.place_id;
    selections = request.selections;
    assert.ok(Array.isArray(selections));
    for (const s of selections) {
      assert.equal(s.identity_review, 'verified');
      assert.equal(s.license_review, 'verified');
      assert.ok(s.review_evidence?.commons_page, 'Missing source review');
    }
  } else if ((process.env.REVIEW_PAYLOAD || '').trim()) {
    const payload = JSON.parse(process.env.REVIEW_PAYLOAD);
    assert.equal(payload.version, 2);
    selections = payload.selections;
  } else {
    const ids = (process.env.APPROVED_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
    selections = ids.map(personId => {
      const matches = candidates.filter(c => c.personId === personId);
      assert.equal(matches.length, 1, 'Legacy IDs require exactly one candidate: ' + personId);
      return { personId, candidateId: matches[0].candidateId, approvalMode: 'normal' };
    });
  }
  const chosen = resolveSelections(selections, candidates);
  const before = snapshot();
  const global = index(before.people, 'global');
  const members = placeId ? index(before.places[placeId + '.json'] || [], placeId) : null;
  for (const {selection: s, candidate: c} of chosen) {
    assert.ok(global.has(s.personId), 'Unknown runtime identity: ' + s.personId);
    assert.ok(!global.get(s.personId).image && !global.get(s.personId).cardImage, 'Existing image: ' + s.personId);
    if (members) assert.ok(members.has(s.personId), 'Person not linked to requested place: ' + s.personId);
    if (placeId) {
      assert.equal(s.review_evidence.commons_page, c.commonsPage, 'Reviewed source mismatch');
      if (s.review_evidence.license) assert.equal(s.review_evidence.license, c.license, 'Reviewed license mismatch');
    }
  }
  const normalized = chosen.map(({selection: s}) => ({personId:s.personId,candidateId:s.candidateId,approvalMode:s.approvalMode,...(s.bestAvailableReason ? {bestAvailableReason:s.bestAvailableReason} : {})}));
  const plan = { placeId, selections: normalized, before };
  fs.writeFileSync(process.env.PEOPLE_APPLY_PLAN, JSON.stringify(plan));
  fs.appendFileSync(process.env.GITHUB_ENV, 'REVIEW_PAYLOAD=' + JSON.stringify({version:2,selections:normalized}) + '\nAPPROVED_IDS=' + normalized.map(s=>s.personId).join(',') + '\n');
  console.log('Prepared reviewed selection scope: ' + normalized.length + ', place: ' + (placeId || 'manual'));
}

function audit() {
  const plan = read(process.env.PEOPLE_APPLY_PLAN);
  const candidates = read('data/people/people_image_candidates.json');
  const chosen = resolveSelections(plan.selections, candidates);
  const selected = new Map(chosen.map(({selection:s,candidate:c}) => [s.personId,c]));
  const after = snapshot();
  verifyPeople(plan.before.people, after.people, selected, 'global');
  assert.deepEqual(Object.keys(after.places), Object.keys(plan.before.places), 'Place payload inventory changed');
  const global = index(after.people, 'global');
  let linked = 0;
  for (const [file, before] of Object.entries(plan.before.places)) {
    verifyPeople(before, after.places[file], selected, file);
    for (const p of after.places[file]) if (selected.has(p.id)) {
      const expected = global.get(p.id);
      assert.equal(p.image, expected.image, 'Runtime image mismatch');
      assert.deepEqual(p.imageMeta, expected.imageMeta, 'Runtime metadata mismatch');
      linked++;
    }
  }
  const civicationLinks = verifyCivication(plan.before.civication, after.civication, selected, global);
  console.log('Verified ' + after.people.length + ' global identities, ' + Object.keys(after.places).length + ' place payloads, ' + linked + ' selected links, ' + civicationLinks + ' Civication portraits');
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv[2] === 'prepare') prepare();
  else if (process.argv[2] === 'audit') audit();
  else if (process.argv[2] === 'stage-list') {
    const plan = read(process.env.PEOPLE_APPLY_PLAN);
    const chosen = resolveSelections(plan.selections, read('data/people/people_image_candidates.json'));
    console.log([...new Set(chosen.map(x=>x.candidate.sourceFile))].join('\n'));
  } else throw new Error('Expected prepare, audit or stage-list');
}
