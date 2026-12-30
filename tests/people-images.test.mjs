import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, access, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { isAllowedLicense, loadPeople, regenerateAttributions, applyCandidates, candidateIdFor, rankCandidates, validateEditorialIllustrationMeta, validateEditorialIllustrationFile, validateOriginalGeneratedEditorialMeta, validateOriginalGeneratedEditorialFile } from '../dist/tools/people-image-pipeline.mjs';

assert.equal(isAllowedLicense('Public Domain'), true);
assert.equal(isAllowedLicense('CC0'), true);
assert.equal(isAllowedLicense('CC BY 4.0'), true);
assert.equal(isAllowedLicense('CC BY-SA 4.0'), true);
assert.equal(isAllowedLicense('CC BY-NC 4.0'), false);
assert.equal(isAllowedLicense('CC BY-ND 4.0'), false);
assert.equal(isAllowedLicense('all rights reserved'), false);
assert.equal(isAllowedLicense(''), false);

const cliProbe = spawnSync(process.execPath, [path.resolve('dist/tools/people-image-pipeline.mjs')], {
  cwd: process.cwd(),
  encoding: 'utf8'
});
assert.equal(cliProbe.status, 2, 'CLI entrypoint must execute and reject a missing command');
assert.match(cliProbe.stderr, /Usage: people-image-pipeline/, 'CLI entrypoint prints its command contract');

const validEditorialMeta = {
  source: 'history_go_editorial_illustration',
  mediaType: 'editorial_illustration',
  background: 'transparent',
  sourcePage: 'https://example.org/person',
  referenceImage: 'https://example.org/person.jpg',
  identityReference: 'Official institutional portrait',
  creator: 'History GO with OpenAI image generation',
  credit: 'History GO / OpenAI',
  license: 'CC0 1.0',
  licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  generatedAt: '2026-08-01',
  reviewStatus: 'identity_and_editorial_review_passed',
  disclosure: 'Illustrasjon basert på kontrollert identitetsreferanse; ikke fotografi.'
};
assert.deepEqual(validateEditorialIllustrationMeta(validEditorialMeta), []);
assert.deepEqual(validateEditorialIllustrationMeta({ ...validEditorialMeta, background: '' }), ['background']);
assert.deepEqual(validateEditorialIllustrationMeta({ ...validEditorialMeta, disclosure: '' }), ['disclosure']);
assert.deepEqual(validateEditorialIllustrationMeta({ ...validEditorialMeta, reviewStatus: 'pending' }), ['reviewStatus']);
 
// Separately audit original, user-authorized opaque AI paintings. The
// transparent/Creative Commons branch remains strict and unchanged above.
{
  const generated = JSON.parse(await readFile('data/people/kunst/oslo/people_kunst_oslo.json','utf8'))
    .find(person=>person.id==='bjarne_melgaard');
  const meta=generated?.imageMeta;
  assert.equal(meta?.source,'history_go_original_generated_editorial_portrait');
  assert.equal(meta?.background,'opaque_painted');
  assert.equal(isAllowedLicense(meta.license),false,'Project-specific usage permission is not a CC license');
  assert.deepEqual(validateOriginalGeneratedEditorialMeta(meta),[]);
  assert.deepEqual(validateEditorialIllustrationMeta(meta),[]);
  assert.deepEqual(await validateOriginalGeneratedEditorialFile(generated.image,meta),[]);
  assert.ok(validateOriginalGeneratedEditorialMeta({...meta,approvalEvidence:''}).includes('approvalEvidence'));
  assert.ok(validateOriginalGeneratedEditorialMeta({...meta,license:'CC BY 4.0'}).includes('license'));
  assert.ok(validateOriginalGeneratedEditorialMeta({...meta,referencePages:[]}).includes('referencePages'));
  assert.ok(validateOriginalGeneratedEditorialMeta({...meta,sourceCandidate:'../../other.webp'}).includes('sourceCandidate'));
  assert.ok((await validateOriginalGeneratedEditorialFile(generated.image,{...meta,assetSha256:'0'.repeat(64)})).includes('assetSha256'));
  assert.ok((await validateOriginalGeneratedEditorialFile(generated.image,{...meta,sourceCandidate:'bilder/kort/people/candidates/tjuvholmen/not-found.webp'})).includes('decodeOrCandidateMissing'));
}


async function missing(p){ try { await access(p); return false; } catch { return true; } }
async function fixture(){
  const dir = await mkdtemp(path.join(tmpdir(), 'people-img-'));
  await mkdir(path.join(dir,'data/people/folder'), {recursive:true});
  await mkdir(path.join(dir,'bilder/kort/people'), {recursive:true});
  await writeFile(path.join(dir,'data/people/manifest.json'), JSON.stringify({files:['people/folder/array.json','people/folder/single.json']}, null, 2));
  await writeFile(path.join(dir,'data/people/folder/array.json'), JSON.stringify({people:[{id:'ada',name:'Ada',extra:'keep'}]}, null, 2));
  await writeFile(path.join(dir,'data/people/folder/single.json'), JSON.stringify({id:'hopper',name:'Grace Hopper'}, null, 2));
  return dir;
}
function wikidataEntityResponse(qid, claims){ return new Response(JSON.stringify({ entities: { [qid]: { claims } } })); }
function humanClaim(){ return { mainsnak: { datavalue: { value: { id: 'Q5' } } } }; }
function p18Claim(file){ return { mainsnak: { datavalue: { value: file } } }; }
function candidate(overrides={}){ return { personId:'ada', personName:'Ada', sourceFile:'data/people/folder/array.json', personIndex:0, pointer:'/0', wikidataId:'Q1', commonsFileName:'Ada.jpg', originalImageUrl:'https://upload.wikimedia.org/wikipedia/commons/a/ada.jpg', commonsPage:'https://commons.wikimedia.org/wiki/File:Ada.jpg', creator:'Creator', credit:'Credit', license:'CC BY-SA 4.0', licenseUrl:'https://creativecommons.org/licenses/by-sa/4.0/', width:10, height:10, approved:true, reason:'test', score:100, ...overrides }; }
async function withCwd(dir, fn){ const old=process.cwd(); process.chdir(dir); try { return await fn(); } finally { process.chdir(old); } }

