import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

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

function verifyExactRepairPortrait(p, q, r, id) {
  assert.ok(r && p.image === r.oldImage && p.cardImage === r.oldCardImage && !p.imageMeta && !p.wikidataId, 'Exact repair preimage mismatch: ' + id);
  assert.equal(q.image, r.imagePath, 'Wrong repaired image: ' + id);
  assert.equal(q.cardImage, r.cardImagePath, 'Wrong repaired card: ' + id);
  assert.equal(q.wikidataId,r.wikidataId,'Wrong repaired Wikidata ID: '+id);
  assert.deepEqual(q.imageMeta,{
    source:'wikimedia_commons',sourcePage:r.commonsPage,creator:r.creator,credit:r.credit,license:r.license,licenseUrl:r.licenseUrl,
    originalImageUrl:r.originalImageUrl,originalSha256:r.originalSha256,reviewStatus:'manually_approved',candidateId:r.candidateId,approvalMode:'normal',retrievedAt:'2027-01-02',
    ...(r.adjacentCredit?{adjacentCredit:true}:{}),...(r.preserveFullImage?{preserveFullImage:true}:{}),
    ...(r.paddedCard?{modification:'Separate lossless transparent padding for circular card; original and watermark preserved',cardSha256:r.paddedCard.generatedCardSha256}:{})
  },'Wrong exact repaired portrait attribution/rights: '+id);
}

export function verifyPeople(before, after, selected, label, repair = null) {
  const a = index(before, label), b = index(after, label);
  assert.deepEqual([...a.keys()].sort(), [...b.keys()].sort(), 'Person identities changed in ' + label);
  for (const [id, p] of a) {
    const q = b.get(id), expected = selected.get(id);
    if (!expected) { assert.deepEqual(q, p, 'Unselected person changed: ' + id + ' in ' + label); continue; }
    assert.deepEqual(withoutPortrait(q), withoutPortrait(p), 'Non-portrait fields changed: ' + id);
    if (repair) verifyExactRepairPortrait(p,q,repair.get(id),id);
    else {
      assert.ok(!p.image && !p.cardImage, 'Existing portrait: ' + id);
      assert.ok(q.image?.startsWith('bilder/kort/people/') && q.cardImage === q.image, 'Missing portrait: ' + id);
    }
    assert.equal(q.imageMeta?.candidateId, expected.candidateId, 'Wrong candidate: ' + id);
    assert.equal(q.imageMeta?.sourcePage, expected.commonsPage, 'Wrong source: ' + id);
  }
}

