#!/usr/bin/env node
// Nedre Foss: verify the real PlaceCard, QuizCard flip, active quiz and Fagverk
// with touch/mobile, iPad-sized WebKit and desktop Chromium. This is distinct
// from static JSON parity. Run from repo root with installed Playwright browsers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium, webkit } from 'playwright';

const root = process.cwd();
const id = 'nedre_foss';
const sourcePath = 'data/places/natur/oslo/places_oslo_natur_akerselvarute/nedre_foss.json';
const quizPath = 'data/quiz/historie/nedre_foss_sets.json';
const quizCardPath = 'data/quizcards/historie/nedre_foss_quizcard_v1.json';
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));

const placeManifest = read('data/places/manifest.json');
const quizManifest = read('data/quiz/manifest.json');
const cardManifest = read('data/quizcards/historie/manifest.json');
const sourcePlace = read(sourcePath);
const runtime = read('data/runtime/place-open/' + id + '.json').place;
const quiz = read(quizPath);
const card = read(quizCardPath).cards.find(row => row.targetId === id);
const legacy = read('data/knowledge/preserved_quiz_sources/nedre_foss_legacy_20261204.json');
const units = new Map(read('data/knowledge/knowledge_units.generated.json').units.map(u => [u.knowledge_unit_id, u]));