// A real-catalog regression: regeneration must not silently discard credits
// already published in the canonical attribution register.
{
  const existing = JSON.parse(await readFile('data/people/people_image_attributions.json', 'utf8'));
  assert.ok(existing.length > 0, 'canonical attribution register is not empty');
  const entries = await loadPeople();
  const dir = await mkdtemp(path.join(tmpdir(), 'people-credits-regeneration-'));
  try {
    await mkdir(path.join(dir, 'data/people'), { recursive: true });
    await withCwd(dir, async () => {
      await regenerateAttributions(entries, true);
      const first = await readFile('data/people/people_image_attributions.json', 'utf8');
      const regenerated = JSON.parse(first);
      const key = row => JSON.stringify([row.personId, row.file]);
      const byKey = new Map(regenerated.map(row => [key(row), row]));
      const missing = existing.filter(row => !byKey.has(key(row))).map(key);
      assert.deepEqual(missing, [], 'regeneration removed existing person/image credits');
      assert.equal(byKey.size, regenerated.length, 'duplicate regenerated attribution keys');
      const fields = ['source', 'sourcePage', 'creator', 'credit', 'license', 'licenseUrl', 'modification'];
      const normalize = value => String(value ?? '').trim();
      const changed = existing.flatMap(row => {
        const next = byKey.get(key(row));
        return fields.filter(field => normalize(row[field]) !== normalize(next[field]))
          .map(field => ({ personId: row.personId, file: row.file, field }));
      });
      assert.deepEqual(changed, [], 'regenerated credits differ from the canonical register; update reviewed metadata and register together');
      await regenerateAttributions(entries, true);
      const second = await readFile('data/people/people_image_attributions.json', 'utf8');
      assert.equal(second, first, 'real-catalog attribution regeneration is deterministic');
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}


{
  const dir = await mkdtemp(path.join(tmpdir(), 'people-transparent-'));
  const transparent = path.join(dir, 'transparent.png');
  const opaque = path.join(dir, 'opaque.png');
  const jpeg = path.join(dir, 'opaque.jpg');
  await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 20, g: 40, b: 80, alpha: 0 } } })
    .composite([{ input: { create: { width: 32, height: 48, channels: 4, background: { r: 120, g: 80, b: 60, alpha: 1 } } }, left: 16, top: 16 }])
    .png().toFile(transparent);
  await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 20, g: 40, b: 80 } } }).png().toFile(opaque);
  await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 20, g: 40, b: 80 } } }).jpeg().toFile(jpeg);
  assert.deepEqual(await validateEditorialIllustrationFile(transparent), []);
  assert.deepEqual(await validateEditorialIllustrationFile(opaque), ['alphaChannel']);
  assert.deepEqual(await validateEditorialIllustrationFile(jpeg), ['format', 'alphaChannel']);
}

{
  const dir = await fixture();
  await withCwd(dir, async()=>{
    const entries = await loadPeople();
    assert.equal(entries.length, 2);
    assert(entries.some(e=>e.person.id==='ada'));
    assert(entries.some(e=>e.person.id==='hopper'));
    await writeFile('data/people/people_image_candidates.json', JSON.stringify([candidate()], null, 2));
    await applyCandidates([]);
    const after = await readFile('data/people/folder/array.json','utf8');
    assert(!after.includes('imageMeta'), 'dry-run writes nothing');
  });
}

for (const bad of [
  {approved:false},
  {license:'CC BY-NC 4.0'},
  {originalImageUrl:'https://example.com/a.jpg'},
  {sourceFile:'data/people/folder/missing.json'},
  {personId:'missing'}
]) {
  const dir = await fixture();
  await withCwd(dir, async()=>{
    await writeFile('data/people/people_image_candidates.json', JSON.stringify([candidate(bad)], null, 2));
    await assert.rejects(() => applyCandidates(['--write'], async()=>{ throw new Error('fetch should not be reached'); }));
  });
}

{
  const dir = await fixture();
  await withCwd(dir, async()=>{
    await writeFile('data/people/people_image_candidates.json', JSON.stringify([candidate()], null, 2));
    const body = new ReadableStream({ start(c){ c.enqueue(new Uint8Array([1,2,3])); c.close(); } });
    await applyCandidates(['--write'], async()=>new Response(body, {headers:{'content-type':'image/jpeg'}}));
    const data = JSON.parse(await readFile('data/people/folder/array.json','utf8'));
    assert.equal(data.people[0].extra, 'keep');
    assert.equal(data.people[0].image, 'bilder/kort/people/ada.jpg');
    const attr1 = await readFile('data/people/people_image_attributions.json','utf8');
    const attr2 = await readFile('data/people/people_image_attributions.json','utf8');
    assert.equal(attr1, attr2, 'attributions deterministic');
    assert.equal(await missing('bilder/kort/people/ada.tmp'), true);
  });
}