// Civication is a lighter view of the same canonical People registry. Verify
// the complete index, not just its selected rows, to prevent unrelated drift.
export function verifyCivication(before, after, selected, global, repair = null) {
  const expected = structuredClone(before);
  const seen = new Set();
  let linked = 0;
  for (const rows of Object.values(expected.categories)) {
    for (const row of rows) {
      assert.ok(!seen.has(row.id), 'Duplicate Civication identity: ' + row.id);
      seen.add(row.id);
      if (!selected.has(row.id)) continue;
      const person = global.get(row.id);
      if (repair) {
        const r=repair.get(row.id);
        assert.ok(r && row.image===r.oldImage && row.cardImage===r.oldCardImage,'Exact Civication repair preimage mismatch: '+row.id);
        assert.ok(person && person.image===r.imagePath && person.cardImage===r.cardImagePath,'Missing exact global portrait: '+row.id);
        if (r.adjacentCredit || r.preserveFullImage) {
          // Compact surfaces cannot satisfy the reviewed portrait rights.
          delete row.image;
          delete row.cardImage;
          continue;
        }
      } else {
        assert.ok(person?.image && person.cardImage === person.image, 'Missing global portrait: ' + row.id);
        assert.ok(!row.image && !row.cardImage, 'Existing Civication portrait: ' + row.id);
      }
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

async function prepare(exact = false) {
  const candidates = read('data/people/people_image_candidates.json');
  let selections, placeId = null;
  if (exact) {
    assert.ok(!(process.env.REVIEW_PAYLOAD || '').trim() && !(process.env.APPROVED_IDS || '').trim(),'Exact repair does not accept alternate selections');
    const {approvedMissingFiveSelections}=await import('../dist/tools/people-image-missing-five-guard.mjs');
    selections=approvedMissingFiveSelections(process.cwd());
  } else if (process.env.GITHUB_EVENT_NAME === 'push') {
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
  let repair=null;
  if(exact){
    const {validateApprovedMissingFive}=await import('../dist/tools/people-image-missing-five-guard.mjs');
    repair=validateApprovedMissingFive(process.cwd(),chosen.map(x=>x.candidate),selections);
    before.canonical=read(chosen[0].candidate.sourceFile);
    before.attributions=read('data/people/people_image_attributions.json');
    before.placeNonPeople=snapshotExactPlaceNonPeople(process.cwd());
  }
  const global = index(before.people, 'global');
  const members = placeId ? index(before.places[placeId + '.json'] || [], placeId) : null;
  for (const {selection: s, candidate: c} of chosen) {
    assert.ok(global.has(s.personId), 'Unknown runtime identity: ' + s.personId);
    if (exact) {
      const r=repair.get(s.personId),p=global.get(s.personId);
      assert.ok(r && p.image===r.oldImage && p.cardImage===r.oldCardImage && !p.imageMeta && !p.wikidataId,'Exact runtime preimage mismatch: '+s.personId);
      let links=0;
      for(const people of Object.values(before.places)) for(const row of people) if(row.id===s.personId){
        assert.ok(row.image===r.oldImage && row.cardImage===r.oldCardImage && !row.imageMeta && !row.wikidataId,'Exact linked preimage mismatch: '+s.personId);links++;
      }
      assert.ok(links>0,'No linked place payload: '+s.personId);
      const compact=Object.values(before.civication.categories).flat().filter(row=>row.id===s.personId);
      assert.equal(compact.length,1,'Missing compact identity: '+s.personId);
      assert.equal(compact[0].image,r.oldImage,'Exact compact preimage mismatch: '+s.personId);
      assert.equal(compact[0].cardImage,r.oldCardImage,'Exact compact card preimage mismatch: '+s.personId);
    } else assert.ok(!global.get(s.personId).image && !global.get(s.personId).cardImage, 'Existing image: ' + s.personId);
    if (members) assert.ok(members.has(s.personId), 'Person not linked to requested place: ' + s.personId);
    if (placeId) {
      assert.equal(s.review_evidence.commons_page, c.commonsPage, 'Reviewed source mismatch');
      if (s.review_evidence.license) assert.equal(s.review_evidence.license, c.license, 'Reviewed license mismatch');
    }
  }
  const normalized = chosen.map(({selection: s}) => ({personId:s.personId,candidateId:s.candidateId,approvalMode:s.approvalMode,...(s.bestAvailableReason ? {bestAvailableReason:s.bestAvailableReason} : {})}));
  const plan = { ...(exact?{mode:'exact-missing-five'}:{}), placeId, selections: normalized, before };
  fs.writeFileSync(process.env.PEOPLE_APPLY_PLAN, JSON.stringify(plan));
  fs.appendFileSync(process.env.GITHUB_ENV, 'REVIEW_PAYLOAD=' + JSON.stringify({version:2,selections:normalized}) + '\nAPPROVED_IDS=' + normalized.map(s=>s.personId).join(',') + '\n');
  console.log('Prepared reviewed selection scope: ' + normalized.length + ', place: ' + (placeId || 'manual'));
}

async function audit(exact = false) {
  const plan = read(process.env.PEOPLE_APPLY_PLAN);
  const candidates = read('data/people/people_image_candidates.json');
  const chosen = resolveSelections(plan.selections, candidates);
  const selected = new Map(chosen.map(({selection:s,candidate:c}) => [s.personId,c]));
  let repair=null;
  if (exact){
    assert.equal(plan.mode,'exact-missing-five');
    const {readApprovedMissingFiveRules}=await import('../dist/tools/people-image-missing-five-guard.mjs');
    repair=readApprovedMissingFiveRules(process.cwd(),chosen.map(x=>x.candidate),plan.selections);
    verifyPeople(plan.before.canonical,read(chosen[0].candidate.sourceFile),selected,'canonical',repair);
    await verifyExactRepairAssets(repair,plan.before.attributions);
  } else assert.notEqual(plan.mode,'exact-missing-five','Exact repair needs dedicated audit');
  const after = snapshot();
  if(exact) assert.deepEqual(snapshotExactPlaceNonPeople(process.cwd()),plan.before.placeNonPeople,'Non-People place payload fields changed');
  verifyPeople(plan.before.people, after.people, selected, 'global',repair);
  assert.deepEqual(Object.keys(after.places), Object.keys(plan.before.places), 'Place payload inventory changed');
  const global = index(after.people, 'global');
  let linked = 0;
  for (const [file, before] of Object.entries(plan.before.places)) {
    verifyPeople(before, after.places[file], selected, file,repair);
    for (const p of after.places[file]) if (selected.has(p.id)) {
      const expected = global.get(p.id);
      assert.equal(p.image, expected.image, 'Runtime image mismatch');
      if(exact) assert.equal(p.cardImage,expected.cardImage,'Runtime card mismatch');
      assert.deepEqual(p.imageMeta, expected.imageMeta, 'Runtime metadata mismatch');
      linked++;
    }
  }
  const civicationLinks = verifyCivication(plan.before.civication, after.civication, selected, global,repair);
  console.log('Verified ' + after.people.length + ' global identities, ' + Object.keys(after.places).length + ' place payloads, ' + linked + ' selected links, ' + civicationLinks + ' Civication portraits');
}

// Every non-People section of every runtime place is pinned separately.
export function snapshotExactPlaceNonPeople(root) {
  const dir=path.join(root,'data/runtime/place-open');
  return Object.fromEntries(fs.readdirSync(dir).filter(f=>f.endsWith('.json')).sort().map(f=>{
    const obj=JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'));
    const {people,...other}=obj;
    return [f,createHash('sha256').update(JSON.stringify(other)).digest('hex')];
  }));
}
export function exactRepairChangedPaths(paths,plan,repair) {
  const required=new Set(['data/people/musikk/oslo/people_musikk_oslo.json','data/people/people_image_attributions.json','data/Civication/historyPeople_index.json']);
  for(const r of repair.values()) {required.add(r.imagePath);required.add(r.cardImagePath);}
  for(const [file,people] of Object.entries(plan.before.places)) if(people.some(p=>repair.has(p.id))) required.add('data/runtime/place-open/'+file);
  const allowedShard=f=>f==='data/runtime/people-all.json'||/^data\/runtime\/people-all\/part-\d+\.json$/.test(f);
  const changed=new Set(paths);
  for(const f of changed) assert.ok(required.has(f)||allowedShard(f),'Unexpected exact repair output path: '+f);
  for(const f of required) assert.ok(changed.has(f),'Missing exact repair output: '+f);
  assert.ok([...changed].some(f=>/^data\/runtime\/people-all\/part-\d+\.json$/.test(f)),'Missing People shard changes');
  return [...changed].sort();
}
async function stageExactList(){
  const plan=read(process.env.PEOPLE_APPLY_PLAN);
  assert.equal(plan.mode,'exact-missing-five');
  const chosen=resolveSelections(plan.selections,read('data/people/people_image_candidates.json'));
  const {readApprovedMissingFiveRules}=await import('../dist/tools/people-image-missing-five-guard.mjs');
  const repair=readApprovedMissingFiveRules(process.cwd(),chosen.map(x=>x.candidate),plan.selections);
  const git=(args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:64*1024*1024}).split('\0').filter(Boolean);
  const paths=exactRepairChangedPaths([...git(['diff','--name-only','-z','HEAD']),...git(['ls-files','--others','--exclude-standard','-z'])],plan,repair);
  console.log(paths.join('\n'));
}
// Exact owner-reviewed original hashes, dimensions, lossless watermark card and
// attribution ledger. No other ledger entries may change during this repair.
export async function verifyExactRepairAssets(repair,beforeLedger) {
  const {default:sharp}=await import('sharp');
  const hash=(b,algorithm='sha256')=>createHash(algorithm).update(b).digest('hex');
  const ledger=read('data/people/people_image_attributions.json');
  assert.deepEqual(ledger.filter(a=>!repair.has(a.personId)),beforeLedger.filter(a=>!repair.has(a.personId)),'Unreviewed attribution ledger entries changed');
  for (const [id,r] of repair) {
    const original=fs.readFileSync(r.imagePath);
    assert.equal(original.length,r.originalBytes,'Original byte length mismatch: '+id);
    assert.equal(hash(original),r.originalSha256,'Original SHA256 mismatch: '+id);
    assert.equal(hash(original,'sha1'),r.originalSha1,'Original SHA1 mismatch: '+id);
    const info=await sharp(original,{failOn:'error',limitInputPixels:100_000_000}).metadata();
    assert.equal(info.format,'jpeg');assert.equal(info.width,r.width);assert.equal(info.height,r.height);
    if(r.paddedCard){
      const card=fs.readFileSync(r.cardImagePath), meta=await sharp(card).metadata();
      assert.equal(hash(card),r.paddedCard.generatedCardSha256,'Exact padded card checksum mismatch: '+id);
      assert.equal(meta.format,'png');assert.equal(meta.width,780);assert.equal(meta.height,780);assert.equal(meta.hasAlpha,true);
      const [left,top]=r.paddedCard.offset;
      const actual=await sharp(card).extract({left,top,width:r.width,height:r.height}).ensureAlpha().raw().toBuffer();
      const expected=await sharp(original).ensureAlpha().raw().toBuffer();
      assert.ok(actual.equals(expected),'Full original watermark pixels changed: '+id);
    }
    const rows=ledger.filter(a=>a.personId===id&&a.file===r.imagePath);
    assert.equal(rows.length,1,'Missing unique attribution ledger record: '+id);
    const a=rows[0];
    for(const key of ['creator','credit','license','licenseUrl'])assert.equal(a[key],r[key],'Wrong ledger attribution: '+id+' '+key);
    assert.equal(a.source,'wikimedia_commons');assert.equal(a.sourcePage,r.commonsPage);
    assert.equal(a.name,r.personName);
    if(r.paddedCard)assert.equal(a.modification,'Separate lossless transparent padding for circular card; original and watermark preserved');
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv[2] === 'prepare') await prepare();
  else if (process.argv[2] === 'prepare-exact-five') await prepare(true);
  else if (process.argv[2] === 'audit') await audit();
  else if (process.argv[2] === 'audit-exact-five') await audit(true);
  else if (process.argv[2] === 'stage-list-exact-five') await stageExactList();
  else if (process.argv[2] === 'stage-list') {
    const plan = read(process.env.PEOPLE_APPLY_PLAN);
    const chosen = resolveSelections(plan.selections, read('data/people/people_image_candidates.json'));
    console.log([...new Set(chosen.map(x=>x.candidate.sourceFile))].join('\n'));
  } else throw new Error('Expected prepare, audit or stage-list');
}