assert.equal(sourcePlace.id, id);
assert.equal(runtime.id, id);
assert.ok(placeManifest.files.includes(sourcePath.replace(/^data\//, '')));
assert.ok(quizManifest.sets.some(row => row.targetId === id));
assert.ok(cardManifest.collections.includes('nedre_foss_quizcard_v1.json'));
assert.equal(sourcePlace.fagverk.status, 'curated');
assert.equal(runtime.fagverk.status, 'curated');
assert.ok(sourcePlace.image && sourcePlace.frontImage);
assert.notEqual(sourcePlace.image, sourcePlace.frontImage);
assert.equal(runtime.image, sourcePlace.image);
assert.equal(runtime.frontImage, sourcePlace.frontImage);
assert.notEqual(sourcePlace.imageMeta.sourceSha256, sourcePlace.frontImageMeta.sourceSha256);
assert.ok(fs.existsSync(path.join(root, sourcePlace.image)));
assert.ok(fs.existsSync(path.join(root, sourcePlace.frontImage)));
// Card artwork is a separate V1 production gate; this test does not claim it exists.
assert.deepEqual(quiz.sets.map(s=>s.questions.length), [7,7,7,7]);
const questions = quiz.sets.flatMap(set => set.questions);
assert.equal(questions.length, 28);
assert.equal(questions.filter(q => q.knowledge_link_status === 'linked').length, 28);
assert.equal(legacy.questions.length,42);
assert.equal(new Set(legacy.questions.flatMap(q=>q.knowledge_unit_ids)).size,48);
for (const q of [...legacy.questions,...questions]) for (const ku of q.knowledge_unit_ids) {
  assert.ok(units.get(ku)?.quiz_refs.includes(q.quiz_id), 'Missing Knowledge reference: '+ku);
}
const retired=new Set(legacy.questions.map(q=>q.quiz_id));
assert.ok(questions.every(q=>!retired.has(q.quiz_id)));
assert.equal(card.questions.length, 10);
const byId = new Map(questions.map(q => [q.id, q]));
for (const q of card.questions) {
  const source = byId.get(q.sourceQuestionId);
  assert.ok(source, 'QuizCard references a missing fullquiz question');
  assert.equal(source.knowledge_link_status, 'linked');
  assert.equal(q.question, source.question);
  assert.equal(q.answer, source.answer);
  assert.equal(q.answerIndex, source.answerIndex);
  assert.equal(q.sourceQuizId, source.quiz_id);
  assert.deepEqual(q.knowledge_unit_ids, source.knowledge_unit_ids);
}

const mime = {
 '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.json':'application/json',
 '.css':'text/css', '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml', '.woff2':'font/woff2'
};
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, {'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
const outDir = 'artifacts/nedre_foss-real-app';
fs.mkdirSync(outDir, {recursive:true});
const modes = [
  {name:'phone-390',engine:chromium,width:390,height:844,mobile:true,touch:true},
  {name:'ipad-webkit-834',engine:webkit,width:834,height:1112,mobile:true,touch:true},
  {name:'desktop-1440',engine:chromium,width:1440,height:1000,mobile:false,touch:false}
];
try {
  for (const mode of modes) {
    const browser = await mode.engine.launch({
      headless:true,
      ...(mode.engine === chromium ? {args:['--no-sandbox','--disable-dev-shm-usage']} : {})
    });
    const context = await browser.newContext({
      viewport:{width:mode.width,height:mode.height},
      isMobile:mode.mobile,hasTouch:mode.touch,locale:'nb-NO'
    });
    try {
      await context.addInitScript(() => {
        localStorage.setItem('hg_onboarding_shown_v1','1');
        localStorage.setItem('HG_TEST_MODE','1');
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(String(error)));
      const pendingQuizRequests = new Set();
      const quizFailures = [];
      const isLocalQuizRequest = request => {
        const url = new URL(request.url());
        return url.origin === base && url.pathname.startsWith('/data/quiz/');
      };
      page.on('request', request => {
        if (isLocalQuizRequest(request)) pendingQuizRequests.add(request);
      });
      page.on('requestfinished', request => pendingQuizRequests.delete(request));
      page.on('requestfailed', request => {
        if (isLocalQuizRequest(request)) quizFailures.push({
          url:request.url(), error:request.failure()?.errorText || 'unknown'
        });
        pendingQuizRequests.delete(request);
      });
      // A PlaceCard summary can initiate the manifest/index load. Do not
      // destroy the current document while the real quiz engine is fetching
      // its files. Await the existing public API, not a mock or fixed sleep.
      const settleQuizBeforeNavigation = async () => {
        await page.waitForFunction(() => typeof window.QuizEngine?.getTargetSummary === 'function',
          null,{timeout:45000});
        const summary = await page.evaluate(id => window.QuizEngine.getTargetSummary(id), id);
        assert.equal(summary.targetId,id);
        assert.equal(summary.totalSets,4);
        assert.equal(summary.hasAny,true);
        const deadline=Date.now()+45000;
        while(pendingQuizRequests.size){
          if(Date.now()>deadline)throw Error('Quiz requests still pending before navigation: '+
            [...pendingQuizRequests].map(request=>request.url()).join(', '));
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        assert.deepEqual(quizFailures,[],mode.name+': failed local quiz requests before navigation');
      };
      await page.goto(base + '/index.html?hgTest=1#/place/' + id, {waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(id => window.__HG_APP_READY__ === true &&
        window.__HG_ROUTER_STARTED__ === true &&
        document.querySelector('#placeCard')?.dataset.currentPlaceId === id, id, {timeout:90000});
      await page.waitForFunction(() => document.querySelector('#pcFrontImage')?.complete &&
        document.querySelector('#pcFrontImage')?.naturalWidth > 0, null, {timeout:45000});
      await page.screenshot({path:`${outDir}/${mode.name}-front.png`});
      // Opt-in final collections QA. Run only once all four canonical collections
      // and the final PlaceCard profile have actually been materialized.
      if (process.env.HG_NEDRE_FOSS_FINAL_COLLECTIONS === '1') {
        const payload = read('data/runtime/place-open/' + id + '.json');
        assert.deepEqual(sourcePlace.place_card_profile?.collection_ids,
          ['people','objects','brands','historical_events']);
        const person = payload.people.find(x=>x.id==='friedrich_gruner');
        const objects = payload.place.objects;
        const event = payload.place.historical_events.find(x=>x.id==='nedre_foss_gard_brann_2015');
        const brand = payload.brands.find(x=>x.id==='bjolsen_valsemolle');
        assert.ok(person?.image && objects?.length===2 && event?.image && brand?.logo);
        // The gallery forwards its own visible buttons to the original round
        // click handler. Prefer those buttons in Direct mode, otherwise use
        // the real original icon. Do not invoke a renderer or inject content.
        const openRound = async (icon) => {
          const gallery = page.locator('[data-pc-round-gallery-item="'+icon+'"]:visible');
          const original = page.locator('#'+icon+':visible');
          const button = gallery.or(original).first();
          await button.waitFor({state:'visible',timeout:45000});
          await button.click({timeout:15000});
        };
        const loadedMember = async (asset) => {
          const file = asset.split('/').at(-1);
          const img = page.locator('img[src*="'+file+'"]:visible').first();
          // Brand panels may re-render while WebKit is scrolling. Re-resolve
          // the locator only for a detached element; never ignore a missing image.
          for(let attempt=0;;attempt++){
            await img.waitFor({state:'visible',timeout:30000});
            try{
              await img.scrollIntoViewIfNeeded({timeout:15000});
              break;
            }catch(error){
              if(attempt>=2 || !/not attached to the DOM|detached/i.test(String(error))) throw error;
            }
          }
          await page.waitForFunction(file=>Array.from(document.images).some(i=>
            i.src.includes(file)&&i.complete&&i.naturalWidth>0&&i.getClientRects().length>0),
            file,{timeout:30000});
          return img;
        };
        const freshPlace = async () => {
          await settleQuizBeforeNavigation();
          await page.reload({waitUntil:'domcontentloaded',timeout:90000});
          await page.waitForFunction(id=>window.__HG_APP_READY__===true &&
            window.__HG_ROUTER_STARTED__===true &&
            document.querySelector('#placeCard')?.dataset.currentPlaceId===id,id,{timeout:90000});
        };
        await openRound('pcPeopleIcon');
        await loadedMember(person.image);
        await page.screenshot({path:`${outDir}/${mode.name}-people.png`});
        await freshPlace();
        await openRound('pcObjectsIcon');
        for(const object of objects){
          await loadedMember(object.image);
          const member = page.locator('.pc-object-member[data-visual-round-item="'+object.id+'"]:visible');
          await member.waitFor({state:'visible',timeout:20000});
          assert.equal(await member.getAttribute('data-image-kind'),'illustration');
          await member.getByText(object.name,{exact:true}).waitFor({state:'visible',timeout:20000});
          await member.locator('.pc-object-disclosure').filter({hasText:/^Illustrasjon$/u}).waitFor({state:'visible',timeout:20000});
          await member.locator('img.pc-object-member-image').waitFor({state:'visible',timeout:20000});
          // The full disclosure is painted inside the original SVG, not a DOM text node.
          assert.ok(object.imageMeta.disclosure.includes('Illustrasjon – ikke fotografi'));
        }
        await page.screenshot({path:`${outDir}/${mode.name}-objects.png`});
        await freshPlace();
        await openRound('pcBrandsIcon');
        await loadedMember(brand.logo);
        await page.getByText(brand.name,{exact:true}).filter({visible:true}).first().waitFor({state:'visible',timeout:20000});
        await page.screenshot({path:`${outDir}/${mode.name}-brands.png`});
        await freshPlace();
        await openRound('pcCategoryCollectionIcon');
        await loadedMember(event.image);
        await page.getByText(event.name,{exact:true}).filter({visible:true}).first().waitFor({state:'visible',timeout:20000});
        await page.screenshot({path:`${outDir}/${mode.name}-historical-events.png`});
        console.log('PASS',mode.name,'all four collection actions and local member images');
        await freshPlace();
      }

      const text = await page.locator('#placeCard').innerText();
      assert.ok(text.length > 120, id + ': PlaceCard lacks substantive text');
      await page.waitForFunction(() =>
        document.querySelector('#pcQuizCardContent .pc-rendered-quiz-card') &&
        document.querySelector('#pcFrontCardFlip')?.classList.contains('has-quiz-card'),
      null,{timeout:45000});
      const front = page.locator('#pcFrontCardFlip');
      const size = await front.boundingBox();
      assert.ok(size, 'PlaceCard flip not visible');
      const position = {x:22,y:Math.max(24,size.height-25)};
      await front.click({position,timeout:12000});
      await page.waitForFunction(() => document.querySelector('#pcFrontCardFlip')?.classList.contains('is-flipped'),
        null,{timeout:14000});
      assert.equal(await page.locator('#pcQuizCardContent li').count(),10,'QuizCard list not complete');
      await page.screenshot({path:`${outDir}/${mode.name}-flipped.png`});
      await page.locator('#pcQuizExpandBtn').click({timeout:12000});
      await page.locator('#pcQuizExpanded').waitFor({state:'visible',timeout:12000});
      assert.equal(await page.locator('#pcQuizExpandedContent li').count(),10,'Expanded QuizCard list incomplete');
      await page.locator('#pcQuizExpandedClose').click({timeout:12000});
      await front.click({position,timeout:12000});
      await page.locator('#pcQuiz').click({timeout:18000});
      await page.waitForFunction(id => location.hash.startsWith('#/quiz/' + id), id,{timeout:25000});
      await page.waitForFunction(() => document.querySelector('#quizChoices button:not(:disabled)'),null,{timeout:30000});
      const shown = (await page.locator('#quizQuestion').innerText()).trim();
      assert.ok(questions.some(q => q.question === shown), 'Quiz question not in canonical Nedre Foss fullquiz: ' + shown);
      await page.screenshot({path:`${outDir}/${mode.name}-quiz.png`});
      await settleQuizBeforeNavigation();
      await page.goto(base + '/fagverk-sted.html?place=' + id,{waitUntil:'domcontentloaded',timeout:90000});
      await page.waitForFunction(() => document.querySelector('#fagverkPlaceContent')?.hidden === false,
        null,{timeout:45000});
      assert.match(await page.locator('#fagverkPlaceTitle').innerText(), /Nedre Foss/u);
      // Draft Fagverk intentionally hides unapproved lessons; curated Fagverk must expose them.
      if (sourcePlace.fagverk.status === 'curated') {
        assert.ok((await page.locator('#fagverkPlaceLenses a').count()) >= 2,
          'Curated Fagverk must expose operational learning lenses');
      } else {
        assert.equal((await page.locator('#fagverkPlaceCoverageStatus').textContent()).trim(),
          'Fagverk under produksjon');
        assert.equal(await page.locator('#fagverkPlaceUnfinished').isVisible(), true,
          'Draft Fagverk must be transparently marked unfinished');
        assert.equal(await page.locator('#fagverkPlaceLensesSection').isVisible(), false,
          'Draft Fagverk must not display unapproved learning lenses');
        assert.ok((await page.locator('#fagverkPlaceEmner a').count()) >= 2,
          'Draft Fagverk must still expose documented emne navigation');
      }
      await page.screenshot({path:`${outDir}/${mode.name}-fagverk.png`});
      // Some WebKit runners report third-party CARTO glyph CORS failures as page
      // errors. Keep app-error checks strict, but do not fail on that isolated
      // optional external basemap-font fetch. Do not silence other map/app errors.
      const externalFontError = error =>
        error.includes('Fetch API cannot load https: /tiles.basemaps.cartocdn.com/') &&
        error.includes('.pbf due to access control checks.');
      const actualAppErrors = errors.filter(error => !externalFontError(error));
      if (errors.length !== actualAppErrors.length) {
        console.warn(mode.name, 'external CARTO basemap font unavailable in test runner');
      }
      assert.deepEqual(quizFailures,[],mode.name + ': failed local quiz requests');
      assert.deepEqual(actualAppErrors,[],mode.name + ': page errors');
      console.log('PASS', mode.name, 'PlaceCard photo, QuizCard flip/expand, fullquiz route, Fagverk');
    } finally {
      await context.close();
      await browser.close();
    }
  }
} finally {
  await new Promise(resolve => server.close(resolve));
}