{
  const dir = await fixture();
  await withCwd(dir, async () => {
    await writeFile('data/people/people_image_candidates.json', JSON.stringify([candidate()], null, 2));
    let calls = 0;
    await applyCandidates(['--write'], async () => {
      calls++;
      if (calls === 1) return new Response(null, { status: 429, headers: { 'retry-after': '0' } });
      return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/jpeg' } });
    });
    assert.equal(calls, 2, 'temporary Wikimedia 429 must be retried');
    assert.equal((await readFile('data/people/folder/array.json', 'utf8')).includes('bilder/kort/people/ada.jpg'), true, 'retry saved the canonical image');
  });
}


{
  const { buildCandidates } = await import('../dist/tools/people-image-pipeline.mjs');
  const jpeg = await sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 120, g: 140, b: 160 } } }).jpeg().toBuffer();
  const dir = await fixture();
  await withCwd(dir, async()=>{
    await writeFile('data/people/folder/array.json', JSON.stringify({people:[{id:'ada',name:'Ada',wikidataId:'Q1'}]}, null, 2));
    await buildCandidates(['--ids=ada','--limit=1'], async (url) => {
      const u = String(url);
      if (u.includes('upload.wikimedia.org')) return new Response(jpeg);
      if (u.includes('Q1.json')) return wikidataEntityResponse('Q1', { P31: [humanClaim()], P18: [p18Claim('Ada.jpg')] });
      if (u.includes('commons.wikimedia.org')) return new Response(JSON.stringify({ query: { pages: { 1: { imageinfo: [{ url:'https://upload.wikimedia.org/wikipedia/commons/a/ada.jpg', mime: 'image/jpeg', width:640, height:480, extmetadata: { LicenseShortName:{value:'CC BY-SA 4.0'}, License:{value:'<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>'}, Artist:{value:'Ada Artist'}, Credit:{value:'Ada Credit'} } }] } } } }));
      throw new Error(`unexpected url ${u}`);
    });
    const out = JSON.parse(await readFile('data/people/people_image_candidates.json','utf8'));
    assert.equal(out.length, 1);
    assert.equal(out[0].licenseUrl, 'https://creativecommons.org/licenses/by-sa/4.0/');
    assert.equal(out[0].width, 640);
    assert.equal(out[0].height, 480);
    assert.equal(out[0].commonsPage, 'https://commons.wikimedia.org/wiki/File:Ada.jpg');
  });
}


{
  // A scoped manually supplied Commons filename can be unrelated to the
  // label, and a verified explicit QID must bypass ambiguous name lookup.
  const { buildCandidates } = await import('../dist/tools/people-image-pipeline.mjs');
  const jpeg = await sharp({ create: { width: 640, height: 480, channels: 3, background: { r: 123, g: 145, b: 167 } } }).jpeg().toBuffer();
  const dir = await fixture();
  await withCwd(dir, async () => {
    await writeFile('data/people/folder/array.json', JSON.stringify({ people: [{ id: 'ada', name: 'Ada' }] }));
    const request = { source_hints: { ada: { wikidataId: 'Q2', commonsFiles: ['Archive photograph.jpg'] } } };
    await writeFile('data/people/portrait_image_batch_request.json', JSON.stringify(request));
    const fetcher = async url => {
      const u = String(url);
      if (u.includes('Q2.json')) return wikidataEntityResponse('Q2', { P31: [humanClaim()] });
      if (u.includes('list=search')) return new Response(JSON.stringify({ query: { search: [] } }));
      if (u.includes('upload.wikimedia.org')) return new Response(jpeg);
      if (u.includes('Archive%20photograph.jpg')) return new Response(JSON.stringify({ query: { pages: { 1: { imageinfo: [{
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/archive.jpg', mime: 'image/jpeg', width: 640, height: 480,
        extmetadata: { LicenseShortName: { value: 'CC BY 4.0' }, LicenseUrl: { value: 'https://creativecommons.org/licenses/by/4.0/' }, Artist: { value: 'Archive' }, Credit: { value: 'Archive' } }
      }] } } } }));
      throw new Error('Unexpected lookup: ' + u);
    };
    await buildCandidates(['--ids=ada', '--limit=1', '--request-source-hints'], fetcher);
    const out = JSON.parse(await readFile('data/people/people_image_candidates.json', 'utf8'));
    assert.equal(out.length, 1);
    assert.equal(out[0].wikidataId, 'Q2');
    assert.equal(out[0].commonsFileName, 'Archive photograph.jpg');
    assert.equal(out[0].identity.status, 'review');
    assert.equal(out[0].approved, false);
    await assert.rejects(buildCandidates(['--ids=other', '--limit=1', '--request-source-hints'], fetcher), /out-of-scope source hint/);
  });
}


{
{
  // A licence alone is insufficient: photos without author or credit are
  // excluded before they can invalidate a large place portrait batch.
  const { buildCandidates } = await import('../dist/tools/people-image-pipeline.mjs');
  const dir = await fixture();
  await withCwd(dir, async () => {
    await writeFile('data/people/folder/array.json', JSON.stringify({ people: [{ id: 'ada', name: 'Ada', wikidataId: 'Q1' }] }));
    await buildCandidates(['--ids=ada', '--limit=1'], async (url) => {
      const u = String(url);
      if (u.includes('Q1.json')) return wikidataEntityResponse('Q1', { P31: [humanClaim()], P18: [p18Claim('Ada.jpg')] });
      if (u.includes('commons.wikimedia.org')) return new Response(JSON.stringify({ query: { pages: { 1: { imageinfo: [{
        url: 'https://upload.wikimedia.org/wikipedia/commons/a/ada.jpg', mime: 'image/jpeg', width: 800, height: 600,
        extmetadata: { LicenseShortName: { value: 'CC BY-SA 4.0' } }
      }] } } } }));
      throw new Error('Photo lacking creator should not be downloaded: ' + u);
    });
    const out = JSON.parse(await readFile('data/people/people_image_candidates.json', 'utf8'));
    assert.deepEqual(out, [], 'missing author and credit cannot produce a candidate');
  });
}

  // A licensed pronunciation audio file, as found for Toini Gustafsson, is
  // not a portrait. Also reject zero or absent dimensions before downloading.
  {
    const { buildCandidates } = await import('../dist/tools/people-image-pipeline.mjs');
    for (const meta of [
      { mime: 'audio/wav', width: 0, height: 0 },
      { mime: 'audio/wav', width: 800, height: 600 },
      { mime: 'image/jpeg', width: 0, height: 600 },
      { mime: 'image/jpeg', width: 800 },
      { width: 800, height: 600 }
    ]) {
      const dir = await fixture();
      await withCwd(dir, async () => {
        await writeFile('data/people/folder/array.json', JSON.stringify({ people: [{ id: 'ada', name: 'Ada', wikidataId: 'Q1' }] }));
        let downloads = 0;
        await buildCandidates(['--ids=ada', '--limit=1'], async (url) => {
          const u = String(url);
          if (u.includes('Q1.json')) return wikidataEntityResponse('Q1', { P31: [humanClaim()], P18: [p18Claim('Ada.wav')] });
          if (u.includes('commons.wikimedia.org')) return new Response(JSON.stringify({ query: { pages: { 1: { imageinfo: [{
            url: 'https://upload.wikimedia.org/wikipedia/commons/a/ada.wav', ...meta,
            extmetadata: { LicenseShortName: { value: 'CC0' }, Artist: { value: 'Author' }, Credit: { value: 'Source' } }
          }] } } } }));
          if (u.includes('upload.wikimedia.org')) downloads++;
          throw new Error('Non-image or invalid metadata should not be downloaded: ' + u);
        });
        const out = JSON.parse(await readFile('data/people/people_image_candidates.json', 'utf8'));
        assert.deepEqual(out, [], 'invalid media must not enter the candidate register');
        assert.equal(downloads, 0, 'reject invalid media before fetching bytes');
      });
    }
  }

  assert.equal(candidateIdFor('Rolv_Wesenlund', '57196 Rolv Wesenlund.jpg'), 'rolv_wesenlund__57196_rolv_wesenlund_jpg', 'candidateId is stable');
  const ranked = rankCandidates([candidateFor('p18', { quality: { ...candidateFor('p18').quality, score: 45, tier: 'best_available', warnings: ['lav_kontrast'] } }), candidateFor('better', { personId: 'p18', candidateId: candidateIdFor('p18','Better.jpg'), commonsFileName: 'Better.jpg', quality: { ...candidateFor('p18').quality, score: 95, tier: 'recommended' } })]);
  assert.equal(ranked[0].commonsFileName, 'Better.jpg', 'better strong identity candidate can outrank weak P18');
}
{
  const { analyzeImageBuffer } = await import('../dist/tools/people-image-quality.mjs');
  const make = async (format, pixel, width=128, height=96) => sharp({ create: { width, height, channels: 3, background: pixel } })[format]().toBuffer();
  const normal = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 80, g: 120, b: 170 } } }).composite([{ input: { create: { width: 400, height: 600, channels: 3, background: { r: 220, g: 180, b: 80 } } }, left: 200, top: 0 }]).jpeg().toBuffer();
  const jpegResult = await analyzeImageBuffer(normal);
  assert.equal(jpegResult.quality.analysisStatus, 'complete', 'normal JPEG is fully analyzed');
  assert(jpegResult.quality.meanLuminance > 0, 'normal JPEG has luminance');
  assert(jpegResult.quality.contrast > .1, 'normal JPEG has meaningful contrast');
  for (const [format, image] of [['png', await make('png', { r: 120, g: 140, b: 160 })], ['webp', await make('webp', { r: 120, g: 140, b: 160 })]]) {
    const result = await analyzeImageBuffer(image); assert.equal(result.quality.analysisStatus, 'complete', `${format} is decoded`); assert(!result.quality.warnings.includes('automatisk_bildeanalyse_begrenset'));
  }
  assert((await analyzeImageBuffer(await make('jpeg', { r: 245, g: 245, b: 245 }))).quality.warnings.includes('for_lyst'), 'bright image warns');
  assert((await analyzeImageBuffer(await make('png', { r: 10, g: 10, b: 10 }))).quality.warnings.includes('for_mørkt'), 'dark image warns');
  assert((await analyzeImageBuffer(await make('webp', { r: 128, g: 128, b: 128 }))).quality.warnings.includes('lav_kontrast'), 'low contrast warns');
  const checker = Buffer.alloc(1600 * 1200 * 3); for (let y=0; y<1200; y++) for(let x=0; x<1600; x++){ const i=(y*1600+x)*3; const v=(Math.floor(x / 32) + Math.floor(y / 32)) % 2 ? 255 : 0; checker[i]=checker[i+1]=checker[i+2]=v; }
  const sharpResult = await analyzeImageBuffer(await sharp(checker, { raw: { width:1600, height:1200, channels:3 } }).jpeg().toBuffer());
  assert(sharpResult.quality.sharpness > .28, 'edge-rich image is sharp');
  const blurredResult = await analyzeImageBuffer(await sharp(checker, { raw: { width:1600, height:1200, channels:3 } }).blur(12).jpeg().toBuffer());
  assert(blurredResult.quality.sharpness < sharpResult.quality.sharpness, 'blurred image is less sharp');
  const large = await analyzeImageBuffer(await sharp({ create: { width: 2400, height: 1600, channels:3, background: {r:80,g:90,b:100} } }).jpeg().toBuffer());
  assert.equal(large.quality.width, 2400, 'original oriented dimensions are retained while analysis is resized');
  const invalid = await analyzeImageBuffer(Buffer.from('not an image'));
  assert.equal(invalid.quality.analysisStatus, 'failed'); assert(invalid.quality.hardErrors.includes('filen_kan_ikke_dekodes'));
}

{
  const { analyzeCandidate } = await import('../dist/tools/people-image-pipeline.mjs');
  const image = await sharp({ create: { width: 700, height: 500, channels: 3, background: { r: 110, g: 150, b: 190 } } })
    .composite([{ input: { create: { width: 280, height: 500, channels: 3, background: { r: 220, g: 180, b: 80 } } }, left: 210, top: 0 }])
    .jpeg().toBuffer();
  const analyzed = await analyzeCandidate(candidateFor('real-jpeg'), async () => new Response(image));
  assert.equal(analyzed.quality.analysisStatus, 'complete', 'candidate fetch with a real JPEG performs pixel analysis');
  assert.notEqual(analyzed.quality.meanLuminance, 0, 'regression: candidate is not replaced by zero-value fallback');
  assert.notEqual(analyzed.quality.contrast, 0, 'regression: candidate contrast is not fallback');
  assert.notEqual(analyzed.quality.sharpness, 0, 'regression: candidate sharpness is not fallback');
  assert(!analyzed.quality.warnings.includes('automatisk_bildeanalyse_begrenset'), 'regression: no obsolete decode warning');
}

console.log('people image pipeline tests passed');

{
  const { fetchJsonWithRetry, buildCandidates } = await import('../dist/tools/people-image-pipeline.mjs');
  const delays = [];
  let calls = 0;
  const ok = await fetchJsonWithRetry('https://www.wikidata.org/test', async (url, init) => {
    calls++;
    assert.equal(init.headers['User-Agent'].startsWith('History-Go people-image-rights-pipeline/'), true);
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } });
  }, {}, { sleepMs: async ms => delays.push(ms) });
  assert.deepEqual(ok, { ok: true });
  assert.equal(calls, 1);

  calls = 0;
  const retried = await fetchJsonWithRetry('https://www.wikidata.org/retry', async () => {
    calls++;
    if (calls === 1) return new Response('{}', { status: 503 });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }, {}, { sleepMs: async ms => delays.push(ms) });
  assert.deepEqual(retried, { ok: true });
  assert.equal(calls, 2);

  calls = 0;
  await assert.rejects(() => fetchJsonWithRetry('https://commons.wikimedia.org/fail', async () => {
    calls++;
    return new Response('{}', { status: 503 });
  }, {}, { sleepMs: async ms => delays.push(ms) }), /after 3 attempts/);
  assert.equal(calls, 3);

  calls = 0;
  await assert.rejects(() => fetchJsonWithRetry('https://commons.wikimedia.org/timeout', async (_url, init) => {
    calls++;
    await new Promise((resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(init.signal.reason));
    });
    return new Response('{}');
  }, {}, { timeoutMs: 1, sleepMs: async ms => delays.push(ms) }), /timed out|after 3 attempts/);
  assert.equal(calls, 3);

  delays.length = 0;
  calls = 0;
  await fetchJsonWithRetry('https://www.wikidata.org/rate-limit', async () => {
    calls++;
    if (calls === 1) return new Response('{}', { status: 429, headers: { 'retry-after': '2' } });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }, {}, { sleepMs: async ms => delays.push(ms) });
  assert.equal(delays[0], 2000);

  const dir = await fixture();
  await withCwd(dir, async()=>{
    await writeFile('data/people/folder/array.json', JSON.stringify({people:[{id:'ada',name:'Ada'},{id:'grace',name:'Grace'}]}, null, 2));
    const callsByName = [];
    await buildCandidates(['--ids=ada,grace','--limit=10'], async (url) => {
      const u = String(url);
      if (u.includes('search=Ada')) { callsByName.push('ada'); throw new Error('temporary lookup failure'); }
      if (u.includes('search=Grace') && u.includes('language=en')) return new Response(JSON.stringify({ search: [{ id: 'Q1' }, { id: 'Q2' }] }));
      if (u.includes('search=Grace') && u.includes('language=nb')) return new Response(JSON.stringify({ search: [] }));
      if (u.includes('Q1.json')) return wikidataEntityResponse('Q1', { P31: [humanClaim()] });
      if (u.includes('Q2.json')) return wikidataEntityResponse('Q2', { P31: [humanClaim()], P18: [p18Claim('Grace.jpg')] });
      if (u.includes('commons.wikimedia.org')) return new Response(JSON.stringify({ query: { pages: { 1: { imageinfo: [{ url:'https://upload.wikimedia.org/wikipedia/commons/g/grace.jpg', mime: 'image/jpeg', width:10, height:10, extmetadata: { LicenseShortName:{value:'CC BY-SA 4.0'}, LicenseUrl:{value:'https://creativecommons.org/licenses/by-sa/4.0/'}, Artist:{value:'Artist'}, Credit:{value:'Credit'} } }] } } } }));
      throw new Error(`unexpected url ${u}`);
    });
    const out = JSON.parse(await readFile('data/people/people_image_candidates.json','utf8'));
    assert.equal(out.length, 1);
    assert.equal(out[0].personId, 'grace');
  });
}

{
  const workflow = await readFile('.github/workflows/build-people-image-candidates.yml', 'utf8');
  const draftPrStep = workflow.slice(workflow.indexOf('- name: Open draft PR for candidate batch'));

  assert.match(draftPrStep, /if: \$\{\{ github\.event_name == 'push' \|\| inputs\.open_draft_pr == true \}\}/, 'request pushes publish draft PRs while manual dispatch remains opt-in');
  assert.match(workflow, /if \(placeId && explicitIds\.length\)/, 'place-based discovery must distinguish explicit people IDs from resolved IDs');
  assert.match(draftPrStep, /branch="automation\/people-image-candidates-\$\{\{ github\.run_id \}\}"/, 'draft PR branch uses unique run ID');
  assert.match(draftPrStep, /git add "\$CANDIDATE_FILE"/, 'candidate file is staged explicitly');
  assert.match(draftPrStep, /git add -f "\$REPORT_DIR\/verification\.json" "\$REPORT_DIR\/verification\.md"/, 'ignored verification reports are force-staged explicitly');
  assert.match(draftPrStep, /grep -Ev "\^\(\$\{CANDIDATE_FILE\}\|\$\{REPORT_DIR\}\/verification\\\.\(json\|md\)\)\$"/, 'only candidate and verification files may be staged');
  assert.match(draftPrStep, /git diff --quiet -- "\$CANDIDATE_FILE"/, 'candidate file must change before committing');
  assert.match(draftPrStep, /git push --set-upstream origin HEAD/, 'push uses upstream and current HEAD');
  assert.doesNotMatch(draftPrStep, /git push\s+origin\s+main\b/, 'draft PR step never pushes to main');
  assert.match(draftPrStep, /gh pr create[\s\S]*--draft[\s\S]*--base main[\s\S]*--head "\$branch"/, 'PR is created as a draft against main from automation branch');
  assert.match(draftPrStep, /GH_TOKEN: \$\{\{ github\.token \}\}/, 'gh CLI uses github.token');
  assert.match(draftPrStep, /Allow GitHub Actions to create and approve pull requests/, 'permission failure explains required Actions setting');
}

async function peopleReviewDom(candidates) {
  const { JSDOM } = await import('jsdom');
  const html = await readFile('tools/people-image-review.html', 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://paradispartiet.github.io/History-Go/tools/people-image-review.html',
    runScripts: 'dangerously',
    resources: 'usable',
    beforeParse(window) {
      window.Response = globalThis.Response;
      window.HTMLDialogElement.prototype.showModal = function(){ this.open = true; };
      window.HTMLDialogElement.prototype.close = function(){ this.open = false; };
      window.alert = () => {};
      window.confirm = () => true;
      window.fetch = async (url) => {
        assert.equal(String(url).endsWith('/data/people/people_image_candidates.json'), true);
        return new window.Response(JSON.stringify(candidates), { status: 200, headers: { 'content-type': 'application/json' } });
      };
    }
  });
  for (let i = 0; i < 50; i++) {
    if (dom.window.document.querySelector('article.card') || !dom.window.document.getElementById('status')?.textContent?.includes('Laster')) break;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  return dom;
}

function candidateFor(id, overrides = {}) {
  return candidate({
    personId: id,
    personName: `Person ${id}`,
    wikidataId: `Q${id.replace(/\D/g, '') || '9'}`,
    commonsFileName: `${id}.jpg`,
    originalImageUrl: `https://upload.wikimedia.org/wikipedia/commons/${id}.jpg`,
    commonsPage: `https://commons.wikimedia.org/wiki/File:${id}.jpg`,
    candidateId: candidateIdFor(id, `${id}.jpg`),
    identity: { status: 'strong', source: 'wikidata_p18', wikidataId: `Q${id.replace(/\D/g, '') || '9'}`, evidence: ['Wikidata P18 references this Commons file'] },
    quality: { tier: 'recommended', score: 90, width: 800, height: 1000, minSide: 800, aspectRatio: 0.8, meanLuminance: 0.5, clippedHighlightsRatio: 0, crushedShadowsRatio: 0, contrast: 0.3, sharpness: 0.7, warnings: [], hardErrors: [], analysisStatus: 'complete', analyzerVersion: 'people-image-quality-v2' },
    faceDetection: { status: 'unavailable', faceCount: null },
    rank: 1, recommendedForReview: true, bestAvailable: false,
    approved: false,
    ...overrides
  });
}

{
  const dom = await peopleReviewDom([candidateFor('p1')]);
  const { document, localStorage } = dom.window;
  assert.equal(document.querySelector('img')?.getAttribute('src'), 'https://upload.wikimedia.org/wikipedia/commons/p1.jpg', 'rendering uses originalImageUrl');
  assert(document.querySelector('button[data-action="select"]'), 'select button exists');
  document.querySelector('button[data-action="select"]').click();
  assert(document.querySelector('button[data-action="approve"]'), 'approve button exists');
  assert(document.querySelector('button[data-action="maybe"]'), 'usikker button exists');
  assert(document.querySelector('button[data-action="reject"]'), 'reject button exists');
  for (const key of ['correctPerson','identifiable','singleClearPerson','suitableForCard','acceptableCrop','acceptableExposure','sharpEnough','noProblematicTextOrWatermark']) document.querySelector(`input[data-criterion="${key}"]`).click();
  document.querySelector('button[data-action="approve"]').click();
  const saved = JSON.parse(localStorage.getItem('hg_people_image_review_v2'));
  assert.equal(saved.p1.decision, 'approve', 'review stored under people storage key');
  assert.equal(saved.p1.personId, 'p1');
}

{
  const dom = await peopleReviewDom(Array.from({ length: 6 }, (_, i) => candidateFor(`p${i + 1}`)));
  const { document, localStorage } = dom.window;
  for (let i = 0; i < 6; i++) { document.querySelectorAll('button[data-action="select"]')[i].click(); for (const key of ['correctPerson','identifiable','singleClearPerson','suitableForCard','acceptableCrop','acceptableExposure','sharpEnough','noProblematicTextOrWatermark']) document.querySelectorAll(`input[data-criterion="${key}"]`)[i].click(); document.querySelectorAll('article.card')[i].querySelector('button[data-action="approve"]').click(); }
  const saved = JSON.parse(localStorage.getItem('hg_people_image_review_v2'));
  assert.equal(Object.values(saved).filter((entry) => entry.decision === 'approve').length, 5, 'max five approvals enforced');
  document.getElementById('copyApproved').click();
  assert.match(document.getElementById('copyText').value, /p1__p1_jpg/, 'candidate IDs exported as comma-separated candidate IDs');
}

{
  const dir = await fixture();
  await withCwd(dir, async()=>{
    await writeFile('data/people/folder/array.json', JSON.stringify({people:[{id:'ada',name:'Ada'},{id:'hopper',name:'Grace Hopper'}]}, null, 2));
    const all = [candidateFor('ada', { personId:'ada', personName:'Ada', approved:false }), candidateFor('hopper', { personId:'hopper', personName:'Grace Hopper', sourceFile:'data/people/folder/array.json', personIndex:1, pointer:'/1', approved:false })];
    for (let i = 0; i < 7; i++) all.push(candidateFor(`unused${i}`, { sourceFile:'data/people/folder/array.json', personIndex:99, approved:false }));
    const before = JSON.stringify(all, null, 2);
    await writeFile('data/people/people_image_candidates.json', before);
    await applyCandidates(['--approved-ids=ada,hopper']);
    assert.equal(await readFile('data/people/people_image_candidates.json','utf8'), before, 'candidate file unchanged after dry-run');
    const source = await readFile('data/people/folder/array.json','utf8');
    assert(!source.includes('imageMeta'), 'dry-run writes nothing with explicit approved IDs');
  });
}

for (const [args, message] of [
  [['--approved-ids=missing'], /must exist exactly once/],
  [['--approved-ids=ada,ada'], /duplicate/],
  [['--approved-ids=' + Array.from({ length: 21 }, (_, i) => `id${i}`).join(',')], /at most 20/]
]) {
  const dir = await fixture();
  await withCwd(dir, async()=>{
    await writeFile('data/people/people_image_candidates.json', JSON.stringify([candidateFor('ada')], null, 2));
    await assert.rejects(() => applyCandidates(args), message);
  });
}

{
  const dir = await fixture();
  await withCwd(dir, async()=>{
    await writeFile('data/people/folder/array.json', JSON.stringify({people:[{id:'ada',name:'Ada'},{id:'hopper',name:'Grace Hopper'}]}, null, 2));
    const all = [candidateFor('ada', { personId:'ada', personName:'Ada' }), candidateFor('hopper', { personId:'hopper', personName:'Grace Hopper', sourceFile:'data/people/folder/array.json', personIndex:1, pointer:'/1' })];
    for (let i = 0; i < 7; i++) all.push(candidateFor(`unused${i}`, { approved:false }));
    const before = JSON.stringify(all, null, 2);
    await writeFile('data/people/people_image_candidates.json', before);
    let downloads = 0;
    await applyCandidates(['--write','--approved-ids=ada,hopper'], async()=>{
      downloads++;
      return new Response(new ReadableStream({ start(c){ c.enqueue(new Uint8Array([1,2,3])); c.close(); } }), {headers:{'content-type':'image/jpeg'}});
    });
    assert.equal(downloads, 2, 'write handles only selected candidates');
    const data = JSON.parse(await readFile('data/people/folder/array.json','utf8'));
    assert.equal(data.people[0].image, 'bilder/kort/people/ada.jpg');
    assert.equal(data.people[1].image, 'bilder/kort/people/hopper.jpg');
    assert.equal(await readFile('data/people/people_image_candidates.json','utf8'), before, 'candidate file remains unchanged after write');
  });
}


{
  // Cropping one documented sitter must yield a genuine single-person local
  // derivative, not leave the original multi-person image on the Person card.
  const dir = await fixture();
  await withCwd(dir, async () => {
    const src = await sharp({ create: { width: 1000, height: 1200, channels: 3,
      background: { r: 95, g: 125, b: 140 } } }).jpeg().toBuffer();
    const selection = candidate({
      crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.5 }
    });
    await writeFile('data/people/people_image_candidates.json', JSON.stringify([selection]));
    await applyCandidates(['--write'], async () =>
      new Response(new Uint8Array(src), { headers: { 'content-type': 'image/jpeg' } }));
    const meta = await sharp('bilder/kort/people/ada.jpg').metadata();
    assert.equal(meta.width, 500, 'reviewed crop width');
    assert.equal(meta.height, 600, 'reviewed crop height');
    const person = JSON.parse(await readFile('data/people/folder/array.json', 'utf8')).people[0];
    assert.match(person.imageMeta.modification, /cropped/i);
    assert.deepEqual(person.imageMeta.crop, selection.crop);
    const credits = JSON.parse(await readFile('data/people/people_image_attributions.json', 'utf8'));
    assert.match(credits[0].modification, /cropped/i, 'disclose the adaptation in credits');
  });
}


 // Generic apply-scope contract: exact candidate selection, unchanged identities
 // and non-portrait fields, preservation of existing person cards.
 {
   const { resolveSelections, verifyPeople, verifyCivication } = await import('../scripts/people-image-apply-scope.mjs');
   const candidate = {personId:'a',candidateId:'a__one',sourceFile:'data/people/sport/a.json',commonsPage:'https://commons.wikimedia.org/wiki/File:A.jpg'};
   const other = {...candidate,candidateId:'a__two'};
   const selection = {personId:'a',candidateId:'a__two',approvalMode:'normal'};
   assert.equal(resolveSelections([selection],[candidate,other])[0].candidate.candidateId,'a__two');
   assert.throws(()=>resolveSelections([selection,selection],[other]),/Duplicate selection/);
   assert.throws(()=>resolveSelections([selection],[candidate]),/Unknown or duplicate candidate/);
   assert.throws(()=>resolveSelections([selection],[{...other,sourceFile:'data/people/../unsafe.json'}]),/Unsafe canonical/);
   assert.throws(()=>resolveSelections([{...selection,approvalMode:'best_available'}],[other]),/Missing best available reason/);
   const before = [{id:'a',name:'A'},{id:'b',name:'B',image:'old.webp'}];
   const after = [{...before[0],image:'bilder/kort/people/a.jpg',cardImage:'bilder/kort/people/a.jpg',imageMeta:{candidateId:other.candidateId,sourcePage:other.commonsPage}},before[1]];
   const selected = new Map([['a',other]]);
   verifyPeople(before,after,selected,'test place');
   const civBefore = {person_count:2,categories:{sport:[{id:'a',name:'A',category:'sport'},{id:'b',name:'B',category:'sport',image:'old.webp'}]}};
   const civAfter = structuredClone(civBefore);
   Object.assign(civAfter.categories.sport[0],{image:after[0].image,cardImage:after[0].cardImage});
   const globalAfter = new Map(after.map(p=>[p.id,{...p,category:'sport'}]));
   assert.equal(verifyCivication(civBefore,civAfter,selected,globalAfter),1);
   assert.throws(()=>verifyCivication(civBefore,civBefore,selected,globalAfter),/changed outside/);
   const unrelated = structuredClone(civAfter);
   unrelated.categories.sport[1].image='wrong.jpg';
   assert.throws(()=>verifyCivication(civBefore,unrelated,selected,globalAfter),/changed outside/);
   const removed = structuredClone(civAfter);
   removed.categories.sport.pop();
   assert.throws(()=>verifyCivication(civBefore,removed,selected,globalAfter),/changed outside/);
   assert.throws(()=>verifyCivication({person_count:0,categories:{}},{person_count:0,categories:{}},selected,globalAfter),/missing from Civication/);
   const unclassified = new Map([['a',{...after[0],category:''}]]);
   assert.equal(verifyCivication({person_count:0,categories:{}},{person_count:0,categories:{}},selected,unclassified),0);

   assert.throws(()=>verifyPeople(before,after.slice(0,1),selected,'test place'),/identities changed/);
   assert.throws(()=>verifyPeople(before,[after[0],{...after[1],image:'changed.webp'}],selected,'test place'),/Unselected person changed/);
   assert.throws(()=>verifyPeople(before,[{...after[0],name:'Wrong'},after[1]],selected,'test place'),/Non-portrait fields changed/);
   assert.throws(()=>verifyPeople([{...before[0],image:'old.jpg'},before[1]],after,selected,'test place'),/Existing portrait/);
   assert.throws(()=>verifyPeople(before,[{...after[0],imageMeta:{candidateId:'a__one',sourcePage:other.commonsPage}},after[1]],selected,'test place'),/Wrong candidate/);
 }
